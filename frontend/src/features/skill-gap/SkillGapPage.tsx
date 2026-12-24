import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, BookOpen, Search, ShieldCheck } from 'lucide-react';
import { useProjectQuery } from '../../hooks/useQueries';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
  type SemanticTone,
} from '../../components/ui/Primitives';
import { AnimatedCounter, GooeyNav } from '../../components/rareui';
import type { SkillGapItem } from '../../types/domain';

function skillStatusInfo(status: SkillGapItem['status']): {
  tone: SemanticTone;
  label: string;
} {
  switch (status) {
    case 'demonstrated':
      return { tone: 'success', label: 'Demonstrated' };
    case 'partially_demonstrated':
      return { tone: 'warning', label: 'Partially demonstrated' };
    case 'missing':
      return { tone: 'error', label: 'Missing evidence' };
  }
}

export function SkillGapPage() {
  const { id } = useParams();
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);

  const [statusFilter, setStatusFilter] = useState<'all' | SkillGapItem['status']>('all');
  const [importanceFilter, setImportanceFilter] = useState<'all' | SkillGapItem['importance']>('all');
  const [search, setSearch] = useState('');
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);

  const skills = project?.skillGaps ?? [];
  const excerptMap = useMemo(
    () => new Map((project?.resumeExcerpts ?? []).map((e) => [e.id, e])),
    [project?.resumeExcerpts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const importanceRank = { critical: 0, important: 1, nice_to_have: 2 };
    return [...skills]
      .filter((s) => {
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (importanceFilter !== 'all' && s.importance !== importanceFilter) return false;
        if (!q) return true;
        return (
          s.skill.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.whyRequired.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => importanceRank[a.importance] - importanceRank[b.importance]);
  }, [skills, statusFilter, importanceFilter, search]);

  const activeSkill =
    filtered.find((s) => s.id === selectedSkillId) || filtered[0] || skills[0] || null;

  if (isLoading) return <PageSkeleton rows={6} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load skill gap analysis.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (skills.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Skill gap analysis not ready yet"
        description="Complete Stage 3 in the agent execution timeline to view prioritized skill coverage and learning recommendations."
        action={
          <Link to={`/projects/${project.id}`}>
            <Button>View execution timeline</Button>
          </Link>
        }
      />
    );
  }

  const demonstratedCount = skills.filter((s) => s.status === 'demonstrated').length;
  const partialCount = skills.filter((s) => s.status === 'partially_demonstrated').length;
  const missingCount = skills.filter((s) => s.status === 'missing').length;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Skill Gap Intelligence"
        title="Capability Coverage & Priorities"
        editorialTitle
        description="Skills are ranked by role criticality so you focus effort on high-leverage gaps rather than treating every missing keyword equally."
        actions={
          <Link to={`/projects/${project.id}/roadmap`}>
            <Button variant="secondary">
              <span>Open Learning Roadmap</span>
              <ArrowUpRight className="w-4 h-4 text-[#F75001]" />
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5">
          <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">Demonstrated</p>
          <p className="text-[30px] font-bold text-emerald-600 dark:text-emerald-400 mt-1 leading-none">
            <AnimatedCounter value={demonstratedCount} />
          </p>
        </div>
        <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5">
          <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
            Partially demonstrated
          </p>
          <p className="text-[30px] font-bold text-[#F75001] mt-1 leading-none">
            <AnimatedCounter value={partialCount} />
          </p>
        </div>
        <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5">
          <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
            Missing evidence
          </p>
          <p className="text-[30px] font-bold text-[#D92D20] dark:text-[#FF5B52] mt-1 leading-none">
            <AnimatedCounter value={missingCount} />
          </p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#86868B] dark:text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter skills..."
            className="w-full h-10 pl-10 pr-4 bg-[#F5F5F7] dark:bg-[#171717] border-apple rounded-full text-[13px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <GooeyNav
            size="sm"
            value={statusFilter}
            onChange={setStatusFilter}
            items={[
              { value: 'all', label: 'All', count: skills.length },
              { value: 'missing', label: 'Missing', count: missingCount },
              { value: 'partially_demonstrated', label: 'Partial', count: partialCount },
              { value: 'demonstrated', label: 'Demonstrated', count: demonstratedCount },
            ]}
          />

          <select
            aria-label="Filter by importance"
            value={importanceFilter}
            onChange={(e) =>
              setImportanceFilter(e.target.value as 'all' | SkillGapItem['importance'])
            }
            className="h-10 px-3.5 bg-[#F5F5F7] dark:bg-[#171717] border-apple rounded-full text-[12px] text-[#171717] dark:text-white focus:outline-none"
          >
            <option value="all">All priorities</option>
            <option value="critical">Critical only</option>
            <option value="important">Important only</option>
            <option value="nice_to_have">Nice to have</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-2">
          <div className="bg-white dark:bg-[#171717] border-apple rounded-[22px] overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-black/6 dark:border-white/7 text-[11.5px] uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
                  <th className="py-3.5 px-4">Skill</th>
                  <th className="py-3.5 px-3">Importance</th>
                  <th className="py-3.5 px-3">Status</th>
                  <th className="py-3.5 px-4 text-right">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6 dark:divide-white/7">
                {filtered.map((item) => {
                  const st = skillStatusInfo(item.status);
                  const selected = activeSkill?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedSkillId(item.id)}
                      className={`cursor-pointer transition-colors ${selected
                          ? 'bg-[#F75001]/10'
                          : 'hover:bg-[#F5F5F7]/70 dark:hover:bg-[#262626]/60'
                        }`}
                    >
                      <td className="py-3.5 px-4">
                        <p
                          className={`font-semibold ${selected
                              ? 'text-[#F75001]'
                              : 'text-[#171717] dark:text-white'
                            }`}
                        >
                          {item.skill}
                        </p>
                        <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                          {item.category}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 capitalize text-[12px] text-[#171717] dark:text-[#E5E5E5] font-medium">
                        {item.importance.replace('_', ' ')}
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusText tone={st.tone} label={st.label} subtleSurface />
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-data text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                        {item.supportingExcerptIds.length} ref
                        {item.supportingExcerptIds.length === 1 ? '' : 's'}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-10 text-center text-[#6E6E73] dark:text-[#A1A1A1]"
                    >
                      No skills match your active filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="lg:col-span-5 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-6 space-y-5 sticky top-24">
          {activeSkill ? (
            <>
              <div className="pb-4 border-b border-black/6 dark:border-white/7 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[11.5px] text-[#F75001]">
                    {activeSkill.category} ·{' '}
                    <span className="capitalize">
                      {activeSkill.importance.replace('_', ' ')}
                    </span>
                  </span>
                  <StatusText
                    tone={skillStatusInfo(activeSkill.status).tone}
                    label={skillStatusInfo(activeSkill.status).label}
                    subtleSurface
                  />
                </div>
                <h2 className="font-runde text-[20px] font-bold tracking-tight text-[#171717] dark:text-white">
                  {activeSkill.skill}
                </h2>
              </div>

              <div className="space-y-4 text-[13px]">
                <div className="p-4 rounded-[18px] bg-white dark:bg-[#171717] border-apple">
                  <h3 className="text-[11.5px] font-mono-data uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373] mb-1.5">
                    01 · Why the job requires it
                  </h3>
                  <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                    {activeSkill.whyRequired}
                  </p>
                </div>

                <div className="p-4 rounded-[18px] bg-white dark:bg-[#171717] border-apple">
                  <h3 className="text-[11.5px] font-mono-data uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373] mb-1.5">
                    02 · Existing resume evidence
                  </h3>
                  <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                    {activeSkill.existingEvidence}
                  </p>
                  {activeSkill.supportingExcerptIds.length > 0 && (
                    <div className="mt-2.5 space-y-2">
                      {activeSkill.supportingExcerptIds.map((eid) => {
                        const ex = excerptMap.get(eid);
                        if (!ex) return null;
                        return (
                          <div
                            key={eid}
                            className="p-3 rounded-[14px] bg-[#F5F5F7] dark:bg-[#121212] border-apple text-[12px]"
                          >
                            <span className="font-mono-data text-[11px] text-[#F75001] block">
                              {ex.id} · {ex.section}
                            </span>
                            <span className="text-[#171717] dark:text-[#E5E5E5]">{ex.text}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-[18px] bg-white dark:bg-[#171717] border-apple">
                  <h3 className="text-[11.5px] font-mono-data uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373] mb-1.5">
                    03 · What evidence is missing
                  </h3>
                  <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                    {activeSkill.missingEvidence}
                  </p>
                </div>

                <div className="p-4 rounded-[18px] bg-white dark:bg-[#171717] border-apple">
                  <h3 className="text-[11.5px] font-mono-data uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373] mb-1.5">
                    04 · Recommended improvement focus
                  </h3>
                  <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                    {activeSkill.improvementPlan}
                  </p>
                </div>

                {activeSkill.learningResources.length > 0 && (
                  <div className="pt-2 space-y-2.5">
                    <h3 className="text-[11.5px] font-mono-data uppercase tracking-[0.06em] text-[#F75001] inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>05 · Suggested study &amp; practice focus</span>
                    </h3>
                    <ul className="space-y-2">
                      {activeSkill.learningResources.map((res, idx) => (
                        <li
                          key={idx}
                          className="p-3.5 rounded-[16px] bg-white dark:bg-[#171717] border-apple"
                        >
                          <p className="font-medium text-[#171717] dark:text-white">
                            {res.title}{' '}
                            <span className="text-[11px] font-mono-data text-[#F75001] font-normal">
                              · {res.type}
                            </span>
                          </p>
                          <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1] mt-0.5">
                            {res.focus}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1]">
              Select a skill row to inspect details.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}