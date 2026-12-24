from __future__ import annotations

import asyncio
import hashlib
import uuid
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents import (
    AgentExecutionResult,
    BattlecardAgent,
    CoverLetterAgent,
    InterviewAgent,
    JDAgent,
    QualityAgent,
    ResumeAgent,
    SkillGapAgent,
)
from app.core.config import get_settings
from app.core.constants import (
    AgentRunStatus,
    CareerOutputType,
    ParsingStatus,
    WorkflowState,
)
from app.core.exceptions import NotFoundError, WorkflowError
from app.core.logging import get_logger
from app.db.base import utcnow
from app.db.models.evidence import (
    CareerOutput,
    ClaimEvidence,
    Evidence,
    EvidenceMatch,
    GeneratedClaim,
    JobRequirement,
)
from app.db.models.workflow import AgentRun
from app.db.models.workspace import CareerProject, Document
from app.embeddings.model import get_embedding_service
from app.llm.base import LLMProvider
from app.llm.factory import get_llm_provider
from app.orchestration.checkpoints import get_completed_checkpoints, save_checkpoint
from app.orchestration.events import emit_workflow_event
from app.services.evidence_service import (
    embed_evidence_texts,
    extract_atomic_evidence_from_segments,
    make_evidence_summary_dicts,
)
from app.services.redaction_service import redact_direct_pii

logger = get_logger(__name__)


class CareerPackOrchestrator:
    """Deterministic Python async state machine for the NextRole Career Pack pipeline."""

    def __init__(
        self,
        db: AsyncSession,
        llm: LLMProvider | None = None,
    ) -> None:
        self.db = db
        self.llm = llm or get_llm_provider()
        self.settings = get_settings()

    async def _set_project_state(
        self,
        project: CareerProject,
        status: WorkflowState,
        stage: str | None = None,
        error_summary: str | None = None,
    ) -> None:
        project.workflow_status = status.value
        if stage is not None:
            project.current_stage = stage
        if error_summary is not None:
            project.error_summary = error_summary
        await self.db.commit()

    async def _record_agent_run(
        self,
        *,
        project: CareerProject,
        stage_name: str,
        result: AgentExecutionResult[Any] | None = None,
        agent_name: str | None = None,
        status: AgentRunStatus = AgentRunStatus.COMPLETED,
        attempt_number: int = 1,
        output_reference_id: uuid.UUID | None = None,
        error_details: str | None = None,
    ) -> AgentRun:
        run = AgentRun(
            workspace_id=project.workspace_id,
            career_project_id=project.id,
            agent_name=result.agent_name if result else (agent_name or stage_name),
            agent_version=result.agent_version if result else "2.0.0",
            stage_name=stage_name,
            status=status.value,
            attempt_number=result.attempt_number if result else attempt_number,
            output_reference_id=output_reference_id,
            model_name=result.model_name if result else None,
            prompt_version=result.prompt_version if result else None,
            prompt_tokens=result.usage.prompt_tokens if result else 0,
            completion_tokens=result.usage.completion_tokens if result else 0,
            total_tokens=result.usage.total_tokens if result else 0,
            latency_ms=result.latency_ms if result else 0,
            started_at=utcnow(),
            completed_at=utcnow(),
            error_details=error_details,
        )
        self.db.add(run)
        await self.db.commit()
        return run

    async def _save_output(
        self,
        *,
        project: CareerProject,
        output_type: CareerOutputType,
        payload: dict[str, Any],
        validation_status: str = "valid",
        model_version: str | None = None,
        prompt_version: str | None = None,
    ) -> CareerOutput:
        stmt = select(func.coalesce(func.max(CareerOutput.version), 0)).where(
            CareerOutput.career_project_id == project.id,
            CareerOutput.output_type == output_type.value,
        )
        next_ver = int((await self.db.execute(stmt)).scalar_one()) + 1
        out = CareerOutput(
            workspace_id=project.workspace_id,
            career_project_id=project.id,
            output_type=output_type.value,
            payload=payload,
            version=next_ver,
            validation_status=validation_status,
            model_version=model_version,
            prompt_version=prompt_version,
        )
        self.db.add(out)
        await self.db.commit()
        await self.db.refresh(out)
        return out

    async def _get_latest_output(self, project_id: uuid.UUID, output_type: CareerOutputType) -> CareerOutput | None:
        stmt = (
            select(CareerOutput)
            .where(
                CareerOutput.career_project_id == project_id,
                CareerOutput.output_type == output_type.value,
            )
            .order_by(CareerOutput.version.desc())
            .limit(1)
        )
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def _run_with_retries(
        self,
        project: CareerProject,
        stage_name: str,
        agent: Any,
        context: dict[str, Any],
    ) -> AgentExecutionResult[Any]:
        max_attempts = self.settings.workflow_max_stage_retries + 1
        last_exc: Exception | None = None

        for attempt in range(1, max_attempts + 1):
            await emit_workflow_event(
                self.db,
                workspace_id=project.workspace_id,
                career_project_id=project.id,
                event_type="agent.started",
                stage=stage_name,
                status="running",
                metadata={"agent": agent.name, "attempt": attempt},
            )
            try:
                res = await agent.execute(context, attempt_number=attempt)
                await self._record_agent_run(
                    project=project,
                    stage_name=stage_name,
                    result=res,
                    status=AgentRunStatus.COMPLETED,
                )
                await emit_workflow_event(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    event_type="agent.completed",
                    stage=stage_name,
                    status="completed",
                    metadata={
                        "agent": agent.name,
                        "attempt": attempt,
                        "tokens": res.usage.total_tokens,
                        "latency_ms": res.latency_ms,
                    },
                )
                return res
            except Exception as exc:
                last_exc = exc
                await self._record_agent_run(
                    project=project,
                    stage_name=stage_name,
                    agent_name=agent.name,
                    status=AgentRunStatus.FAILED,
                    attempt_number=attempt,
                    error_details=str(exc),
                )
                await emit_workflow_event(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    event_type="agent.failed",
                    stage=stage_name,
                    status="failed",
                    metadata={"agent": agent.name, "attempt": attempt},
                )
                if attempt < max_attempts:
                    await asyncio.sleep(0.2 * attempt)

        raise WorkflowError(f"Stage '{stage_name}' failed after {max_attempts} attempts: {last_exc}")

    async def run(self, project_id: uuid.UUID, *, force_restart: bool = False) -> CareerProject:
        stmt = select(CareerProject).where(CareerProject.id == project_id)
        project = (await self.db.execute(stmt)).scalar_one_or_none()
        if project is None:
            raise NotFoundError("Career project not found.")

        if force_restart:
            from app.db.models.workflow import WorkflowCheckpoint

            await self.db.execute(delete(WorkflowCheckpoint).where(WorkflowCheckpoint.career_project_id == project.id))
            await self.db.commit()

        checkpoints = await get_completed_checkpoints(self.db, project.id)
        correlation_id = str(project.id)

        try:
            # --- Stage 1: DOCUMENT_VALIDATION & DOCUMENT_PARSING ---
            await self._set_project_state(project, WorkflowState.DOCUMENT_VALIDATION, "DOCUMENT_VALIDATION")
            if not project.resume_document_id:
                raise WorkflowError("Career project has no attached resume document.")

            resume_doc = (
                await self.db.execute(
                    select(Document).where(
                        Document.id == project.resume_document_id,
                        Document.workspace_id == project.workspace_id,
                    )
                )
            ).scalar_one_or_none()
            if resume_doc is None:
                raise WorkflowError("Attached resume document not found in workspace.")
            if resume_doc.parsing_status != ParsingStatus.COMPLETED.value or not resume_doc.extracted_text:
                raise WorkflowError(f"Resume document is not ready (status={resume_doc.parsing_status}).")

            jd_text = project.jd_raw_text or ""
            if project.jd_document_id:
                jd_doc = (
                    await self.db.execute(
                        select(Document).where(
                            Document.id == project.jd_document_id,
                            Document.workspace_id == project.workspace_id,
                        )
                    )
                ).scalar_one_or_none()
                if jd_doc and jd_doc.extracted_text:
                    jd_text = jd_doc.extracted_text

            if not jd_text.strip():
                raise WorkflowError("Career project has no job description text or document.")

            input_hash = hashlib.sha256(f"{resume_doc.content_hash}:{jd_text}".encode()).hexdigest()

            # --- Stage 2: PRIVACY_PREPROCESSING ---
            if "PRIVACY_PREPROCESSING" not in checkpoints:
                await self._set_project_state(project, WorkflowState.PRIVACY_PREPROCESSING, "PRIVACY_PREPROCESSING")
                redacted_jd = redact_direct_pii(jd_text).redacted_text
                await save_checkpoint(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    completed_stage="PRIVACY_PREPROCESSING",
                    input_hash=input_hash,
                    state_snapshot={"jd_redacted_length": len(redacted_jd)},
                )
            else:
                redacted_jd = redact_direct_pii(jd_text).redacted_text

            # --- Stage 3: EVIDENCE_EXTRACTION ---
            if "EVIDENCE_EXTRACTION" not in checkpoints:
                await self._set_project_state(project, WorkflowState.EVIDENCE_EXTRACTION, "EVIDENCE_EXTRACTION")
                await self.db.execute(delete(Evidence).where(Evidence.career_project_id == project.id))
                segments = resume_doc.parse_metadata.get("segments", [])
                if not segments and resume_doc.extracted_text:
                    segments = [
                        {
                            "section": "general",
                            "text": line.strip(),
                            "page_number": 1,
                            "start_offset": 0,
                            "end_offset": len(line.strip()),
                        }
                        for line in resume_doc.extracted_text.splitlines()
                        if line.strip()
                    ]

                extracted = extract_atomic_evidence_from_segments(segments)
                embeddings, emb_model = embed_evidence_texts([e.original_text for e in extracted])

                for item, vec in zip(extracted, embeddings, strict=True):
                    self.db.add(
                        Evidence(
                            workspace_id=project.workspace_id,
                            career_project_id=project.id,
                            source_document_id=resume_doc.id,
                            evidence_type=item.evidence_type.value,
                            original_text=item.original_text,
                            section=item.section,
                            page_number=item.page_number,
                            start_offset=item.start_offset,
                            end_offset=item.end_offset,
                            extracted_attributes=item.extracted_attributes,
                            embedding=vec,
                            embedding_model=emb_model,
                            confidence=item.confidence,
                        )
                    )
                await self.db.commit()
                await save_checkpoint(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    completed_stage="EVIDENCE_EXTRACTION",
                    input_hash=input_hash,
                    state_snapshot={"evidence_count": len(extracted)},
                )
                await emit_workflow_event(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    event_type="evidence.extraction.completed",
                    stage="EVIDENCE_EXTRACTION",
                    status="completed",
                    metadata={"evidence_count": len(extracted)},
                )

            evidence_rows = list(
                (await self.db.execute(select(Evidence).where(Evidence.career_project_id == project.id)))
                .scalars()
                .all()
            )
            evidence_summaries = make_evidence_summary_dicts(evidence_rows)
            evidence_by_id = {str(ev.id): ev.original_text for ev in evidence_rows}

            # --- Stage 4: JD_ANALYSIS ---
            if "JD_ANALYSIS" not in checkpoints:
                await self._set_project_state(project, WorkflowState.JD_ANALYSIS, "JD_ANALYSIS")
                jd_res = await self._run_with_retries(
                    project,
                    "JD_ANALYSIS",
                    JDAgent(self.llm),
                    {"jd_text": redacted_jd, "project_id": project.id, "correlation_id": correlation_id},
                )
                jd_payload = jd_res.output.model_dump()
                await self._save_output(
                    project=project,
                    output_type=CareerOutputType.JD_ANALYSIS,
                    payload=jd_payload,
                    model_version=jd_res.model_name,
                    prompt_version=jd_res.prompt_version,
                )

                # Persist normalized JobRequirement rows with embeddings
                await self.db.execute(delete(JobRequirement).where(JobRequirement.career_project_id == project.id))
                emb_svc = get_embedding_service()
                req_texts = [r.requirement_text for r in jd_res.output.requirements]
                req_vecs = emb_svc.embed_texts(req_texts) if req_texts else []
                for req_item, vec in zip(jd_res.output.requirements, req_vecs, strict=True):
                    self.db.add(
                        JobRequirement(
                            workspace_id=project.workspace_id,
                            career_project_id=project.id,
                            requirement_text=req_item.requirement_text,
                            category=req_item.category,
                            importance=req_item.importance,
                            normalized_skill=req_item.normalized_skill,
                            embedding=vec,
                        )
                    )
                await self.db.commit()
                await save_checkpoint(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    completed_stage="JD_ANALYSIS",
                    input_hash=input_hash,
                    state_snapshot={"requirement_count": len(req_texts)},
                )
                await emit_workflow_event(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    event_type="jd.analysis.completed",
                    stage="JD_ANALYSIS",
                    status="completed",
                    metadata={"requirement_count": len(req_texts)},
                )
            else:
                latest_jd = await self._get_latest_output(project.id, CareerOutputType.JD_ANALYSIS)
                jd_payload = latest_jd.payload if latest_jd else {}

            requirement_rows = list(
                (await self.db.execute(select(JobRequirement).where(JobRequirement.career_project_id == project.id)))
                .scalars()
                .all()
            )

            # --- Stage 5: SKILL_MATCHING ---
            if "SKILL_MATCHING" not in checkpoints:
                await self._set_project_state(project, WorkflowState.SKILL_MATCHING, "SKILL_MATCHING")
                sg_res = await self._run_with_retries(
                    project,
                    "SKILL_MATCHING",
                    SkillGapAgent(self.llm),
                    {
                        "requirements": requirement_rows,
                        "evidence_rows": evidence_rows,
                        "jd_keywords": jd_payload.get("keywords", []),
                        "scoring_weights": project.scoring_weights,
                    },
                )
                skill_gap_payload = sg_res.output.model_dump()
                await self._save_output(
                    project=project,
                    output_type=CareerOutputType.SKILL_GAP,
                    payload=skill_gap_payload,
                    model_version=sg_res.model_name,
                    prompt_version=sg_res.prompt_version,
                )
                await self._save_output(
                    project=project,
                    output_type=CareerOutputType.MATCH_SCORE,
                    payload=skill_gap_payload["match_score"],
                    model_version="deterministic-scoring-v2",
                    prompt_version="n/a",
                )

                # Persist EvidenceMatch rows
                await self.db.execute(delete(EvidenceMatch).where(EvidenceMatch.career_project_id == project.id))
                for m in skill_gap_payload["matches"]:
                    self.db.add(
                        EvidenceMatch(
                            workspace_id=project.workspace_id,
                            career_project_id=project.id,
                            job_requirement_id=uuid.UUID(m["job_requirement_id"]),
                            evidence_id=(uuid.UUID(m["best_evidence_id"]) if m.get("best_evidence_id") else None),
                            match_category=m["match_category"],
                            similarity_score=float(m["similarity_score"]),
                            interpretation_confidence=float(m["confidence"]),
                            explanation=m["explanation"],
                        )
                    )
                await self.db.commit()
                await save_checkpoint(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    completed_stage="SKILL_MATCHING",
                    input_hash=input_hash,
                    state_snapshot={"overall_score": skill_gap_payload["match_score"]["overall_score"]},
                )
                await emit_workflow_event(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    event_type="skill.matching.completed",
                    stage="SKILL_MATCHING",
                    status="completed",
                    metadata={"overall_score": skill_gap_payload["match_score"]["overall_score"]},
                )
            else:
                latest_sg = await self._get_latest_output(project.id, CareerOutputType.SKILL_GAP)
                skill_gap_payload = latest_sg.payload if latest_sg else {}

            # --- Stage 6: PARALLEL GENERATION (Resume, Interview, Cover Letter) ---
            await self._set_project_state(project, WorkflowState.GENERATION, "GENERATION")

            gen_context = {
                "evidence_items": evidence_summaries,
                "jd_analysis": jd_payload,
                "skill_gap": skill_gap_payload,
                "correlation_id": correlation_id,
            }

            async def _run_resume(feedback: list[str] | None = None) -> tuple[dict[str, Any], CareerOutput]:
                ctx = {**gen_context, "quality_feedback": feedback or []}
                res = await self._run_with_retries(project, "RESUME_GENERATION", ResumeAgent(self.llm), ctx)
                payload = res.output.model_dump()
                out = await self._save_output(
                    project=project,
                    output_type=CareerOutputType.TAILORED_RESUME,
                    payload=payload,
                    model_version=res.model_name,
                    prompt_version=res.prompt_version,
                )
                return payload, out

            need_resume = "RESUME_GENERATION" not in checkpoints
            need_interview = "INTERVIEW_GENERATION" not in checkpoints
            need_cover = "COVER_LETTER_GENERATION" not in checkpoints

            # Execute LLM generation calls concurrently without holding DB transactions open
            tasks: dict[str, Any] = {}
            if need_resume:
                tasks["resume"] = ResumeAgent(self.llm).execute(gen_context)
            if need_interview:
                tasks["interview"] = InterviewAgent(self.llm).execute(gen_context)
            if need_cover:
                tasks["cover"] = CoverLetterAgent(self.llm).execute(gen_context)

            if tasks:
                keys = list(tasks.keys())
                results = await asyncio.gather(*(tasks[k] for k in keys))
                for k, res in zip(keys, results, strict=True):
                    if k == "resume":
                        resume_payload = res.output.model_dump()
                        resume_out = await self._save_output(
                            project=project,
                            output_type=CareerOutputType.TAILORED_RESUME,
                            payload=resume_payload,
                            model_version=res.model_name,
                            prompt_version=res.prompt_version,
                        )
                        await self._record_agent_run(
                            project=project,
                            stage_name="RESUME_GENERATION",
                            result=res,
                            output_reference_id=resume_out.id,
                        )
                        await save_checkpoint(
                            self.db,
                            workspace_id=project.workspace_id,
                            career_project_id=project.id,
                            completed_stage="RESUME_GENERATION",
                            input_hash=input_hash,
                        )
                    elif k == "interview":
                        iv_payload = res.output.model_dump()
                        iv_out = await self._save_output(
                            project=project,
                            output_type=CareerOutputType.INTERVIEW_PREP,
                            payload=iv_payload,
                            model_version=res.model_name,
                            prompt_version=res.prompt_version,
                        )
                        await self._record_agent_run(
                            project=project,
                            stage_name="INTERVIEW_GENERATION",
                            result=res,
                            output_reference_id=iv_out.id,
                        )
                        await save_checkpoint(
                            self.db,
                            workspace_id=project.workspace_id,
                            career_project_id=project.id,
                            completed_stage="INTERVIEW_GENERATION",
                            input_hash=input_hash,
                        )
                    elif k == "cover":
                        cl_payload = res.output.model_dump()
                        cl_out = await self._save_output(
                            project=project,
                            output_type=CareerOutputType.COVER_LETTER,
                            payload=cl_payload,
                            model_version=res.model_name,
                            prompt_version=res.prompt_version,
                        )
                        await self._record_agent_run(
                            project=project,
                            stage_name="COVER_LETTER_GENERATION",
                            result=res,
                            output_reference_id=cl_out.id,
                        )
                        await save_checkpoint(
                            self.db,
                            workspace_id=project.workspace_id,
                            career_project_id=project.id,
                            completed_stage="COVER_LETTER_GENERATION",
                            input_hash=input_hash,
                        )

            latest_resume_out = await self._get_latest_output(project.id, CareerOutputType.TAILORED_RESUME)
            resume_payload = latest_resume_out.payload if latest_resume_out else {"bullets": []}
            resume_out_id = latest_resume_out.id if latest_resume_out else None

            # --- Stage 7: BATTLECARD ---
            if "BATTLECARD" not in checkpoints:
                await self._set_project_state(project, WorkflowState.BATTLECARD, "BATTLECARD")
                bc_res = await self._run_with_retries(project, "BATTLECARD", BattlecardAgent(self.llm), gen_context)
                await self._save_output(
                    project=project,
                    output_type=CareerOutputType.BATTLECARD,
                    payload=bc_res.output.model_dump(),
                    model_version=bc_res.model_name,
                    prompt_version=bc_res.prompt_version,
                )
                await save_checkpoint(
                    self.db,
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    completed_stage="BATTLECARD",
                    input_hash=input_hash,
                )

            # --- Stage 8: QUALITY_CHECK (with bounded targeted regeneration) ---
            await self._set_project_state(project, WorkflowState.QUALITY_CHECK, "QUALITY_CHECK")
            quality_agent = QualityAgent(self.llm)
            max_qc_retries = self.settings.workflow_max_stage_retries

            qc_res = await quality_agent.execute({"tailored_resume": resume_payload, "evidence_by_id": evidence_by_id})
            await self._record_agent_run(project=project, stage_name="QUALITY_CHECK", result=qc_res)

            retry_count = 0
            while not qc_res.output.passed and retry_count < max_qc_retries:
                retry_count += 1
                feedback_msgs = [
                    f"Bullet #{f.claim_index}: {'; '.join(f.reasons)}"
                    for f in qc_res.output.findings
                    if f.verification_state == "unsupported"
                ]
                resume_payload, new_resume_out = await _run_resume(feedback_msgs)
                resume_out_id = new_resume_out.id
                qc_res = await quality_agent.execute(
                    {"tailored_resume": resume_payload, "evidence_by_id": evidence_by_id},
                    attempt_number=retry_count + 1,
                )
                await self._record_agent_run(project=project, stage_name="QUALITY_CHECK", result=qc_res)

            qc_payload = qc_res.output.model_dump()
            await self._save_output(
                project=project,
                output_type=CareerOutputType.QUALITY_REPORT,
                payload=qc_payload,
                validation_status="valid" if qc_res.output.passed else "needs_review",
                model_version=qc_res.model_name,
                prompt_version=qc_res.prompt_version,
            )

            # Persist GeneratedClaim + ClaimEvidence provenance ledger
            await self.db.execute(delete(GeneratedClaim).where(GeneratedClaim.career_project_id == project.id))
            findings_by_idx = {f.claim_index: f for f in qc_res.output.findings}
            for idx, bullet in enumerate(resume_payload.get("bullets", [])):
                finding = findings_by_idx.get(idx)
                claim = GeneratedClaim(
                    workspace_id=project.workspace_id,
                    career_project_id=project.id,
                    output_id=resume_out_id,
                    claim_type="resume_bullet",
                    section=bullet.get("section", "experience"),
                    original_text=bullet.get("original_text"),
                    generated_text=bullet.get("rewritten_text", ""),
                    transformation_description=bullet.get("transformation_description"),
                    verification_state=(finding.verification_state if finding else "verified"),
                    verification_details=finding.model_dump() if finding else {},
                    model_version=latest_resume_out.model_version if latest_resume_out else None,
                    prompt_version=latest_resume_out.prompt_version if latest_resume_out else None,
                )
                self.db.add(claim)
                await self.db.flush()

                for raw_eid in bullet.get("source_evidence_ids", []):
                    try:
                        eid_uuid = uuid.UUID(str(raw_eid))
                    except ValueError:
                        continue
                    if str(eid_uuid) in evidence_by_id:
                        self.db.add(
                            ClaimEvidence(
                                generated_claim_id=claim.id,
                                evidence_id=eid_uuid,
                                relationship_type="supports",
                                support_assessment=claim.verification_state,
                            )
                        )

            await self.db.commit()
            await emit_workflow_event(
                self.db,
                workspace_id=project.workspace_id,
                career_project_id=project.id,
                event_type="quality.check.completed",
                stage="QUALITY_CHECK",
                status="completed" if qc_res.output.passed else "needs_review",
                metadata={
                    "passed": qc_res.output.passed,
                    "unsupported_claims": qc_res.output.unsupported_claims,
                    "unsupported_claim_rate": qc_res.output.unsupported_claim_rate,
                },
            )

            final_state = WorkflowState.COMPLETED if qc_res.output.passed else WorkflowState.NEEDS_REVIEW
            await self._set_project_state(project, final_state, final_state.value)
            await save_checkpoint(
                self.db,
                workspace_id=project.workspace_id,
                career_project_id=project.id,
                completed_stage="QUALITY_CHECK",
                input_hash=input_hash,
                state_snapshot={"passed": qc_res.output.passed},
            )
            await emit_workflow_event(
                self.db,
                workspace_id=project.workspace_id,
                career_project_id=project.id,
                event_type="workflow.completed",
                stage=final_state.value,
                status="completed",
                metadata={"final_state": final_state.value},
            )
            return project

        except Exception as exc:
            logger.error("workflow_failed", project_id=str(project.id), error=str(exc))
            await self._set_project_state(
                project,
                WorkflowState.FAILED,
                project.current_stage,
                error_summary=str(exc)[:1000],
            )
            await emit_workflow_event(
                self.db,
                workspace_id=project.workspace_id,
                career_project_id=project.id,
                event_type="workflow.failed",
                stage=project.current_stage,
                status="failed",
                metadata={"error": str(exc)[:300]},
            )
            raise
