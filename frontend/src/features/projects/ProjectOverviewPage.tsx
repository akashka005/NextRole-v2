import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Loader2,
  Map,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { connectExecutionStream } from '../../api/client';
import {
  queryKeys,
  useExecutionQuery,
  useProjectQuery,
  useStartExecutionMutation,
} from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  Button,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
  formatDuration,
  type SemanticTone,
} from '../../components/ui/Primitives';
import { SpringCollapse } from '../../components/ui/RareMotion';
import {
  AnimatedCounter,
  InlineAIStatus,
  StepPlayer,
  type InlineAIState,
} from '../../components/rareui';
import type { AgentExecutionRecord, AgentStageRecord, AgentStageStatus } from '../../types/domain';

function stageTone(status: AgentStageStatus): { tone: SemanticTone; label: string } {
  switch (status) {
    case 'completed':
      return { tone: 'success', label: 'Completed' };
    case 'running':
      return { tone: 'info', label: 'Running' };
    case 'retrying':
      return { tone: 'warning', label: 'Retrying' };
    case 'failed':
      return { tone: 'error', label: 'Failed' };
    case 'skipped':
      return { tone: 'neutral', label: 'Skipped' };
    default:
      return { tone: 'neutral', label: 'Pending' };
  }
}

function mapStageToAIState(
  executionStatus: AgentExecutionRecord['status'] | undefined,
  activeStage: AgentStageRecord | undefined
): { state: InlineAIState; label: string; subContext?: string } {
  if (executionStatus === 'completed') {
    return {
      state: 'done',
      label: 'Pipeline complete',
      subContext: 'All evidence-grounded outputs ready',
    };
  }
  if (executionStatus === 'failed') {
    return {
      state: 'error',
      label: activeStage ? `Failed at ${activeStage.name}` : 'Pipeline encountered an error',
      subContext: activeStage?.errorMessage || 'Inspect the stage below to retry',
    };
  }
  if (executionStatus === 'partial') {
    return {
      state: 'verifying',
      label: 'Partial results available',
      subContext: 'Completed modules remain usable below',
    };
  }
  if (activeStage) {
    const lower = activeStage.name.toLowerCase();
    const aiState: InlineAIState = lower.includes('verify') || lower.includes('audit')
      ? 'verifying'
      : lower.includes('resume') || lower.includes('battlecard') || lower.includes('write')
        ? 'writing'
        : lower.includes('analy') || lower.includes('gap') || lower.includes('extract')
          ? 'analyzing'
          : 'thinking';
    return {
      state: aiState,
      label: activeStage.name,
      subContext: activeStage.outputSummary || activeStage.description,
    };
  }
  return {
    state: 'thinking',
    label: 'Awaiting pipeline execution',
    subContext: 'Start or re-run the orchestrator to stream live updates',
  };
}

export function ProjectOverviewPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const pushToast = useWorkspaceStore((s) => s.pushToast);

  const projectQuery = useProjectQuery(id);
  const latestExecId = projectQuery.data?.latestExecutionId;
  const executionQuery = useExecutionQuery(latestExecId);
  const startExecution = useStartExecutionMutation(id || '');

  const [liveExecution, setLiveExecution] = useState<AgentExecutionRecord | null>(null);
  const [expandedStages, setExpandedStages] = useState<Record<string, boolean>>({});
  const [streamConnected, setStreamConnected] = useState(false);
  const [focusedStageIdx, setFocusedStageIdx] = useState(0);

  const activeExecution = liveExecution ?? executionQuery.data ?? null;
  useEffect(() => {
    setLiveExecution(null);
  }, [id, latestExecId]);
  useEffect(() => {
    if (!latestExecId) return;
    const status = executionQuery.data?.status;
    if (status === 'completed' || status === 'failed' || status === 'partial') {
      return;
    }

    setStreamConnected(true);
    const disconnect = connectExecutionStream(latestExecId, {
      onExecution: (exec) => {
        setLiveExecution(exec);
        qc.setQueryData(queryKeys.execution(exec.id), exec);
        if (id) {
          void qc.invalidateQueries({ queryKey: queryKeys.project(id) });
        }
      },
      onComplete: () => {
        setStreamConnected(false);
        if (id) {
          void qc.invalidateQueries({ queryKey: queryKeys.project(id) });
          void qc.invalidateQueries({ queryKey: queryKeys.projects });
          void qc.invalidateQueries({ queryKey: queryKeys.executions });
        }
      },
      onError: () => {
        setStreamConnected(false);
      },
    });

    return () => {
      setStreamConnected(false);
      disconnect();
    };
  }, [latestExecId, executionQuery.data?.status, id, qc]);

  const stages = activeExecution?.stages ?? [];
  const runningIdx = stages.findIndex((s) => s.status === 'running' || s.status === 'retrying');

  useEffect(() => {
    if (runningIdx >= 0) {
      setFocusedStageIdx(runningIdx);
    }
  }, [runningIdx]);

  if (projectQuery.isLoading) return <PageSkeleton rows={7} />;
  if (projectQuery.isError || !projectQuery.data) {
    return (
      <ErrorState
        message={projectQuery.error?.message || 'Career project not found.'}
        onRetry={() => void projectQuery.refetch()}
      />
    );
  }

  const project = projectQuery.data;
  const completedCount = stages.filter((s) => s.status === 'completed').length;
  const isRunning = activeExecution?.status === 'running' || activeExecution?.status === 'queued';
  const currentStage =
    stages.find((s) => s.status === 'running' || s.status === 'retrying') ??
    stages.find((s) => s.status === 'failed') ??
    stages[focusedStageIdx];
  const aiStatusInfo = mapStageToAIState(activeExecution?.status, currentStage);

  const toggleExpand = (stageId: string) => {
    setExpandedStages((prev) => ({ ...prev, [stageId]: !prev[stageId] }));
  };

  const handleStepPlayerChange = (nextIdx: number) => {
    setFocusedStageIdx(nextIdx);
    const targetStage = stages[nextIdx];
    if (targetStage) {
      setExpandedStages((prev) => ({ ...prev, [targetStage.id]: true }));
    }
  };

  const handleRetryStage = async (stage: AgentStageRecord) => {
    try {
      const exec = await startExecution.mutateAsync(stage.id);
      setLiveExecution(exec);
      pushToast({
        title: `Retrying from "${stage.name}"`,
        description: 'Earlier completed outputs are preserved.',
        tone: 'neutral',
      });
    } catch (err) {
      pushToast({
        title: 'Retry failed',
        description: err instanceof Error ? err.message : 'Unable to restart stage.',
        tone: 'error',
      });
    }
  };

  const handleRerunFull = async () => {
    try {
      const exec = await startExecution.mutateAsync(undefined);
      setLiveExecution(exec);
      pushToast({ title: 'Full pipeline re-run started', tone: 'neutral' });
    } catch (err) {
      pushToast({
        title: 'Could not start pipeline',
        description: err instanceof Error ? err.message : 'Try again.',
        tone: 'error',
      });
    }
  };

  const outputModules = [
    {
      title: 'Analysis Overview',
      description: 'Explainable match score, dimension breakdown, and strengths.',
      to: `/projects/${project.id}/analysis`,
      icon: Target,
      ready: Boolean(project.analysis),
      meta: project.analysis ? `${project.analysis.overallScore}/100 alignment` : 'Awaiting Stage 3',
    },
    {
      title: 'Evidence Intelligence',
      description: 'Interactive requirement-to-excerpt graph and truthfulness ledger.',
      to: `/projects/${project.id}/evidence`,
      icon: GitBranch,
      ready: project.evidenceMatches.length > 0,
      meta:
        project.evidenceMatches.length > 0
          ? `${project.evidenceMatches.length} requirements mapped`
          : 'Awaiting Stage 3',
    },
    {
      title: 'Skill Gap Analysis',
      description: 'Prioritized required, demonstrated, partial, and missing skills.',
      to: `/projects/${project.id}/skills`,
      icon: ShieldCheck,
      ready: project.skillGaps.length > 0,
      meta:
        project.skillGaps.length > 0 ? `${project.skillGaps.length} skills audited` : 'Awaiting Stage 3',
    },
    {
      title: 'Resume Studio',
      description: 'Editorial tailoring, before/after diff, claim review, and DOCX export.',
      to: `/projects/${project.id}/resume`,
      icon: FileText,
      ready: Boolean(project.resumeStudio),
      meta: project.resumeStudio
        ? `${project.resumeStudio.sections.reduce((a, s) => a + s.claims.length, 0)} provenance claims`
        : 'Awaiting Stage 4',
    },
    {
      title: 'Interview Preparation',
      description: 'Technical, behavioral, and role-specific questions with frameworks.',
      to: `/projects/${project.id}/interview`,
      icon: ClipboardList,
      ready: project.interviewQuestions.length > 0,
      meta:
        project.interviewQuestions.length > 0
          ? `${project.interviewQuestions.length} questions`
          : 'Awaiting Stage 5',
    },
    {
      title: 'Interview Battlecard',
      description: 'Compact, print-ready interview-day executive briefing.',
      to: `/projects/${project.id}/battlecard`,
      icon: FileSpreadsheet,
      ready: Boolean(project.battlecard),
      meta: project.battlecard ? 'Ready to print' : 'Awaiting Stage 6',
    },
    {
      title: 'Learning Roadmap',
      description: 'Structured skill development milestones tied to job requirements.',
      to: `/projects/${project.id}/roadmap`,
      icon: Map,
      ready: project.roadmap.length > 0,
      meta:
        project.roadmap.length > 0
          ? `${project.roadmap.filter((m) => m.completed).length}/${project.roadmap.length} completed`
          : 'Awaiting Stage 3',
    },
    {
      title: 'Mock Interview',
      description: 'Focused one-question-at-a-time practice with evidence feedback.',
      to: `/projects/${project.id}/mock-interview`,
      icon: MessageSquare,
      ready: project.resumeExcerpts.length > 0 && project.requirements.length > 0,
      meta:
        project.mockSessions.length > 0
          ? `${project.mockSessions.length} session(s)`
          : 'Ready after Stage 2',
    },
  ];

  const readyModulesCount = outputModules.filter((m) => m.ready).length;

  return (
    <div className="space-y-8">
      <PageHeader
        kicker={`${project.targetCompany} · Source: ${project.resumeFileName}`}
        title={project.title}
        editorialTitle
        description={
          isRunning
            ? 'The backend agent pipeline is executing. You may navigate freely—progress continues on the server and reconnects automatically.'
            : project.status === 'partial'
              ? 'Some workflow stages completed while a downstream stage encountered an error. Available outputs below remain fully usable.'
              : 'Inspect every workflow stage below or jump directly into any generated intelligence workspace.'
        }
        actions={
          <div className="flex items-center gap-2.5">
            {project.analysis && (
              <Link to={`/projects/${project.id}/analysis`}>
                <Button>
                  <span>Open Analysis Overview</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            )}
            <Button
              variant="secondary"
              loading={startExecution.isPending}
              disabled={isRunning}
              onClick={handleRerunFull}
            >
              <RefreshCw className="w-4 h-4" />
              <span>Re-run pipeline</span>
            </Button>
          </div>
        }
      />
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono-data uppercase tracking-[0.08em] text-[#86868B] dark:text-[#737373]">
              Orchestrator Status
            </span>
            {streamConnected && isRunning && (
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-mono-data text-[#F75001]">
                <span className="w-2 h-2 rounded-full bg-[#F75001] animate-pulse" />
                Live SSE stream
              </span>
            )}
          </div>
          <InlineAIStatus
            status={aiStatusInfo.state}
            label={aiStatusInfo.label}
            subContext={aiStatusInfo.subContext}
            showElapsed={isRunning}
            className="w-full"
          />
        </div>

        <div className="lg:col-span-2 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 flex flex-col justify-between">
          <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">Stages complete</p>
          <p className="text-[28px] font-bold text-[#171717] dark:text-white font-mono-data mt-1">
            <AnimatedCounter value={completedCount} />
            <span className="text-[#86868B] dark:text-[#737373]">/{stages.length || 7}</span>
          </p>
        </div>

        <div className="lg:col-span-2 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 flex flex-col justify-between">
          <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">Alignment score</p>
          <p className="text-[28px] font-bold text-[#F75001] font-mono-data mt-1">
            {project.analysis ? (
              <AnimatedCounter value={project.analysis.overallScore} suffix="/100" />
            ) : (
              <span className="text-[#86868B] dark:text-[#737373]">—</span>
            )}
          </p>
        </div>

        <div className="lg:col-span-2 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 flex flex-col justify-between">
          <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">Modules unlocked</p>
          <p className="text-[28px] font-bold text-[#171717] dark:text-white font-mono-data mt-1">
            <AnimatedCounter value={readyModulesCount} />
            <span className="text-[#86868B] dark:text-[#737373]">/{outputModules.length}</span>
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white">
                Agent execution timeline
              </h2>
              <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                {activeExecution
                  ? `${completedCount} of ${stages.length} stages completed · Execution ${activeExecution.id}`
                  : 'No execution started yet'}
              </p>
            </div>

            {stages.length > 0 && (
              <StepPlayer
                steps={stages.length}
                value={Math.min(focusedStageIdx, stages.length - 1)}
                onValueChange={handleStepPlayerChange}
              />
            )}
          </div>

          <div className="rare-bezel">
            <div className="rare-bezel-inner divide-y divide-black/6 dark:divide-white/7 overflow-hidden">
              {stages.map((stage, idx) => {
                const isFocused = idx === focusedStageIdx;
                const expanded = Boolean(
                  expandedStages[stage.id] ||
                  stage.status === 'failed' ||
                  stage.status === 'running'
                );
                const info = stageTone(stage.status);

                return (
                  <div
                    key={stage.id}
                    className={`p-4 sm:p-5 transition-colors ${isFocused ? 'bg-[#F5F5F7]/70 dark:bg-[#262626]/45' : ''
                      }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 shrink-0">
                        {stage.status === 'completed' ? (
                          <CheckCircle2
                            className="w-5 h-5 text-emerald-600 dark:text-emerald-400"
                            strokeWidth={1.9}
                          />
                        ) : stage.status === 'running' ? (
                          <Loader2
                            className="w-5 h-5 text-[#F75001] animate-spin"
                            strokeWidth={1.9}
                          />
                        ) : stage.status === 'failed' ? (
                          <AlertCircle
                            className="w-5 h-5 text-[#D92D20] dark:text-[#FF5B52]"
                            strokeWidth={1.9}
                          />
                        ) : (
                          <Circle
                            className="w-5 h-5 text-black/20 dark:text-white/20"
                            strokeWidth={1.75}
                          />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setFocusedStageIdx(idx);
                            toggleExpand(stage.id);
                          }}
                          className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-mono-data text-[11px] ${isFocused || stage.status === 'running'
                                    ? 'text-[#F75001]'
                                    : 'text-[#86868B] dark:text-[#737373]'
                                  }`}
                              >
                                0{idx + 1}
                              </span>
                              <span className="text-[14px] font-semibold text-[#171717] dark:text-white">
                                {stage.name}
                              </span>
                            </div>
                            {stage.outputSummary && (
                              <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1] mt-1 leading-relaxed">
                                {stage.outputSummary}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {stage.durationMs !== undefined && (
                              <span className="font-mono-data text-[12px] text-[#86868B] dark:text-[#737373]">
                                {formatDuration(stage.durationMs)}
                              </span>
                            )}
                            <StatusText
                              tone={info.tone}
                              label={info.label}
                              showIcon={false}
                              subtleSurface
                            />
                            {expanded ? (
                              <ChevronDown className="w-4 h-4 text-[#86868B] dark:text-[#737373]" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-[#86868B] dark:text-[#737373]" />
                            )}
                          </div>
                        </button>
                        <SpringCollapse open={expanded}>
                          <div className="mt-3.5 pt-3.5 border-t border-black/6 dark:border-white/7 space-y-2.5 text-[12px]">
                            <p className="text-[#6E6E73] dark:text-[#A1A1A1] leading-relaxed">
                              {stage.description}
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[14px] p-3">
                              <div>
                                <span className="text-[#86868B] dark:text-[#737373] block">
                                  Trace identifier
                                </span>
                                <span className="font-mono-data text-[#171717] dark:text-white">
                                  {stage.traceId}
                                </span>
                              </div>
                              <div>
                                <span className="text-[#86868B] dark:text-[#737373] block">
                                  Input summary
                                </span>
                                <span className="text-[#171717] dark:text-white">
                                  {stage.inputSummary || 'Awaiting upstream artifacts'}
                                </span>
                              </div>
                            </div>

                            {stage.validationResult && (
                              <div className="space-y-1">
                                <p className="font-medium text-[#171717] dark:text-white">
                                  Validation notes
                                </p>
                                <ul className="space-y-1 text-[#6E6E73] dark:text-[#A1A1A1] list-disc pl-4">
                                  {stage.validationResult.notes.map((n, i) => (
                                    <li key={i}>{n}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {stage.errorMessage && (
                              <div className="p-3 rounded-[14px] bg-[#FEECEB] dark:bg-[#FF3B30]/15 text-[#D92D20] dark:text-[#FF5B52] space-y-2">
                                <p className="font-medium">Stage error: {stage.errorMessage}</p>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  loading={startExecution.isPending}
                                  onClick={() => void handleRetryStage(stage)}
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Retry from this stage</span>
                                </Button>
                              </div>
                            )}
                          </div>
                        </SpringCollapse>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        <section className="lg:col-span-5 space-y-4">
          <div>
            <h2 className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white">
              Generated outputs
            </h2>
            <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
              Workspaces unlock progressively as their backend stage completes.
            </p>
          </div>

          <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-2 space-y-2">
            {outputModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className={`bg-white dark:bg-[#171717] border-apple rounded-[20px] p-4 flex items-start justify-between gap-3 transition-colors ${mod.ready
                      ? 'hover:bg-[#F5F5F7]/70 dark:hover:bg-[#1F1F1F]'
                      : 'opacity-55'
                    }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple text-[#F75001] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" strokeWidth={1.8} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#171717] dark:text-white">
                        {mod.title}
                      </p>
                      <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1] mt-0.5">
                        {mod.description}
                      </p>
                      <p className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373] mt-1">
                        {mod.meta}
                      </p>
                    </div>
                  </div>

                  {mod.ready ? (
                    <Link
                      to={mod.to}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#171717] dark:text-white hover:text-[#F75001] whitespace-nowrap shrink-0 mt-1 px-2.5 py-1 rounded-full bg-[#F5F5F7] dark:bg-[#262626] transition-colors"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#F75001]" />
                    </Link>
                  ) : (
                    <span className="text-[11.5px] font-mono-data text-[#86868B] dark:text-[#737373] whitespace-nowrap shrink-0 mt-1.5">
                      Pending
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}