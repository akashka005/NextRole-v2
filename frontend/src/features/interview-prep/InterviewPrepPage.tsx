import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import { useProjectQuery } from '../../hooks/useQueries';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
} from '../../components/ui/Primitives';
import { SpringCollapse } from '../../components/ui/RareMotion';
import { GooeyNav } from '../../components/rareui';
import type { InterviewQuestion } from '../../types/domain';

const CATEGORIES: Array<{ id: InterviewQuestion['category']; label: string }> = [
  { id: 'technical', label: 'Technical' },
  { id: 'behavioral', label: 'Behavioral' },
  { id: 'project_specific', label: 'Project-specific' },
  { id: 'role_specific', label: 'Role-specific' },
];

export function InterviewPrepPage() {
  const { id } = useParams();
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);

  const [activeCategory, setActiveCategory] = useState<'all' | InterviewQuestion['category']>('all');
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  const questions = project?.interviewQuestions ?? [];
  const excerptMap = useMemo(
    () => new Map((project?.resumeExcerpts ?? []).map((e) => [e.id, e])),
    [project?.resumeExcerpts]
  );

  const visible = useMemo(
    () =>
      activeCategory === 'all'
        ? questions
        : questions.filter((q) => q.category === activeCategory),
    [questions, activeCategory]
  );

  if (isLoading) return <PageSkeleton rows={5} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load interview preparation.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (questions.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Interview preparation awaiting generation"
        description="Complete Stage 5 (Interview preparation) to view role-specific questions, suggested answer frameworks, and supporting evidence."
        action={
          <Link to={`/projects/${project.id}`}>
            <Button>View execution timeline</Button>
          </Link>
        }
      />
    );
  }

  const toggle = (qid: string) =>
    setOpenIds((prev) => ({ ...prev, [qid]: !prev[qid] }));

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        kicker="Interview Preparation"
        title="Evidence-Anchored Question Bank"
        description="Expand any question to reveal why interviewers ask it, a structured response framework, linked resume evidence, and likely follow-ups."
        actions={
          <div className="flex items-center gap-2.5">
            <Link to={`/projects/${project.id}/battlecard`}>
              <Button variant="secondary">Open Battlecard</Button>
            </Link>
            <Link to={`/projects/${project.id}/mock-interview`}>
              <Button>Practice Mock Interview</Button>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="overflow-x-auto max-w-full pb-1">
          <GooeyNav
            size="sm"
            value={activeCategory}
            onChange={setActiveCategory}
            items={[
              { value: 'all', label: 'All', count: questions.length },
              ...CATEGORIES.map((cat) => ({
                value: cat.id,
                label: cat.label,
                count: questions.filter((q) => q.category === cat.id).length,
              })),
            ]}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            const allOpen = visible.every((q) => openIds[q.id]);
            const next: Record<string, boolean> = {};
            if (!allOpen) {
              visible.forEach((q) => {
                next[q.id] = true;
              });
            }
            setOpenIds(next);
          }}
          className="text-[12.5px] font-medium text-[#6E6E73] dark:text-white/60 hover:text-[#F75001] cursor-pointer transition-colors"
        >
          {visible.every((q) => openIds[q.id]) ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      <div className="space-y-3.5">
        {visible.map((q, idx) => {
          const isOpen = Boolean(openIds[q.id]);
          const catLabel =
            CATEGORIES.find((c) => c.id === q.category)?.label || q.category;

          return (
            <div
              key={q.id}
              className="rounded-[26px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5"
            >
              <div className="rounded-[20px] bg-white dark:bg-[#171717] border-apple p-5 transition-colors">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(q.id)}
                  className="w-full text-left flex items-start justify-between gap-4 cursor-pointer group"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#6E6E73] dark:text-white/60">
                      <span className="font-mono-data text-[11px] font-semibold text-[#F75001] bg-[#F75001]/10 px-2 py-0.5 rounded-full">
                        Q{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="font-medium text-[#171717] dark:text-white">
                        {catLabel}
                      </span>
                      {q.relevantSkills.length > 0 && (
                        <>
                          <span aria-hidden="true" className="text-[#86868B] dark:text-[#737373]">
                            ·
                          </span>
                          <span>{q.relevantSkills.join(', ')}</span>
                        </>
                      )}
                    </div>
                    <h2 className="font-runde text-[16.5px] font-bold tracking-[-0.015em] text-[#171717] dark:text-white leading-snug group-hover:text-[#F75001] transition-colors">
                      {q.question}
                    </h2>
                  </div>
                  <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] dark:bg-[#262626] text-[#6E6E73] dark:text-white/60 group-hover:text-[#171717] dark:group-hover:text-white transition-colors">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </span>
                </button>

                <SpringCollapse open={isOpen}>
                  <div className="mt-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.07] grid grid-cols-1 lg:grid-cols-12 gap-6 text-[13.5px]">
                    <div className="lg:col-span-7 space-y-4">
                      <div>
                        <h3 className="font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] mb-1">
                          Why this question matters
                        </h3>
                        <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                          {q.whyItMatters}
                        </p>
                      </div>

                      <div>
                        <h3 className="font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] mb-1">
                          Suggested answer framework
                        </h3>
                        <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed whitespace-pre-line">
                          {q.suggestedFramework}
                        </p>
                      </div>

                      {q.followUps.length > 0 && (
                        <div>
                          <h3 className="font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] mb-1.5">
                            Likely follow-up probes
                          </h3>
                          <ul className="list-disc pl-4 space-y-1 text-[#171717] dark:text-[#E5E5E5]">
                            {q.followUps.map((f, i) => (
                              <li key={i}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-5 space-y-3 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-2xl p-4">
                      <h3 className="font-runde text-[13px] font-bold text-[#171717] dark:text-white">
                        Supporting resume evidence
                      </h3>
                      <p className="text-[12.5px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                        {q.supportingExperienceNote}
                      </p>
                      {q.supportingExcerptIds.length > 0 && (
                        <div className="space-y-2.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
                          {q.supportingExcerptIds.map((eid) => {
                            const ex = excerptMap.get(eid);
                            if (!ex) return null;
                            return (
                              <div key={eid} className="text-[12px] space-y-0.5">
                                <span className="font-mono-data text-[11px] text-[#F75001] block">
                                  {ex.id} · {ex.section}
                                </span>
                                <span className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed block">
                                  {ex.text}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </SpringCollapse>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}