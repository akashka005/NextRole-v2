import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Info, Target } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useProjectQuery } from '../../hooks/useQueries';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
} from '../../components/ui/Primitives';
import { PrecisionGauge } from '../../components/ui/RareMotion';
import { AnimatedCounter } from '../../components/rareui';

export function AnalysisOverviewPage() {
  const { id } = useParams();
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);

  if (isLoading) return <PageSkeleton rows={5} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load analysis overview.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!project.analysis) {
    return (
      <EmptyState
        icon={Target}
        title="Analysis results are not available yet"
        description="Complete Stage 3 (Skill gap analysis) in the project execution timeline to unlock the explainable fit breakdown."
        action={
          <Link to={`/projects/${project.id}`}>
            <Button>View execution timeline</Button>
          </Link>
        }
      />
    );
  }

  const { analysis, resumeExcerpts, qualityReport } = project;
  const excerptMap = new Map(resumeExcerpts.map((e) => [e.id, e]));

  return (
    <div className="space-y-8">
      <PageHeader
        kicker={`${analysis.targetCompany} · ${analysis.seniorityLevel}`}
        title={analysis.targetRole}
        editorialTitle
        description={analysis.resumeSummary}
        actions={
          <div className="flex items-center gap-2.5">
            <Link to={`/projects/${project.id}/evidence`}>
              <Button variant="secondary">Inspect Evidence Graph</Button>
            </Link>
            <Link to={`/projects/${project.id}/resume`}>
              <Button>
                <span>Open Resume Studio</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        }
      />
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rare-bezel-featured">
          <div className="rare-bezel-inner h-full p-6 flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono-data uppercase tracking-[0.08em] text-[#F75001]">
                  Explainable Alignment
                </p>
                <p className="font-runde text-[16px] font-bold tracking-tight text-[#171717] dark:text-white mt-1">
                  Evidence Match Score
                </p>
                <p className="text-[12.5px] text-[#6E6E73] dark:text-[#A1A1A1] mt-0.5">
                  Deterministic weighted score
                </p>
              </div>
              <PrecisionGauge
                value={analysis.overallScore}
                size={108}
                strokeWidth={7}
                sublabel="/ 100"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-black/6 dark:border-white/7">
              <div className="p-3.5 rounded-[18px] bg-[#F5F5F7] dark:bg-[#121212] border-apple">
                <p className="text-[11.5px] text-[#6E6E73] dark:text-[#A1A1A1]">
                  Evidence coverage
                </p>
                <p className="text-[22px] font-bold text-[#171717] dark:text-white mt-1">
                  <AnimatedCounter value={analysis.evidenceCoveragePct} suffix="%" />
                </p>
              </div>
              <div className="p-3.5 rounded-[18px] bg-[#F5F5F7] dark:bg-[#121212] border-apple">
                <p className="text-[11.5px] text-[#6E6E73] dark:text-[#A1A1A1]">
                  Claim groundedness
                </p>
                <p className="text-[22px] font-bold text-[#171717] dark:text-white mt-1">
                  {qualityReport ? (
                    <AnimatedCounter value={qualityReport.groundedScore} suffix="%" />
                  ) : (
                    <span className="font-mono-data text-[16px] text-[#86868B] dark:text-[#737373]">
                      Pending
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-[16px] bg-[#F5F5F7] dark:bg-[#121212] border-apple flex items-start gap-2.5 text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
              <Info className="w-4 h-4 text-[#F75001] shrink-0 mt-0.5" strokeWidth={1.8} />
              <p className="leading-relaxed">
                {analysis.scoreDisclaimer ||
                  'This score quantifies documented evidence alignment against extracted job requirements. It does not predict hiring outcomes.'}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-6 space-y-5">
          <div>
            <h2 className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white">
              Match score breakdown by dimension
            </h2>
            <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1]">
              Weighted contribution of verified resume evidence across each requirement group.
            </p>
          </div>

          <div className="h-[230px] w-full rounded-[20px] bg-white dark:bg-[#171717] border-apple p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analysis.dimensions}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid stroke="rgba(134, 134, 139, 0.22)" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#86868B', fontSize: 12 }}
                  axisLine={{ stroke: 'rgba(134, 134, 139, 0.25)' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={150}
                  tick={{ fill: 'var(--text-primary)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(247, 80, 1, 0.08)' }}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: '14px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                  }}
                  itemStyle={{ color: '#F75001', fontWeight: 600 }}
                  labelStyle={{ color: 'var(--text-primary)', marginBottom: '2px' }}
                />
                <Bar dataKey="score" fill="#F75001" radius={[0, 8, 8, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="divide-y divide-black/6 dark:divide-white/7 border-t border-black/6 dark:border-white/7">
            {analysis.dimensions.map((dim) => (
              <div
                key={dim.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px]"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#171717] dark:text-white">
                    {dim.label}{' '}
                    <span className="font-mono-data text-[12px] text-[#86868B] dark:text-[#737373] font-normal">
                      ({dim.matchedCount}/{dim.totalCount} matched · weight {dim.weight}%)
                    </span>
                  </p>
                  <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                    {dim.explanation}
                  </p>
                </div>
                <span className="font-mono-data text-[14px] font-semibold text-[#F75001] shrink-0">
                  {dim.score}/100
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-6 space-y-4">
          <div className="pb-3 border-b border-black/6 dark:border-white/7">
            <h2 className="font-runde text-[17px] font-bold tracking-tight text-[#171717] dark:text-white">
              Documented strengths
            </h2>
            <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
              High-signal alignments backed directly by your source resume.
            </p>
          </div>
          <ul className="space-y-3">
            {analysis.strengths.map((s, idx) => (
              <li
                key={idx}
                className="p-4 rounded-[20px] bg-white dark:bg-[#171717] border-apple space-y-1.5"
              >
                <p className="text-[14px] font-semibold text-[#171717] dark:text-white">
                  {s.title}
                </p>
                <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1] leading-relaxed">
                  {s.detail}
                </p>
                {s.excerptIds.length > 0 && (
                  <p className="font-mono-data text-[11px] text-emerald-600 dark:text-emerald-400">
                    Backed by:{' '}
                    {s.excerptIds
                      .map((eid) => {
                        const ex = excerptMap.get(eid);
                        return ex ? `${eid} (${ex.section})` : eid;
                      })
                      .join(' · ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-6 space-y-4">
          <div className="pb-3 border-b border-black/6 dark:border-white/7">
            <h2 className="font-runde text-[17px] font-bold tracking-tight text-[#171717] dark:text-white">
              Priority gaps
            </h2>
            <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
              Requirements where source evidence is missing or incomplete.
            </p>
          </div>
          <ul className="space-y-3">
            {analysis.priorityGaps.map((g, idx) => (
              <li
                key={idx}
                className="p-4 rounded-[20px] bg-white dark:bg-[#171717] border-apple space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14px] font-semibold text-[#171717] dark:text-white">
                    {g.title}
                  </p>
                  <StatusText
                    tone={
                      g.priority === 'high'
                        ? 'error'
                        : g.priority === 'medium'
                          ? 'warning'
                          : 'neutral'
                    }
                    label={`${g.priority} priority`}
                    showIcon={false}
                    subtleSurface
                  />
                </div>
                <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1] leading-relaxed">
                  {g.detail}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-6 space-y-4">
        <h2 className="font-runde text-[17px] font-bold tracking-tight text-[#171717] dark:text-white">
          Recommended next steps
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {analysis.nextSteps.map((step, idx) => {
            const safeRoute = [
              'evidence',
              'skills',
              'resume',
              'interview',
              'battlecard',
              'roadmap',
              'mock-interview',
            ].includes(step.route)
              ? step.route
              : 'evidence';
            return (
              <Link
                key={idx}
                to={`/projects/${project.id}/${safeRoute}`}
                className="group p-5 rounded-[22px] bg-white dark:bg-[#171717] border-apple hover:bg-[#EBEBEF]/70 dark:hover:bg-[#262626] transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[14px] font-semibold text-[#171717] dark:text-white group-hover:text-[#F75001] transition-colors">
                      {step.title}
                    </p>
                    <ArrowUpRight className="w-4 h-4 text-[#F75001] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                  <p className="text-[12.5px] text-[#6E6E73] dark:text-[#A1A1A1] leading-relaxed">
                    {step.reason}
                  </p>
                </div>
                <span className="text-[12px] font-medium text-[#171717] dark:text-white inline-flex items-center gap-1">
                  <span>Open workspace</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#F75001]" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}