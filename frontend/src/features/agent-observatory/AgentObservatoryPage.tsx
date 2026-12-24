import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react';
import { useExecutionsQuery } from '../../hooks/useQueries';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
  formatDuration,
  formatRelativeDate,
  type SemanticTone,
} from '../../components/ui/Primitives';
import { AnimatedCounter, InlineAIStatus } from '../../components/rareui';
import type { AgentStageStatus } from '../../types/domain';

function execTone(status: string): { tone: SemanticTone; label: string } {
  switch (status) {
    case 'completed':
      return { tone: 'success', label: 'Completed' };
    case 'running':
    case 'queued':
      return { tone: 'info', label: 'Running' };
    case 'partial':
      return { tone: 'warning', label: 'Partial' };
    case 'failed':
      return { tone: 'error', label: 'Failed' };
    default:
      return { tone: 'neutral', label: status };
  }
}

function stageTone(status: AgentStageStatus): SemanticTone {
  switch (status) {
    case 'completed':
      return 'success';
    case 'running':
      return 'info';
    case 'retrying':
      return 'warning';
    case 'failed':
      return 'error';
    default:
      return 'neutral';
  }
}

export function AgentObservatoryPage() {
  const { data: executions = [], isLoading, isError, error, refetch } = useExecutionsQuery();
  const [expandedExecs, setExpandedExecs] = useState<Record<string, boolean>>({});

  const telemetry = useMemo(() => {
    const totalRuns = executions.length;
    const completedStages = executions.reduce(
      (sum, ex) => sum + ex.stages.filter((s) => s.status === 'completed').length,
      0
    );
    const totalRetries = executions.reduce(
      (sum, ex) => sum + ex.stages.reduce((acc, s) => acc + s.retryCount, 0),
      0
    );
    const activeRuns = executions.filter(
      (ex) => ex.status === 'running' || ex.status === 'queued'
    ).length;
    return { totalRuns, completedStages, totalRetries, activeRuns };
  }, [executions]);

  if (isLoading) return <PageSkeleton rows={5} />;
  if (isError) return <ErrorState message={error.message} onRetry={() => void refetch()} />;

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        kicker="System Transparency"
        title="Agent Observatory & Traces"
        description="Inspect every backend workflow execution, stage duration, retry count, validation check, and trace identifier—without exposing credentials or raw PII."
      />

      {executions.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No workflow traces recorded yet"
          description="Create a career project to observe real seven-stage agent orchestration events and validation traces here."
          action={
            <Link to="/projects/new">
              <Button>Start new analysis</Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5">
              <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-4 space-y-1">
                <p className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                  Workflow Runs
                </p>
                <p className="text-[24px] font-bold text-[#171717] dark:text-white">
                  <AnimatedCounter value={telemetry.totalRuns} />
                </p>
              </div>
            </div>

            <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5">
              <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-4 space-y-1">
                <p className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                  Completed Stages
                </p>
                <p className="text-[24px] font-bold text-[#F75001]">
                  <AnimatedCounter value={telemetry.completedStages} />
                </p>
              </div>
            </div>

            <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5">
              <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-4 space-y-1">
                <p className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                  Active Pipelines
                </p>
                <p className="text-[24px] font-bold text-[#171717] dark:text-white">
                  <AnimatedCounter value={telemetry.activeRuns} />
                </p>
              </div>
            </div>

            <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5">
              <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-4 space-y-1">
                <p className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                  Total Retries
                </p>
                <p className="text-[24px] font-bold text-[#171717] dark:text-white">
                  <AnimatedCounter value={telemetry.totalRetries} />
                </p>
              </div>
            </div>
          </div>
          <div className="space-y-4">
            {executions.map((exec, index) => {
              const expanded = expandedExecs[exec.id] ?? index === 0;
              const tone = execTone(exec.status);
              const totalDuration = exec.stages.reduce((acc, s) => acc + (s.durationMs ?? 0), 0);
              const completedStages = exec.stages.filter((s) => s.status === 'completed').length;
              const isRunning = exec.status === 'running' || exec.status === 'queued';

              return (
                <section
                  key={exec.id}
                  className="rounded-[26px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5"
                >
                  <div className="rounded-[20px] bg-white dark:bg-[#171717] border-apple overflow-hidden">
                    <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedExecs((prev) => ({ ...prev, [exec.id]: !expanded }))
                        }
                        className="flex items-start gap-3 text-left cursor-pointer group"
                      >
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] dark:bg-[#262626] text-[#6E6E73] dark:text-white/60 group-hover:text-[#171717] dark:group-hover:text-white transition-colors">
                          {expanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </span>
                        <div>
                          <p className="font-runde text-[15.5px] font-bold tracking-tight text-[#171717] dark:text-white group-hover:text-[#F75001] transition-colors">
                            {exec.projectTitle}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#6E6E73] dark:text-white/60 mt-1">
                            <span className="font-mono-data text-[#F75001]">{exec.id}</span>
                            <span aria-hidden="true">·</span>
                            <span>Started {formatRelativeDate(exec.startedAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-data">
                              {completedStages}/{exec.stages.length} stages
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-data">
                              {totalDuration > 0 ? formatDuration(totalDuration) : 'Active'}
                            </span>
                          </div>
                        </div>
                      </button>

                      <div className="flex flex-wrap items-center gap-3 shrink-0 pl-10 sm:pl-0">
                        <InlineAIStatus
                          status={
                            isRunning
                              ? 'analyzing'
                              : exec.status === 'failed'
                                ? 'error'
                                : 'done'
                          }
                          label={isRunning ? 'Executing pipeline...' : tone.label}
                          showElapsed={isRunning}
                        />
                        <Link
                          to={`/projects/${exec.projectId}`}
                          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#171717] dark:text-white hover:text-[#F75001] transition-colors"
                        >
                          <span>Open project</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#F75001]" />
                        </Link>
                      </div>
                    </div>

                    {expanded && (
                      <div className="border-t border-black/[0.06] dark:border-white/[0.07] overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[12px] min-w-[680px]">
                          <thead>
                            <tr className="bg-[#F5F5F7]/80 dark:bg-[#121212]/80 border-b border-black/[0.06] dark:border-white/[0.07] font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                              <th className="py-3 px-5">Stage</th>
                              <th className="py-3 px-3">Status</th>
                              <th className="py-3 px-3">Trace ID</th>
                              <th className="py-3 px-3 text-right">Duration</th>
                              <th className="py-3 px-3 text-right">Retries</th>
                              <th className="py-3 px-5">Validation / Outcome</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                            {exec.stages.map((st, idx) => (
                              <tr
                                key={st.id}
                                className="align-top hover:bg-[#F5F5F7]/50 dark:hover:bg-[#1F1F1F] transition-colors"
                              >
                                <td className="py-3.5 px-5 font-medium text-[#171717] dark:text-white">
                                  <span className="font-mono-data text-[#F75001] mr-2">
                                    0{idx + 1}
                                  </span>
                                  {st.name}
                                </td>
                                <td className="py-3.5 px-3">
                                  <StatusText
                                    tone={stageTone(st.status)}
                                    label={st.status}
                                    showIcon={false}
                                    subtleSurface
                                  />
                                </td>
                                <td className="py-3.5 px-3 font-mono-data text-[#6E6E73] dark:text-white/60">
                                  {st.traceId}
                                </td>
                                <td className="py-3.5 px-3 text-right font-mono-data text-[#171717] dark:text-white">
                                  {formatDuration(st.durationMs)}
                                </td>
                                <td className="py-3.5 px-3 text-right font-mono-data text-[#6E6E73] dark:text-white/60">
                                  {st.retryCount}
                                </td>
                                <td className="py-3.5 px-5 text-[#6E6E73] dark:text-white/65 max-w-md leading-relaxed">
                                  {st.errorMessage ? (
                                    <span className="text-[#D92D20] dark:text-[#FF5B52]">
                                      {st.errorMessage}
                                    </span>
                                  ) : (
                                    st.outputSummary || 'Pending execution'
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}