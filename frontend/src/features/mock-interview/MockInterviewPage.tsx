import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MessageSquare, Play, Send } from 'lucide-react';
import { api } from '../../api/client';
import { queryKeys, useProjectQuery } from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
} from '../../components/ui/Primitives';
import { FluidOrb, InlineAIStatus } from '../../components/rareui';
import type { MockInterviewSession } from '../../types/domain';

export function MockInterviewPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);

  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [answerDraft, setAnswerDraft] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  if (isLoading) return <PageSkeleton rows={4} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load Mock Interview.'}
        onRetry={() => void refetch()}
      />
    );
  }

  const ready = project.resumeExcerpts.length > 0 && project.requirements.length > 0;
  if (!ready) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="Mock interview requires parsed resume & job requirements"
        description="Complete Stage 1 and Stage 2 in your career project pipeline before launching an evidence-grounded mock interview."
        action={
          <Link to={`/projects/${project.id}`}>
            <Button>View execution timeline</Button>
          </Link>
        }
      />
    );
  }

  const sessions = project.mockSessions ?? [];
  const activeSession: MockInterviewSession | null =
    sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;

  const handleStartSession = async () => {
    setStarting(true);
    try {
      const session = await api.startMockInterview(project.id);
      setActiveSessionId(session.id);
      setAnswerDraft('');
      await qc.invalidateQueries({ queryKey: queryKeys.project(project.id) });
      pushToast({ title: 'Mock interview session started', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not start mock interview',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!activeSession || answerDraft.trim().length < 15) return;
    setSubmitting(true);
    try {
      await api.submitMockAnswer(project.id, activeSession.id, answerDraft.trim());
      setAnswerDraft('');
      await qc.invalidateQueries({ queryKey: queryKeys.project(project.id) });
    } catch (err) {
      pushToast({
        title: 'Evaluation failed',
        description: err instanceof Error ? err.message : 'Please retry submitting your answer.',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const currentTurn = activeSession?.turns[activeSession.turns.length - 1];
  const previousEvaluatedTurns = activeSession
    ? activeSession.turns.filter((t) => Boolean(t.evaluation))
    : [];

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        kicker={`Mock Interview · ${project.targetRole}`}
        title="Focused Practice & Evidence Evaluation"
        editorialTitle
        description="One question at a time. Submit structured answers and receive candid, evidence-grounded critique linked to your resume and role requirements."
        actions={
          <Button loading={starting} onClick={() => void handleStartSession()}>
            <Play className="w-4 h-4" />
            <span>{activeSession ? 'Start new session' : 'Begin mock interview'}</span>
          </Button>
        }
      />

      {!activeSession ? (
        <div className="max-w-xl mx-auto my-8 rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
          <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple px-8 py-12 text-center space-y-5">
            <div className="flex justify-center">
              <FluidOrb size={56} color="#F75001" />
            </div>
            <div className="space-y-2">
              <h2 className="font-runde text-[20px] font-bold tracking-[-0.02em] text-[#171717] dark:text-white">
                Begin a 4-question structured mock interview
              </h2>
              <p className="text-[14px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                NextRole conducts a focused four-question session calibrated to your target role, evaluating clarity, evidence alignment, and follow-up readiness.
              </p>
            </div>
            {starting && (
              <div className="flex justify-center">
                <InlineAIStatus
                  status="thinking"
                  label="Calibrating interviewer..."
                  subContext={project.targetRole}
                />
              </div>
            )}
            <div className="flex justify-center pt-1">
              <Button size="lg" loading={starting} onClick={() => void handleStartSession()}>
                <Play className="w-4 h-4" />
                <span>Start interview session</span>
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 space-y-6">
            {activeSession.status === 'active' && currentTurn && !currentTurn.evaluation && (
              <div className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
                <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 md:p-7 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-black/[0.06] dark:border-white/[0.07]">
                    <div className="flex items-center gap-3.5">
                      <FluidOrb size={56} color="#F75001" />
                      <div>
                        <p className="font-mono-data text-[11px] uppercase tracking-[0.06em] text-[#F75001]">
                          AI Interviewer · Q{currentTurn.questionNumber} of 4
                        </p>
                        <p className="font-runde text-[15px] font-bold text-[#171717] dark:text-white mt-0.5">
                          Focus: {currentTurn.focusSkill}
                        </p>
                      </div>
                    </div>
                    <StatusText tone="info" label="Active prompt" showIcon={false} subtleSurface />
                  </div>

                  <h2 className="font-runde text-[24px] md:text-[28px] font-bold tracking-[-0.025em] leading-snug text-[#171717] dark:text-white">
                    {currentTurn.question}
                  </h2>

                  <div className="space-y-2">
                    <label
                      htmlFor="mock-answer"
                      className="text-[12.5px] font-medium text-[#6E6E73] dark:text-white/60 block"
                    >
                      Your structured response (cite real metrics, architecture, or decisions)
                    </label>
                    <textarea
                      id="mock-answer"
                      rows={7}
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(e.target.value)}
                      disabled={submitting}
                      placeholder="Draft your response here using clear context, actions you owned, and measurable outcomes..."
                      className="w-full p-4 bg-[#F5F5F7] dark:bg-[#121212] border border-black/[0.08] dark:border-white/[0.1] rounded-2xl text-[14px] leading-relaxed text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#F75001]/35 focus:border-[#F75001] transition-colors disabled:opacity-60"
                    />
                  </div>

                  {submitting && (
                    <InlineAIStatus
                      status="analyzing"
                      label="Evaluating your answer..."
                      subContext={`Checking alignment against ${currentTurn.focusSkill}`}
                      className="w-full"
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="font-mono-data text-[12px] text-[#86868B] dark:text-[#737373]">
                      {answerDraft.trim().length < 15
                        ? 'Enter at least 15 characters to submit for evaluation.'
                        : `${answerDraft.trim().split(/\s+/).length} words`}
                    </span>
                    <Button
                      loading={submitting}
                      disabled={answerDraft.trim().length < 15}
                      onClick={() => void handleSubmitAnswer()}
                    >
                      <Send className="w-4 h-4" />
                      <span>Submit for evaluation</span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {activeSession.status === 'completed' && activeSession.summary && (
              <div className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
                <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 space-y-5">
                  <div className="flex items-center gap-3.5">
                    <FluidOrb size={56} color="#F75001" />
                    <div>
                      <div className="flex items-center gap-1.5 text-[#1E7E4B] dark:text-emerald-400 text-[12px] font-mono-data uppercase tracking-wider">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Session Complete</span>
                      </div>
                      <h2 className="font-runde text-[20px] font-bold tracking-tight text-[#171717] dark:text-white mt-0.5">
                        Session Evaluation Summary
                      </h2>
                    </div>
                  </div>
                  <p className="text-[14px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                    {activeSession.summary.overallAssessment}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.07] text-[13px]">
                    <div className="p-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple">
                      <p className="font-semibold text-[#1E7E4B] dark:text-emerald-400 mb-2">
                        Top strengths
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-[#171717] dark:text-[#E5E5E5]">
                        {activeSession.summary.topStrengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple">
                      <p className="font-semibold text-[#A16207] dark:text-amber-400 mb-2">
                        Priority improvements
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-[#171717] dark:text-[#E5E5E5]">
                        {activeSession.summary.priorityImprovements.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <p className="text-[12.5px] text-[#6E6E73] dark:text-white/60 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
                    {activeSession.summary.readinessNote}
                  </p>
                </div>
              </div>
            )}

            {previousEvaluatedTurns.length > 0 && (
              <div className="space-y-4">
                <h3 className="font-runde text-[16px] font-bold tracking-tight text-[#171717] dark:text-white">
                  Evaluated responses{' '}
                  <span className="font-mono-data text-[13px] text-[#F75001]">
                    [{previousEvaluatedTurns.length}]
                  </span>
                </h3>
                {[...previousEvaluatedTurns].reverse().map((turn) => (
                  <div
                    key={turn.id}
                    className="rounded-[26px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-1.5"
                  >
                    <div className="rounded-[20px] bg-white dark:bg-[#171717] border-apple p-5 space-y-4 text-[13px]">
                      <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                        <div>
                          <span className="font-mono-data text-[11px] text-[#F75001]">
                            Q{turn.questionNumber} · {turn.focusSkill}
                          </span>
                          <p className="font-runde text-[15px] font-bold text-[#171717] dark:text-white mt-0.5">
                            {turn.question}
                          </p>
                        </div>
                        {turn.evaluation && (
                          <div className="text-right shrink-0">
                            <span className="font-mono-data text-[16px] font-bold text-[#171717] dark:text-white block">
                              {turn.evaluation.clarityScore}/100
                            </span>
                            <StatusText
                              tone={
                                turn.evaluation.evidenceAlignment === 'strong'
                                  ? 'success'
                                  : turn.evaluation.evidenceAlignment === 'moderate'
                                    ? 'warning'
                                    : 'error'
                              }
                              label={`${turn.evaluation.evidenceAlignment} alignment`}
                              showIcon={false}
                            />
                          </div>
                        )}
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple">
                        <span className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] block mb-1">
                          Your response
                        </span>
                        <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                          {turn.candidateAnswer}
                        </p>
                      </div>

                      {turn.evaluation && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <p className="text-[12px] font-semibold text-[#1E7E4B] dark:text-emerald-400 mb-1.5">
                              What landed well
                            </p>
                            <ul className="list-disc pl-4 space-y-1 text-[#171717] dark:text-[#E5E5E5]">
                              {turn.evaluation.strengths.map((s, i) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="text-[12px] font-semibold text-[#A16207] dark:text-amber-400 mb-1.5">
                              Evidence-based improvements
                            </p>
                            <ul className="list-disc pl-4 space-y-1 text-[#171717] dark:text-[#E5E5E5]">
                              {turn.evaluation.improvements.map((s, i) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}

                      {turn.evaluation?.referencedEvidence && (
                        <p className="text-[12px] text-[#6E6E73] dark:text-white/60 pt-3 border-t border-black/[0.06] dark:border-white/[0.07]">
                          <span className="font-medium text-[#171717] dark:text-white">
                            Resume evidence anchor:
                          </span>{' '}
                          {turn.evaluation.referencedEvidence}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
              <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-runde text-[14.5px] font-bold text-[#171717] dark:text-white">
                    Session progress
                  </h3>
                  <span className="font-mono-data text-[12px] font-semibold text-[#F75001]">
                    {previousEvaluatedTurns.length}/4
                  </span>
                </div>
                <p className="text-[12.5px] text-[#6E6E73] dark:text-white/60">
                  {previousEvaluatedTurns.length} of 4 questions answered
                </p>
                <div className="h-2 bg-[#EBEBEF] dark:bg-[#262626] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#F75001] rounded-full transition-all duration-300"
                    style={{ width: `${(previousEvaluatedTurns.length / 4) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            {sessions.length > 1 && (
              <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
                <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-5 space-y-3">
                  <h3 className="font-runde text-[14.5px] font-bold text-[#171717] dark:text-white">
                    Past sessions
                  </h3>
                  <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.07] text-[12.5px]">
                    {sessions.map((s, idx) => (
                      <li key={s.id} className="py-2.5 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => setActiveSessionId(s.id)}
                          className={`w-full text-left flex items-center justify-between cursor-pointer transition-colors ${s.id === activeSession.id
                              ? 'font-semibold text-[#F75001]'
                              : 'text-[#6E6E73] dark:text-white/60 hover:text-[#171717] dark:hover:text-white'
                            }`}
                        >
                          <span>Session #{sessions.length - idx}</span>
                          <span className="capitalize font-mono-data text-[11.5px]">
                            {s.status}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}