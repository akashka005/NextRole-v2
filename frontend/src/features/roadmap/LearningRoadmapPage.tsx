import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Clock, Map as MapIcon } from 'lucide-react';
import { api } from '../../api/client';
import { useProjectQuery, useToggleMilestoneMutation } from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
} from '../../components/ui/Primitives';

export function LearningRoadmapPage() {
  const { id } = useParams();
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const [generating, setGenerating] = useState(false);
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);
  const toggleMilestone = useToggleMilestoneMutation(id || '');

  if (isLoading) return <PageSkeleton rows={5} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load learning roadmap.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const milestones = [...(project.roadmap ?? [])].sort((a, b) => a.order - b.order);
  if (milestones.length === 0) {
    const canGenerate = project.status === 'completed' || project.status === 'partial';
    return (
      <EmptyState
        icon={MapIcon}
        title="Learning roadmap not generated yet"
        description="Generate a sequenced development plan mapped directly to your missing and partial job requirements."
        action={
          canGenerate ? (
            <Button
              loading={generating}
              onClick={async () => {
                setGenerating(true);
                try {
                  await api.generateRoadmap(project.id);
                  await refetch();
                  pushToast({ title: 'Adaptive learning roadmap generated', tone: 'success' });
                } catch (err) {
                  pushToast({
                    title: 'Roadmap generation failed',
                    description: err instanceof Error ? err.message : 'Please try again.',
                    tone: 'error',
                  });
                } finally {
                  setGenerating(false);
                }
              }}
            >
              Generate learning roadmap
            </Button>
          ) : (
            <Link to={`/projects/${project.id}`}>
              <Button>View execution timeline</Button>
            </Link>
          )
        }
      />
    );
  }

  const reqMap = new Map(project.requirements.map((r) => [r.id, r]));
  const completedCount = milestones.filter((m) => m.completed).length;

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader
        kicker="Learning Roadmap"
        title="Sequenced Skill Development Plan"
        editorialTitle
        description="Ordered milestones targeting your highest-priority capability gaps, each linked to the specific job requirements it resolves."
        actions={
          <div className="rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple px-4 py-2.5 text-right">
            <p className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
              Progress
            </p>
            <p className="font-mono-data text-[18px] font-bold text-[#171717] dark:text-white">
              <span className="text-[#F75001]">{completedCount}</span> / {milestones.length}{' '}
              <span className="text-[12px] font-normal text-[#6E6E73] dark:text-white/60">
                complete
              </span>
            </p>
          </div>
        }
      />

      <ol className="relative space-y-5">
        {milestones.map((m, idx) => (
          <li key={m.id} className="relative pl-11">
            {idx < milestones.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute left-[14px] top-9 bottom-[-26px] w-px bg-black/[0.1] dark:bg-white/[0.12]"
              />
            )}

            <button
              type="button"
              aria-label={m.completed ? `Mark "${m.title}" incomplete` : `Mark "${m.title}" complete`}
              onClick={() =>
                toggleMilestone.mutate({ milestoneId: m.id, completed: !m.completed })
              }
              className="absolute left-0 top-6 cursor-pointer bg-white dark:bg-[#000000] rounded-full transition-transform active:scale-95"
            >
              {m.completed ? (
                <CheckCircle2 className="w-7 h-7 text-[#1E7E4B] dark:text-emerald-400" strokeWidth={1.9} />
              ) : (
                <Circle
                  className="w-7 h-7 text-[#86868B] dark:text-[#737373] hover:text-[#F75001] transition-colors"
                  strokeWidth={1.8}
                />
              )}
            </button>

            <div className="rounded-[26px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5">
              <div
                className={`rounded-[20px] bg-white dark:bg-[#171717] border-apple p-5 md:p-6 space-y-4 transition-opacity ${m.completed ? 'opacity-75' : ''
                  }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#6E6E73] dark:text-white/60">
                      <span className="font-mono-data text-[11px] font-semibold text-white bg-[#F75001] px-2.5 py-0.5 rounded-full">
                        Milestone {String(m.order).padStart(2, '0')}
                      </span>
                      <span className="font-medium text-[#171717] dark:text-white">{m.skill}</span>
                      <span aria-hidden="true" className="text-[#86868B] dark:text-[#737373]">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-data text-[11.5px]">
                        <Clock className="w-3 h-3 text-[#F75001]" />
                        {m.estimatedDuration}
                      </span>
                    </div>
                    <h2
                      className={`font-runde text-[17.5px] font-bold tracking-[-0.015em] ${m.completed
                          ? 'line-through text-[#86868B] dark:text-[#737373]'
                          : 'text-[#171717] dark:text-white'
                        }`}
                    >
                      {m.title}
                    </h2>
                  </div>

                  <StatusText
                    tone={
                      m.priority === 'high'
                        ? 'error'
                        : m.priority === 'medium'
                          ? 'warning'
                          : 'neutral'
                    }
                    label={`${m.priority} priority`}
                    showIcon={false}
                    subtleSurface
                  />
                </div>

                <p className="text-[13.5px] text-[#6E6E73] dark:text-white/65 leading-relaxed">
                  {m.description}
                </p>

                {m.deliverables.length > 0 && (
                  <div className="space-y-2 pt-3.5 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <p className="font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                      Concrete deliverables to build verifiable evidence
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[13px] text-[#171717] dark:text-[#E5E5E5]">
                      {m.deliverables.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {m.supportingRequirementIds.length > 0 && (
                  <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] text-[12px] text-[#6E6E73] dark:text-white/60">
                    <span className="font-medium text-[#171717] dark:text-white">
                      Addresses requirements:{' '}
                    </span>
                    {m.supportingRequirementIds
                      .map((rid) => {
                        const r = reqMap.get(rid);
                        return r ? `${rid} (${r.title})` : rid;
                      })
                      .join(' · ')}
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}