import type {
  AgentExecutionRecord,
  AgentStageId,
  AgentStageRecord,
  AgentStageStatus,
  AnalysisSummary,
  ApplicationRecord,
  ApplicationStatus,
  AtsFeedbackItem,
  BackendContract,
  BattlecardData,
  CareerProject,
  ClaimVerificationState,
  EvidenceClassification,
  EvidenceGraphEdge,
  EvidenceGraphNode,
  EvidenceMatch,
  InterviewQuestion,
  JobRequirement,
  MockInterviewSession,
  MockInterviewTurn,
  ProjectStatus,
  QualityVerificationReport,
  ResumeExcerpt,
  ResumeSection,
  ResumeStudioData,
  RoadmapMilestone,
  SkillGapItem,
  TailoredClaim,
  WorkspaceSummary,
} from '../types/domain';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_STORAGE_KEY = 'nextrole_v2_workspace_token';

let inMemorySessionCredential: string | null = (() => {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
})();
const uploadedDocIdsByFile = new Map<string, string>();
const taskToRoadmapId = new Map<string, string>();

export function setInMemoryCredential(cred: string | null): void {
  inMemorySessionCredential = cred;
  try {
    if (cred) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, cred);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
  }
}

export function clearInMemoryCredential(): void {
  setInMemoryCredential(null);
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    ...extra,
  };
  if (inMemorySessionCredential) {
    headers.Authorization = `Bearer ${inMemorySessionCredential}`;
  }
  return headers;
}

async function requestJson<T>(
  endpoint: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 45000, headers, ...rest } = init;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const mergedHeaders = buildHeaders(headers as Record<string, string> | undefined);
    if (rest.body && !(rest.body instanceof FormData) && !mergedHeaders['Content-Type']) {
      mergedHeaders['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });

    if (!res.ok) {
      if (res.status === 401) {
        clearInMemoryCredential();
      }
      let msg = `Request failed (${res.status})`;
      let code: string | undefined;
      try {
        const body = await res.json();
        if (body?.message) msg = String(body.message);
        else if (body?.detail) msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
        else if (body?.error) msg = String(body.error);
        if (body?.error && typeof body.error === 'string') code = body.error;
      } catch {
      }
      throw new ApiError(msg, res.status, code);
    }

    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Request timed out. Please retry.', 408, 'TIMEOUT');
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network connection failed.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export async function downloadFileFromApi(endpoint: string, fallbackName: string): Promise<void> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'GET',
    headers: buildHeaders(),
  });
  if (!res.ok) {
    let msg = 'Export failed.';
    try {
      const data = await res.json();
      if (data?.message) msg = String(data.message);
      else if (data?.error) msg = String(data.error);
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }

  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] || fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
interface BackendWorkspace {
  id: string;
  label?: string | null;
  retention_days: number;
  last_activity_at: string;
  created_at: string;
  project_count?: number;
  application_count?: number;
  document_count?: number;
  storage_bytes?: number;
  workspace_token?: string;
}

interface BackendDocument {
  id: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  parsing_status: string;
  page_count: number;
  extracted_text?: string | null;
  ats_report?: Record<string, any> | null;
}

interface BackendProject {
  id: string;
  name: string;
  resume_document_id: string | null;
  jd_document_id: string | null;
  workflow_status: string;
  current_stage: string | null;
  error_summary: string | null;
  created_at: string;
  updated_at: string;
}

interface BackendStatusResponse {
  project_id: string;
  workflow_status: string;
  current_stage: string | null;
  error_summary: string | null;
  completed_stages: string[];
  agent_runs: Array<{
    id: string;
    agent_name: string;
    stage_name: string;
    status: string;
    attempt_number: number;
    model_name: string | null;
    prompt_version: string | null;
    total_tokens: number;
    latency_ms: number | null;
    error_details: string | null;
  }>;
}

function mapWorkspace(ws: BackendWorkspace): WorkspaceSummary {
  return {
    id: ws.id,
    createdAt: ws.created_at,
    lastActiveAt: ws.last_activity_at,
    retentionDays: ws.retention_days,
    inactivityDeleteDays: ws.retention_days,
    storageBytes: ws.storage_bytes ?? 0,
    projectCount: ws.project_count ?? 0,
    applicationCount: ws.application_count ?? 0,
    executionCount: ws.project_count ?? 0,
  };
}

function mapProjectStatus(workflowStatus: string): ProjectStatus {
  const s = (workflowStatus || '').toUpperCase();
  if (s === 'COMPLETED') return 'completed';
  if (s === 'NEEDS_REVIEW') return 'partial';
  if (s === 'FAILED') return 'failed';
  if (s === 'CREATED') return 'draft';
  return 'running';
}

function mapMatchCategory(cat: string): EvidenceClassification {
  switch ((cat || '').toLowerCase()) {
    case 'direct':
      return 'direct_match';
    case 'equivalent':
      return 'equivalent_match';
    case 'partial':
      return 'partial_match';
    case 'uncertain':
      return 'uncertain_match';
    default:
      return 'missing_evidence';
  }
}

const STAGE_DEFINITIONS: Array<{
  id: AgentStageId;
  backendStages: string[];
  name: string;
  description: string;
}> = [
    {
      id: 'ingestion_redaction',
      backendStages: ['PRIVACY_PREPROCESSING', 'EVIDENCE_EXTRACTION'],
      name: 'Ingestion, Redaction & Evidence',
      description: 'Redacts contact PII and indexes atomic source resume excerpts with offsets.',
    },
    {
      id: 'jd_analysis',
      backendStages: ['JD_ANALYSIS'],
      name: 'JD Decomposition',
      description: 'Extracts normalized required/preferred skills, responsibilities, and keywords.',
    },
    {
      id: 'skill_gap',
      backendStages: ['SKILL_MATCHING'],
      name: 'Evidence & Skill Mapping',
      description: 'Matches requirements to resume evidence and computes deterministic alignment scores.',
    },
    {
      id: 'resume_tailoring',
      backendStages: ['RESUME_GENERATION'],
      name: 'Resume Tailoring',
      description: 'Proposes evidence-grounded bullet rewrites linked to source evidence IDs.',
    },
    {
      id: 'interview_prep',
      backendStages: ['INTERVIEW_GENERATION', 'COVER_LETTER_GENERATION'],
      name: 'Interview Prep & Outreach',
      description: 'Generates role-specific interview questions, frameworks, and cover letter drafts.',
    },
    {
      id: 'battlecard',
      backendStages: ['BATTLECARD'],
      name: 'Battlecard Synthesis',
      description: 'Compiles a concise interview-day battlecard with STAR prompts and gap reminders.',
    },
    {
      id: 'quality_verification',
      backendStages: ['QUALITY_CHECK'],
      name: 'Truthfulness Audit',
      description: 'Deterministically verifies every generated claim against linked source evidence.',
    },
  ];

function mapExecution(
  proj: BackendProject,
  st: BackendStatusResponse
): AgentExecutionRecord {
  const completedSet = new Set(st.completed_stages || []);
  const wfStatus = (st.workflow_status || '').toUpperCase();
  const currentBackendStage = st.current_stage || '';

  const stages: AgentStageRecord[] = STAGE_DEFINITIONS.map((def) => {
    const runs = (st.agent_runs || []).filter((r) => def.backendStages.includes(r.stage_name));
    const latestRun = runs[runs.length - 1];
    const allDone = def.backendStages.every((bs) => completedSet.has(bs));
    const isCurrent = def.backendStages.includes(currentBackendStage);

    let status: AgentStageStatus = 'pending';
    if (allDone || (latestRun && latestRun.status === 'completed')) {
      status = 'completed';
    } else if (latestRun && latestRun.status === 'failed') {
      status = wfStatus === 'FAILED' ? 'failed' : 'retrying';
    } else if (isCurrent && !['COMPLETED', 'NEEDS_REVIEW', 'FAILED', 'CREATED'].includes(wfStatus)) {
      status = 'running';
    } else if (wfStatus === 'COMPLETED' || wfStatus === 'NEEDS_REVIEW') {
      status = 'completed';
    }

    return {
      id: def.id,
      name: def.name,
      description: def.description,
      status,
      durationMs: latestRun?.latency_ms ?? undefined,
      retryCount: Math.max(0, (latestRun?.attempt_number ?? 1) - 1),
      traceId: latestRun?.id ?? `${proj.id}:${def.id}`,
      outputSummary: latestRun
        ? `${latestRun.agent_name} · ${latestRun.model_name || 'deterministic'} · ${latestRun.total_tokens} tokens`
        : undefined,
      errorMessage: latestRun?.error_details ?? undefined,
    };
  });

  const mappedStatus =
    wfStatus === 'COMPLETED'
      ? 'completed'
      : wfStatus === 'NEEDS_REVIEW'
        ? 'partial'
        : wfStatus === 'FAILED'
          ? 'failed'
          : wfStatus === 'CREATED'
            ? 'queued'
            : 'running';

  const activeStage = stages.find((s) => s.status === 'running')?.id;

  return {
    id: proj.id,
    projectId: proj.id,
    projectTitle: proj.name,
    status: mappedStatus,
    startedAt: proj.created_at,
    completedAt: ['completed', 'partial', 'failed'].includes(mappedStatus)
      ? proj.updated_at
      : undefined,
    currentStageId: activeStage,
    stages,
    eventSeq: (st.completed_stages?.length ?? 0) + (st.agent_runs?.length ?? 0),
  };
}

function mapMockInterviewSession(raw: Record<string, any>): MockInterviewSession {
  const turns: MockInterviewTurn[] = (raw.responses || []).map((r: any, idx: number) => {
    const dims = r.evaluation_dimensions || {};
    const avg =
      ((dims.technical_correctness ?? 3) +
        (dims.relevance ?? 3) +
        (dims.depth ?? 3) +
        (dims.clarity ?? 3) +
        (dims.evidence_usage ?? 3)) /
      5;
    return {
      id: String(r.id),
      questionNumber: r.question_index ?? idx + 1,
      question: r.question,
      focusSkill: 'Role Competency',
      candidateAnswer: r.user_response,
      evaluation: {
        clarityScore: Math.round((dims.clarity ?? avg) * 20),
        evidenceAlignment: avg >= 4 ? 'strong' : avg >= 3 ? 'moderate' : 'weak',
        strengths: [r.feedback],
        improvements: [dims.coaching_note || 'Anchor claims in verified resume outcomes.'],
        referencedEvidence: 'Verified resume evidence',
        followUpQuestion: r.follow_up_question || '',
      },
      answeredAt: r.created_at,
    };
  });
  if (raw.status === 'active' && raw.current_question) {
    turns.push({
      id: `pending-${turns.length + 1}`,
      questionNumber: turns.length + 1,
      question: raw.current_question,
      focusSkill: 'Role Competency',
    });
  }

  const summaryRaw = raw.performance_summary;
  return {
    id: String(raw.id),
    projectId: String(raw.career_project_id),
    startedAt: raw.created_at,
    completedAt: raw.status === 'completed' ? raw.created_at : undefined,
    status: raw.status === 'completed' ? 'completed' : 'active',
    turns,
    summary: summaryRaw
      ? {
        overallAssessment: `Completed ${summaryRaw.questions_answered ?? turns.length} question(s) — overall coaching score ${summaryRaw.overall_coaching_score ?? 0}/5.`,
        topStrengths: ['Answers grounded in role context.'],
        priorityImprovements: ['Continue practicing STAR storytelling with verified metrics.'],
        readinessNote: summaryRaw.disclaimer || 'Coaching summary only — not a hiring prediction.',
      }
      : undefined,
  };
}

async function hydrateCareerProject(proj: BackendProject): Promise<CareerProject> {
  const [packRes, evidenceRes, claimsRes, roadmapsRes, interviewsRes, resumeDoc] = await Promise.all([
    requestJson<{ project_id: string; workflow_status: string; outputs: Record<string, any> }>(
      `/api/v1/career-projects/${encodeURIComponent(proj.id)}/career-pack`
    ).catch(() => ({ project_id: proj.id, workflow_status: proj.workflow_status, outputs: {} })),
    requestJson<Array<Record<string, any>>>(
      `/api/v1/career-projects/${encodeURIComponent(proj.id)}/evidence`
    ).catch(() => []),
    requestJson<Array<Record<string, any>>>(
      `/api/v1/career-projects/${encodeURIComponent(proj.id)}/claims`
    ).catch(() => []),
    requestJson<Array<Record<string, any>>>(
      `/api/v1/career-projects/${encodeURIComponent(proj.id)}/roadmaps`
    ).catch(() => []),
    requestJson<Array<Record<string, any>>>(
      `/api/v1/career-projects/${encodeURIComponent(proj.id)}/interviews`
    ).catch(() => []),
    proj.resume_document_id
      ? requestJson<BackendDocument>(
        `/api/v1/documents/${encodeURIComponent(proj.resume_document_id)}`
      ).catch(() => null)
      : Promise.resolve(null),
  ]);

  const outputs: Record<string, any> = packRes.outputs || {};
  const jdPayload = outputs.jd_analysis?.payload;
  const skillGapPayload = outputs.skill_gap?.payload;
  const matchScorePayload = outputs.match_score?.payload;
  const tailoredPayload = outputs.tailored_resume?.payload;
  const interviewPayload = outputs.interview_prep?.payload;
  const battlecardPayload = outputs.battlecard?.payload;
  const qualityPayload = outputs.quality_report?.payload;

  const resumeExcerpts: ResumeExcerpt[] = evidenceRes.map((ev) => ({
    id: String(ev.id),
    section: String(ev.section || 'general'),
    location: `Page ${ev.page_number ?? 1} · offset ${ev.start_offset ?? 0}-${ev.end_offset ?? 0}`,
    text: String(ev.original_text || ''),
    skillsMentioned: ev.extracted_attributes?.normalized
      ? [String(ev.extracted_attributes.normalized)]
      : [],
  }));

  const rawMatches: Array<Record<string, any>> = skillGapPayload?.matches || [];
  const requirements: JobRequirement[] = rawMatches.map((m, idx) => ({
    id: String(m.job_requirement_id || `req-${idx}`),
    title: String(m.normalized_skill || m.requirement_text || `Requirement ${idx + 1}`),
    category:
      m.category === 'qualification'
        ? 'education'
        : m.category === 'responsibility'
          ? 'experience'
          : 'technical',
    priority: m.importance === 'required' ? 'must_have' : 'preferred',
    weight: m.importance === 'required' ? 1.5 : 1.0,
    jdExcerpt: String(m.requirement_text || ''),
    whyItMatters: String(m.explanation || ''),
  }));

  const evidenceMatches: EvidenceMatch[] = rawMatches.map((m, idx) => ({
    id: `match-${idx}`,
    requirementId: String(m.job_requirement_id || `req-${idx}`),
    classification: mapMatchCategory(m.match_category),
    confidence: Math.round((Number(m.confidence) || 0) * 100),
    rationale: String(m.explanation || ''),
    supportingExcerptIds: m.best_evidence_id ? [String(m.best_evidence_id)] : [],
    gapNote: m.match_category === 'missing' ? `No supporting evidence found for ${m.normalized_skill || m.requirement_text}` : undefined,
  }));

  const nodes: EvidenceGraphNode[] = [];
  const edges: EvidenceGraphEdge[] = [];
  const addedNodes = new Set<string>();

  for (const req of requirements) {
    const nid = `req:${req.id}`;
    if (!addedNodes.has(nid)) {
      addedNodes.add(nid);
      nodes.push({ id: nid, type: 'requirement', label: req.title, sublabel: req.priority });
    }
  }
  for (const ex of resumeExcerpts.slice(0, 20)) {
    const nid = `ex:${ex.id}`;
    if (!addedNodes.has(nid)) {
      addedNodes.add(nid);
      nodes.push({ id: nid, type: 'excerpt', label: ex.text.slice(0, 60), sublabel: ex.section });
    }
  }
  evidenceMatches.forEach((em, idx) => {
    const src = `req:${em.requirementId}`;
    if (em.supportingExcerptIds.length > 0) {
      const tgt = `ex:${em.supportingExcerptIds[0]}`;
      if (addedNodes.has(tgt)) {
        edges.push({
          id: `edge-${idx}`,
          source: src,
          target: tgt,
          relation: 'supported_by',
          strength: em.confidence / 100,
        });
      }
    }
  });

  const targetRole = String(jdPayload?.role_title || proj.name);
  const targetCompany = proj.name.includes('—')
    ? proj.name.split('—').slice(1).join('—').trim()
    : 'Target Organization';

  let analysis: AnalysisSummary | undefined;
  if (matchScorePayload) {
    const dims = (matchScorePayload.dimensions || []).map((d: any) => ({
      id: String(d.dimension),
      label: String(d.dimension).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      score: Math.round(Number(d.score) || 0),
      weight: Math.round((Number(d.weight) || 0) * 100),
      explanation: String(d.explanation || ''),
      matchedCount: matchScorePayload.match_summary?.direct ?? 0,
      totalCount: rawMatches.length,
    }));

    const coveredCount = evidenceMatches.filter((m) => m.classification !== 'missing_evidence').length;
    const coveragePct =
      evidenceMatches.length > 0 ? Math.round((coveredCount / evidenceMatches.length) * 100) : 0;

    analysis = {
      targetRole,
      targetCompany,
      seniorityLevel: String(jdPayload?.seniority || 'mid'),
      overallScore: Math.round(Number(matchScorePayload.overall_score) || 0),
      scoreDisclaimer: String(matchScorePayload.disclaimer || ''),
      evidenceCoveragePct: coveragePct,
      dimensions: dims,
      strengths: evidenceMatches
        .filter((m) => m.classification === 'direct_match' || m.classification === 'equivalent_match')
        .slice(0, 5)
        .map((m) => {
          const req = requirements.find((r) => r.id === m.requirementId);
          return {
            title: req?.title || 'Verified Match',
            detail: m.rationale,
            excerptIds: m.supportingExcerptIds,
          };
        }),
      priorityGaps: (matchScorePayload.missing_requirements || []).slice(0, 5).map((g: string) => ({
        title: g,
        detail: 'No direct resume evidence detected for this requirement.',
        priority: 'high' as const,
      })),
      resumeSummary: String(tailoredPayload?.summary || ''),
      nextSteps: [
        { title: 'Review Resume Truthfulness Ledger', route: `/projects/${proj.id}/resume`, reason: 'Accept, edit, or reject tailored claims.' },
        { title: 'Inspect Evidence Graph', route: `/projects/${proj.id}/evidence`, reason: 'Verify every requirement-to-evidence link.' },
        { title: 'Open Interview Battlecard', route: `/projects/${proj.id}/battlecard`, reason: 'Prepare STAR stories and gap mitigations.' },
      ],
    };
  }

  const skillGaps: SkillGapItem[] = rawMatches.map((m, idx) => {
    const cat = m.match_category;
    const status: SkillGapItem['status'] =
      cat === 'direct' || cat === 'equivalent'
        ? 'demonstrated'
        : cat === 'partial' || cat === 'uncertain'
          ? 'partially_demonstrated'
          : 'missing';
    return {
      id: `gap-${idx}`,
      skill: String(m.normalized_skill || m.requirement_text),
      category: String(m.category || 'skill'),
      importance: m.importance === 'required' ? 'critical' : 'important',
      status,
      whyRequired: String(m.requirement_text || ''),
      existingEvidence: String(m.best_evidence_text || 'No direct evidence found in resume.'),
      supportingExcerptIds: m.best_evidence_id ? [String(m.best_evidence_id)] : [],
      missingEvidence: status === 'demonstrated' ? '' : String(m.explanation || ''),
      improvementPlan:
        status === 'demonstrated'
          ? 'Emphasize concrete production examples during technical interviews.'
          : `Build hands-on depth in ${m.normalized_skill || m.requirement_text} and verify via a practical project.`,
      learningResources: [],
    };
  });

  let resumeStudio: ResumeStudioData | undefined;
  if (tailoredPayload || claimsRes.length > 0) {
    const grouped = new Map<string, TailoredClaim[]>();
    for (const c of claimsRes) {
      const sec = String(c.section || 'experience');
      const list = grouped.get(sec) || [];
      list.push({
        id: String(c.id),
        sectionId: sec,
        originalText: String(c.original_text || ''),
        tailoredText: String(c.generated_text || ''),
        transformationReason: String(c.transformation_description || 'Clarified phrasing while preserving source facts.'),
        sourceExcerptIds: (c.source_evidence_ids || []).map(String),
        requirementIds: [],
        verificationState: (c.verification_state || 'verified') as ClaimVerificationState,
        verificationNote: Array.isArray(c.verification_details?.reasons)
          ? c.verification_details.reasons.join(' ')
          : 'Verified against source evidence.',
        userEditedText: c.user_edited_text ?? undefined,
        updatedAt: proj.updated_at,
      });
      grouped.set(sec, list);
    }

    const sections: ResumeSection[] = Array.from(grouped.entries()).map(([sec, claims], idx) => ({
      id: sec,
      title: sec.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
      order: idx,
      originalSummary: '',
      tailoredSummary: idx === 0 ? String(tailoredPayload?.summary || '') : '',
      claims,
    }));

    const atsRaw = resumeDoc?.ats_report;
    const atsFeedback: AtsFeedbackItem[] = [];
    if (atsRaw) {
      for (const issue of atsRaw.issues || []) {
        atsFeedback.push({
          id: String(issue.code || Math.random()),
          category: 'structure',
          severity: issue.severity === 'high' ? 'action' : 'warning',
          message: String(issue.message || ''),
          suggestion: 'Update resume structure to ensure reliable ATS parsing.',
        });
      }
      for (const warn of atsRaw.warnings || []) {
        atsFeedback.push({
          id: `warn-${atsFeedback.length}`,
          category: 'clarity',
          severity: 'warning',
          message: String(warn),
          suggestion: 'Consider simplifying complex tables or multi-column layouts.',
        });
      }
    }

    resumeStudio = {
      candidateLabel: resumeDoc?.original_filename || 'Uploaded Resume',
      targetHeadline: targetRole,
      sections,
      atsScore: Math.round(Number(atsRaw?.parseability_score ?? 90)),
      atsFeedback,
    };
  }
  const interviewQuestions: InterviewQuestion[] = [];
  if (interviewPayload) {
    const pushQs = (arr: any[], cat: InterviewQuestion['category']) => {
      for (const q of arr || []) {
        interviewQuestions.push({
          id: `iq-${interviewQuestions.length + 1}`,
          category: cat,
          question: String(q.question || ''),
          whyItMatters: String(q.general_guidance || ''),
          relevantSkills: [],
          suggestedFramework: String(q.suggested_framework || 'STAR'),
          supportingExcerptIds: [],
          supportingExperienceNote: Array.isArray(q.grounded_facts) ? q.grounded_facts.join('; ') : '',
          followUps: [],
        });
      }
    };
    pushQs(interviewPayload.technical_questions, 'technical');
    pushQs(interviewPayload.behavioral_questions, 'behavioral');
    pushQs(interviewPayload.project_deep_dive_questions, 'project_specific');
  }
  let battlecard: BattlecardData | undefined;
  if (battlecardPayload) {
    battlecard = {
      targetCompany,
      targetRole,
      candidateIntroduction: String(battlecardPayload.role_summary || ''),
      strongestProjects: (battlecardPayload.project_highlights || []).map((p: string, idx: number) => ({
        title: `Highlight ${idx + 1}`,
        impact: p,
        relevance: 'Grounded in verified resume evidence.',
        excerptIds: [],
      })),
      keyTechnicalConcepts: (battlecardPayload.top_requirements || []).map((r: string) => ({
        concept: r,
        angle: 'Align discussion with verified experience.',
      })),
      likelyQuestions: (battlecardPayload.strongest_matches || []).map((m: string) => ({
        question: `How does your background support: ${m}?`,
        anchorPoint: m,
      })),
      behavioralExamples: (battlecardPayload.star_story_prompts || []).map((s: string, idx: number) => ({
        theme: `STAR Story ${idx + 1}`,
        situation: s,
        action: 'Walk through your concrete technical decisions.',
        result: 'Share only verified outcomes from your resume.',
      })),
      potentialWeaknesses: (battlecardPayload.weak_areas_and_reminders || []).map((w: string) => ({
        gap: w,
        mitigation: 'Acknowledge honestly and relate to adjacent verified experience.',
      })),
      questionsToAsk: battlecardPayload.interviewer_questions || [],
      finalChecklist: [
        { id: 'chk-1', label: 'Reviewed Truthfulness Ledger & accepted tailored resume claims', checked: false },
        { id: 'chk-2', label: 'Prepared 2-3 verified STAR stories', checked: false },
        { id: 'chk-3', label: 'Reviewed missing skill mitigations', checked: false },
      ],
    };
  }
  const latestRoadmap = roadmapsRes[0];
  const roadmap: RoadmapMilestone[] = (latestRoadmap?.tasks || []).map((t: any, idx: number) => {
    taskToRoadmapId.set(String(t.id), String(latestRoadmap.id));
    return {
      id: String(t.id),
      order: t.priority_rank ?? idx + 1,
      skill: String(t.skill_or_objective || ''),
      title: String(t.skill_or_objective || ''),
      description: String(t.rationale || ''),
      estimatedDuration: `${t.estimated_effort_hours ?? 6} hours`,
      priority: t.priority === 'high' ? 'high' : t.priority === 'low' ? 'low' : 'medium',
      supportingRequirementIds: [],
      deliverables: [String(t.practical_exercise || ''), String(t.completion_criteria || '')].filter(Boolean),
      completed: t.status === 'completed',
    };
  });
  let qualityReport: QualityVerificationReport | undefined;
  if (qualityPayload) {
    const total = Number(qualityPayload.total_claims) || claimsRes.length;
    const verified = Number(qualityPayload.verified_claims) || 0;
    const partial = Number(qualityPayload.partially_supported_claims) || 0;
    const unsupported = Number(qualityPayload.unsupported_claims) || 0;
    const accepted = claimsRes.filter((c) => c.verification_state === 'accepted').length;
    const rejected = claimsRes.filter((c) => c.verification_state === 'rejected').length;
    const edited = claimsRes.filter((c) => c.verification_state === 'user_edited').length;
    qualityReport = {
      totalClaims: total,
      verifiedClaims: verified,
      partiallySupportedClaims: partial,
      unsupportedClaims: unsupported,
      userEditedClaims: edited,
      acceptedClaims: accepted,
      rejectedClaims: rejected,
      groundedScore: Math.round((1 - (Number(qualityPayload.unsupported_claim_rate) || 0)) * 100),
      auditSummary: (qualityPayload.consistency_notes || []).join(' ') || 'All generated claims audited against source evidence.',
      flaggedClaimIds: claimsRes
        .filter((c) => c.verification_state === 'unsupported')
        .map((c) => String(c.id)),
    };
  }

  return {
    id: proj.id,
    title: proj.name,
    targetRole,
    targetCompany,
    createdAt: proj.created_at,
    updatedAt: proj.updated_at,
    status: mapProjectStatus(proj.workflow_status),
    resumeFileName: resumeDoc?.original_filename || 'resume.txt',
    resumeMimeType: resumeDoc?.mime_type || 'text/plain',
    resumeRawText: resumeDoc?.extracted_text || '',
    jobDescriptionText: '',
    analysisConfig: {
      strictEvidenceMode: true,
      redactPii: true,
      includeMockPrep: true,
    },
    latestExecutionId: proj.id,
    redactionReport: {
      redactedFields: ['email', 'phone', 'profile_url'],
      redactedCount: 0,
      originalCharCount: resumeDoc?.extracted_text?.length ?? 0,
      extractedSectionCount: new Set(resumeExcerpts.map((e) => e.section)).size,
    },
    resumeExcerpts,
    requirements,
    evidenceMatches,
    evidenceGraph: { nodes, edges },
    analysis,
    skillGaps,
    resumeStudio,
    interviewQuestions,
    battlecard,
    roadmap,
    qualityReport,
    mockSessions: interviewsRes.map(mapMockInterviewSession),
  };
}
export interface ExecutionStreamHandlers {
  onExecution: (execution: AgentExecutionRecord) => void;
  onComplete?: (status: string) => void;
  onError?: (err: Error) => void;
}

export function connectExecutionStream(
  execId: string,
  handlers: ExecutionStreamHandlers
): () => void {
  let closed = false;
  let lastEventId = 0;
  let activeController: AbortController | null = null;
  let retryDelay = 2000;
  let lastRefreshAt = 0;

  const refreshExecution = async (force = false) => {
    const now = Date.now();
    if (!force && now - lastRefreshAt < 1500) return;
    lastRefreshAt = now;
    try {
      const exec = await api.getExecution(execId);
      if (!closed) {
        handlers.onExecution(exec);
        if (['completed', 'partial', 'failed'].includes(exec.status)) {
          handlers.onComplete?.(exec.status);
          closed = true;
        }
      }
    } catch {
    }
  };

  const connect = async () => {
    if (closed) return;
    activeController = new AbortController();
    const headers = buildHeaders({
      Accept: 'text/event-stream',
      ...(lastEventId > 0 ? { 'Last-Event-ID': String(lastEventId) } : {}),
    });

    try {
      const res = await fetch(
        `${API_BASE}/api/v1/career-projects/${encodeURIComponent(execId)}/events?follow=true&since_seq=${lastEventId}`,
        {
          method: 'GET',
          headers,
          signal: activeController.signal,
        }
      );

      if (!res.ok || !res.body) {
        throw new ApiError('Unable to subscribe to execution stream.', res.status);
      }

      retryDelay = 1200;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!closed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          if (!frame.trim() || frame.startsWith(':')) continue;
          let eventName = 'message';
          let dataLine = '';
          for (const line of frame.split('\n')) {
            if (line.startsWith('id:')) {
              const parsed = Number.parseInt(line.slice(3).trim(), 10);
              if (!Number.isNaN(parsed)) lastEventId = Math.max(lastEventId, parsed);
            } else if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice(5).trim();
            }
          }
          if (!dataLine) continue;
          await refreshExecution();
          if (eventName === 'workflow.completed' || eventName === 'workflow.failed') {
            handlers.onComplete?.(eventName === 'workflow.completed' ? 'completed' : 'failed');
            closed = true;
            return;
          }
        }
      }

      await refreshExecution();
      if (!closed) {
        window.setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 1.8, 8000);
      }
    } catch (err) {
      if (closed) return;
      handlers.onError?.(err instanceof Error ? err : new Error('Stream disconnected'));
      window.setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 1.8, 8000);
    }
  };

  void connect();

  return () => {
    closed = true;
    activeController?.abort();
  };
}

function mapApplication(raw: Record<string, any>): ApplicationRecord {
  return {
    id: String(raw.id),
    company: String(raw.company || ''),
    role: String(raw.role || ''),
    status: (raw.status || 'saved') as ApplicationStatus,
    location: '',
    url: String(raw.job_url || ''),
    appliedDate: raw.applied_at ? String(raw.applied_at).slice(0, 10) : String(raw.created_at || '').slice(0, 10),
    updatedAt: String(raw.updated_at || raw.created_at || ''),
    notes: String(raw.notes || ''),
    projectId: raw.career_project_id ? String(raw.career_project_id) : undefined,
  };
}

function mapFrontendStatusToBackend(status?: ApplicationStatus): string | undefined {
  if (!status) return undefined;
  if (status === 'assessment') return 'interview';
  if (status === 'withdrawn') return 'rejected';
  return status;
}

export const api = {
  getContract: () => requestJson<BackendContract>('/api/v1/contract'),

  createWorkspace: async () => {
    const res = await requestJson<BackendWorkspace>('/api/v1/workspaces', {
      method: 'POST',
      body: JSON.stringify({ label: 'Private Workspace' }),
    });
    if (res.workspace_token) {
      setInMemoryCredential(res.workspace_token);
    }
    return mapWorkspace(res);
  },

  getCurrentWorkspace: async () => {
    if (!inMemorySessionCredential) {
      throw new ApiError('No active workspace credential.', 401, 'NO_CREDENTIAL');
    }
    const ws = await requestJson<BackendWorkspace>('/api/v1/workspaces/me');
    return mapWorkspace(ws);
  },

  updateWorkspaceSettings: async (body: { retentionDays: number; inactivityDeleteDays: number }) => {
    const ws = await requestJson<BackendWorkspace>('/api/v1/workspaces/me/retention', {
      method: 'PATCH',
      body: JSON.stringify({ retention_days: body.retentionDays || body.inactivityDeleteDays }),
    });
    return mapWorkspace(ws);
  },

  exportWorkspace: () =>
    downloadFileFromApi('/api/v1/workspaces/me/export', 'nextrole-workspace.json'),

  deleteWorkspace: async () => {
    const res = await requestJson<{ deleted: boolean }>('/api/v1/workspaces/me', {
      method: 'DELETE',
    });
    clearInMemoryCredential();
    return res;
  },

  uploadResumeFile: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('document_type', 'resume');
    const doc = await requestJson<BackendDocument>('/api/v1/documents', {
      method: 'POST',
      body: formData,
      timeoutMs: 60000,
    });
    uploadedDocIdsByFile.set(doc.original_filename, doc.id);
    const extracted = doc.extracted_text || '';
    return {
      documentId: doc.id,
      fileName: doc.original_filename,
      mimeType: doc.mime_type,
      sizeBytes: doc.file_size_bytes,
      charCount: extracted.length,
      extractedText: extracted,
    };
  },

  listProjects: async () => {
    const rows = await requestJson<BackendProject[]>('/api/v1/career-projects');
    return Promise.all(rows.map((p) => hydrateCareerProject(p)));
  },

  getProject: async (id: string) => {
    const proj = await requestJson<BackendProject>(
      `/api/v1/career-projects/${encodeURIComponent(id)}`
    );
    return hydrateCareerProject(proj);
  },

  createProject: async (payload: {
    title?: string;
    targetRole?: string;
    targetCompany?: string;
    resumeFileName: string;
    resumeMimeType: string;
    resumeRawText: string;
    jobDescriptionText: string;
    analysisConfig: {
      strictEvidenceMode: boolean;
      redactPii: boolean;
      includeMockPrep: boolean;
    };
    startImmediately: boolean;
  }) => {
    let resumeDocId = uploadedDocIdsByFile.get(payload.resumeFileName);
    if (!resumeDocId) {
      const textFile = new File(
        [payload.resumeRawText],
        payload.resumeFileName.endsWith('.txt') ? payload.resumeFileName : 'pasted-resume.txt',
        { type: 'text/plain' }
      );
      const uploaded = await api.uploadResumeFile(textFile);
      resumeDocId = uploaded.documentId;
    }

    const name =
      payload.title ||
      (payload.targetRole && payload.targetCompany
        ? `${payload.targetRole} — ${payload.targetCompany}`
        : payload.targetRole || 'Career Analysis Project');

    const created = await requestJson<BackendProject>('/api/v1/career-projects', {
      method: 'POST',
      body: JSON.stringify({
        name,
        resume_document_id: resumeDocId,
        jd_raw_text: payload.jobDescriptionText,
      }),
    });

    let execution: AgentExecutionRecord | null = null;
    if (payload.startImmediately) {
      await requestJson(`/api/v1/career-projects/${encodeURIComponent(created.id)}/career-pack`, {
        method: 'POST',
        body: JSON.stringify({ force_restart: false, run_sync: false }),
      });
      execution = await api.getExecution(created.id);
    }

    const project = await api.getProject(created.id);
    return { project, execution };
  },

  deleteProject: async (id: string) => {
    await requestJson<void>(`/api/v1/career-projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return { deleted: true };
  },

  startExecution: async (projectId: string, fromStageId?: AgentStageId) => {
    await requestJson(`/api/v1/career-projects/${encodeURIComponent(projectId)}/career-pack`, {
      method: 'POST',
      body: JSON.stringify({ force_restart: Boolean(fromStageId), run_sync: false }),
    });
    return api.getExecution(projectId);
  },

  listExecutions: async () => {
    const rows = await requestJson<BackendProject[]>('/api/v1/career-projects');
    return Promise.all(
      rows.map(async (p) => {
        const st = await requestJson<BackendStatusResponse>(
          `/api/v1/career-projects/${encodeURIComponent(p.id)}/career-pack/status`
        );
        return mapExecution(p, st);
      })
    );
  },

  getExecution: async (execId: string) => {
    const [proj, st] = await Promise.all([
      requestJson<BackendProject>(`/api/v1/career-projects/${encodeURIComponent(execId)}`),
      requestJson<BackendStatusResponse>(
        `/api/v1/career-projects/${encodeURIComponent(execId)}/career-pack/status`
      ),
    ]);
    return mapExecution(proj, st);
  },

  updateClaim: async (
    projectId: string,
    claimId: string,
    payload: { action: 'accept' | 'reject' | 'edit' | 'reset'; editedText?: string }
  ) => {
    const backendAction = payload.action === 'reset' ? 'accept' : payload.action;
    await requestJson(
      `/api/v1/career-projects/${encodeURIComponent(projectId)}/claims/${encodeURIComponent(claimId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          action: backendAction,
          user_edited_text: payload.editedText,
        }),
      }
    );
    return api.getProject(projectId);
  },

  updateSectionSummary: async (projectId: string, _sectionId: string, _tailoredSummary: string) => {
    return api.getProject(projectId);
  },

  exportResume: async (projectId: string, format: 'docx' | 'md' | 'pdf', _includeProvenance: boolean) => {
    const exportFormat = format === 'docx' ? 'docx' : 'pdf';
    const record = await requestJson<{ id: string; filename: string }>(
      `/api/v1/career-projects/${encodeURIComponent(projectId)}/exports`,
      {
        method: 'POST',
        body: JSON.stringify({ export_format: exportFormat, include_verified_unreviewed: true }),
      }
    );
    await downloadFileFromApi(
      `/api/v1/exports/${encodeURIComponent(record.id)}/download`,
      record.filename || `nextrole-resume.${exportFormat}`
    );
  },

  exportBattlecard: async (projectId: string) => {
    const project = await api.getProject(projectId);
    const bc = project.battlecard;
    if (!bc) throw new ApiError('Battlecard not generated yet.', 404);
    const md = [
      `# Interview Battlecard — ${bc.targetRole}`,
      '',
      bc.candidateIntroduction,
      '',
      '## Key Requirements',
      ...bc.keyTechnicalConcepts.map((c) => `- **${c.concept}**: ${c.angle}`),
      '',
      '## Potential Weak Areas & Mitigations',
      ...bc.potentialWeaknesses.map((w) => `- **${w.gap}**: ${w.mitigation}`),
      '',
      '## Questions to Ask the Interviewer',
      ...bc.questionsToAsk.map((q) => `- ${q}`),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nextrole-battlecard.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  toggleBattlecardCheck: async (projectId: string, _itemId: string, _checked: boolean) => {
    return api.getProject(projectId);
  },

  generateRoadmap: async (projectId: string) => {
    await requestJson(`/api/v1/career-projects/${encodeURIComponent(projectId)}/roadmaps`, {
      method: 'POST',
      body: JSON.stringify({ available_hours_per_week: 8 }),
    });
    return api.getProject(projectId);
  },

  toggleMilestone: async (projectId: string, milestoneId: string, completed: boolean) => {
    const roadmapId = taskToRoadmapId.get(milestoneId);
    if (roadmapId) {
      await requestJson(
        `/api/v1/roadmaps/${encodeURIComponent(roadmapId)}/tasks/${encodeURIComponent(milestoneId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: completed ? 'completed' : 'todo' }),
        }
      );
    }
    return api.getProject(projectId);
  },

  startMockInterview: async (projectId: string) => {
    const raw = await requestJson<Record<string, any>>(
      `/api/v1/career-projects/${encodeURIComponent(projectId)}/interviews`,
      {
        method: 'POST',
        body: JSON.stringify({ focus: 'mixed', max_questions: 5 }),
        timeoutMs: 60000,
      }
    );
    return mapMockInterviewSession(raw);
  },

  submitMockAnswer: async (_projectId: string, sessionId: string, answer: string) => {
    await requestJson(`/api/v1/interviews/${encodeURIComponent(sessionId)}/responses`, {
      method: 'POST',
      body: JSON.stringify({ user_response: answer }),
      timeoutMs: 60000,
    });
    const updated = await requestJson<Record<string, any>>(
      `/api/v1/interviews/${encodeURIComponent(sessionId)}`
    );
    return mapMockInterviewSession(updated);
  },

  listApplications: async () => {
    const rows = await requestJson<Array<Record<string, any>>>('/api/v1/applications');
    return rows.map(mapApplication);
  },

  createApplication: async (payload: Omit<ApplicationRecord, 'id' | 'updatedAt'>) => {
    const raw = await requestJson<Record<string, any>>('/api/v1/applications', {
      method: 'POST',
      body: JSON.stringify({
        career_project_id: payload.projectId || null,
        company: payload.company,
        role: payload.role,
        job_url: payload.url || null,
        status: mapFrontendStatusToBackend(payload.status) || 'saved',
        notes: payload.notes || null,
      }),
    });
    return mapApplication(raw);
  },

  updateApplication: async (
    appId: string,
    payload: Partial<Omit<ApplicationRecord, 'id' | 'updatedAt'>>
  ) => {
    const raw = await requestJson<Record<string, any>>(
      `/api/v1/applications/${encodeURIComponent(appId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          company: payload.company,
          role: payload.role,
          job_url: payload.url,
          status: mapFrontendStatusToBackend(payload.status),
          notes: payload.notes,
        }),
      }
    );
    return mapApplication(raw);
  },

  deleteApplication: async (appId: string) => {
    await requestJson<void>(`/api/v1/applications/${encodeURIComponent(appId)}`, {
      method: 'DELETE',
    });
    return { deleted: true };
  },
};