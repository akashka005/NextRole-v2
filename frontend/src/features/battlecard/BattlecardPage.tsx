import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { api } from '../../api/client';
import {
  useProjectQuery,
  useToggleBattlecardCheckMutation,
} from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
} from '../../components/ui/Primitives';
import { TaskList } from '../../components/rareui';

export function BattlecardPage() {
  const { id } = useParams();
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);
  const toggleCheck = useToggleBattlecardCheckMutation(id || '');

  if (isLoading) return <PageSkeleton rows={6} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load interview battlecard.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!project.battlecard) {
    return (
      <EmptyState
        icon={FileSpreadsheet}
        title="Interview battlecard not generated yet"
        description="Complete Stage 6 (Battlecard generation) to access your compact, print-ready interview-day dossier."
        action={
          <Link to={`/projects/${project.id}`}>
            <Button>View execution timeline</Button>
          </Link>
        }
      />
    );
  }

  const bc = project.battlecard;

  const handleExportMd = async () => {
    try {
      await api.exportBattlecard(project.id);
      pushToast({ title: 'Battlecard Markdown downloaded', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export.',
        tone: 'error',
      });
    }
  };

  const completedChecklist = bc.finalChecklist.filter((i) => i.checked).length;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="no-print">
        <PageHeader
          kicker="Interview Battlecard"
          title={`${bc.targetRole} — ${bc.targetCompany}`}
          editorialTitle
          description="Compact interview-day executive sheet designed for rapid review and clean PDF printing."
          actions={
            <div className="flex items-center gap-2.5">
              <Button variant="secondary" onClick={() => void handleExportMd()}>
                <Download className="w-4 h-4" />
                <span>Export Markdown</span>
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </Button>
            </div>
          }
        />
      </div>
      <article className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 print-surface">
        <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 md:p-10 space-y-8">
          <header className="pb-5 border-b border-black/[0.1] dark:border-white/[0.12] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="font-mono-data text-[11px] font-medium uppercase tracking-[0.06em] text-[#F75001]">
                Interview-Day Battlecard
              </p>
              <h2 className="font-runde text-[30px] md:text-[36px] font-bold tracking-[-0.03em] leading-tight text-[#171717] dark:text-white mt-1">
                {bc.targetRole}
              </h2>
              <p className="text-[14.5px] text-[#6E6E73] dark:text-white/60 mt-0.5">
                {bc.targetCompany}
              </p>
            </div>
            {project.analysis && (
              <div className="text-left sm:text-right rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple px-4 py-2.5">
                <span className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] block">
                  Evidence Alignment
                </span>
                <span className="font-mono-data text-[22px] font-bold text-[#F75001]">
                  {project.analysis.overallScore}/100
                </span>
              </div>
            )}
          </header>
          <section className="space-y-2.5">
            <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
              Candidate Introduction (60-second framing)
            </h3>
            <p className="text-[14px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[20px] p-5">
              {bc.candidateIntroduction}
            </p>
          </section>
          <section className="space-y-3">
            <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
              Strongest Evidence-Backed Projects [{bc.strongestProjects.length}]
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bc.strongestProjects.map((proj, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-[20px] bg-[#F5F5F7] dark:bg-[#121212] border-apple space-y-2"
                >
                  <p className="font-runde text-[15px] font-bold text-[#171717] dark:text-white">
                    {proj.title}
                  </p>
                  <p className="text-[13px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                    {proj.impact}
                  </p>
                  <p className="text-[12.5px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                    {proj.relevance}
                  </p>
                  {proj.excerptIds.length > 0 && (
                    <p className="font-mono-data text-[11px] text-[#1E7E4B] dark:text-emerald-400 pt-1">
                      Sources: {proj.excerptIds.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-black/[0.06] dark:border-white/[0.07]">
            <section className="space-y-3 p-5 rounded-[22px] bg-[#F5F5F7] dark:bg-[#121212] border-apple">
              <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
                Important Technical Concepts
              </h3>
              <ul className="space-y-3 text-[13px]">
                {bc.keyTechnicalConcepts.map((c, idx) => (
                  <li key={idx} className="space-y-0.5">
                    <p className="font-semibold text-[#171717] dark:text-white">{c.concept}</p>
                    <p className="text-[#6E6E73] dark:text-white/60 leading-relaxed">{c.angle}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-3 p-5 rounded-[22px] bg-[#F5F5F7] dark:bg-[#121212] border-apple">
              <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
                Likely Interview Questions
              </h3>
              <ul className="space-y-3 text-[13px]">
                {bc.likelyQuestions.map((q, idx) => (
                  <li key={idx} className="space-y-0.5">
                    <p className="font-semibold text-[#171717] dark:text-white">{q.question}</p>
                    <p className="text-[#6E6E73] dark:text-white/60 leading-relaxed">
                      <span className="text-[#F75001] font-medium">Anchor:</span> {q.anchorPoint}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <section className="space-y-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.07]">
            <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
              Behavioral Examples (STAR)
            </h3>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[22px] overflow-hidden">
              {bc.behavioralExamples.map((b, idx) => (
                <div key={idx} className="p-5 space-y-2.5 text-[13px]">
                  <p className="font-runde text-[14.5px] font-bold text-[#171717] dark:text-white">
                    {b.theme}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[12.5px]">
                    <div>
                      <span className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#F75001] block mb-0.5">
                        Situation
                      </span>
                      <span className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                        {b.situation}
                      </span>
                    </div>
                    <div>
                      <span className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#F75001] block mb-0.5">
                        Action
                      </span>
                      <span className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                        {b.action}
                      </span>
                    </div>
                    <div>
                      <span className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#F75001] block mb-0.5">
                        Result
                      </span>
                      <span className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                        {b.result}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-black/[0.06] dark:border-white/[0.07]">
            <section className="space-y-3">
              <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
                Potential Weaknesses &amp; Honest Mitigations
              </h3>
              <ul className="space-y-2.5 text-[13px]">
                {bc.potentialWeaknesses.map((w, idx) => (
                  <li
                    key={idx}
                    className="p-4 rounded-2xl bg-[#FEF6E7]/80 dark:bg-amber-500/10 border border-amber-500/20"
                  >
                    <p className="font-semibold text-[#171717] dark:text-white">{w.gap}</p>
                    <p className="text-[12.5px] text-[#6E6E73] dark:text-white/65 mt-1 leading-relaxed">
                      {w.mitigation}
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-3">
              <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
                Questions to Ask the Interviewer
              </h3>
              <div className="p-5 rounded-[22px] bg-[#F5F5F7] dark:bg-[#121212] border-apple">
                <ul className="list-disc pl-5 space-y-2 text-[13px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                  {bc.questionsToAsk.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
          <section className="space-y-3.5 pt-4 border-t border-black/[0.06] dark:border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono-data text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
                Final Preparation Checklist
              </h3>
              <span className="font-mono-data text-[11.5px] text-[#F75001]">
                [{completedChecklist}/{bc.finalChecklist.length}]
              </span>
            </div>
            <TaskList
              items={bc.finalChecklist.map((item) => ({
                id: item.id,
                label: item.label,
                completed: item.checked,
              }))}
              onToggle={(itemId, completed) =>
                toggleCheck.mutate({ itemId, checked: completed })
              }
            />
          </section>
        </div>
      </article>
    </div>
  );
}