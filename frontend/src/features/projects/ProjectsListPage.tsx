import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, FolderKanban, Plus, Search, Trash2 } from 'lucide-react';
import { useDeleteProjectMutation, useProjectsQuery } from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  Button,
  DialogModal,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
  formatRelativeDate,
  type SemanticTone,
} from '../../components/ui/Primitives';
import { FolderCard, GooeyNav, type FolderCardSheet } from '../../components/rareui';
import type { CareerProject, ProjectStatus } from '../../types/domain';

function statusInfo(status: ProjectStatus): { tone: SemanticTone; label: string } {
  switch (status) {
    case 'completed':
      return { tone: 'success', label: 'Completed' };
    case 'running':
      return { tone: 'info', label: 'Running' };
    case 'partial':
      return { tone: 'warning', label: 'Partial' };
    case 'failed':
      return { tone: 'error', label: 'Failed' };
    default:
      return { tone: 'neutral', label: 'Draft' };
  }
}

function buildSheets(p: CareerProject): FolderCardSheet[] {
  return [
    {
      title: 'Role Alignment',
      subtitle: p.analysis ? `${p.analysis.overallScore}/100 score` : 'In pipeline',
      badge: '01',
    },
    {
      title: 'Evidence Coverage',
      subtitle: p.analysis
        ? `${p.analysis.evidenceCoveragePct}% backed`
        : `${p.evidenceMatches.length} mapped`,
      badge: '02',
    },
    {
      title: 'Source Resume',
      subtitle: p.resumeFileName,
      badge: '03',
    },
  ];
}

export function ProjectsListPage() {
  const navigate = useNavigate();
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const { data: projects = [], isLoading, isError, error, refetch } = useProjectsQuery();
  const deleteMutation = useDeleteProjectMutation();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [confirmDelete, setConfirmDelete] = useState<CareerProject | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.targetRole.toLowerCase().includes(q) ||
        p.targetCompany.toLowerCase().includes(q) ||
        p.resumeFileName.toLowerCase().includes(q)
      );
    });
  }, [projects, search, statusFilter]);

  if (isLoading) return <PageSkeleton rows={5} />;
  if (isError) return <ErrorState message={error.message} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Workspace"
        title="Career Projects"
        editorialTitle
        description="Each project pairs a source resume with a specific job description to generate evidence-grounded intelligence."
        actions={
          <Button onClick={() => navigate('/projects/new')}>
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>New analysis</span>
          </Button>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No career projects yet"
          description="Create a career project to analyze how your documented experience maps to a target role."
          action={
            <Button onClick={() => navigate('/projects/new')}>
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Start new analysis</span>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#86868B] dark:text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by role, company, or file..."
                className="w-full h-10 pl-10 pr-4 bg-[#F5F5F7] dark:bg-[#171717] border-apple rounded-full text-[13px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none"
              />
            </div>

            <div className="overflow-x-auto pb-1 lg:pb-0">
              <GooeyNav
                size="sm"
                value={statusFilter}
                onChange={setStatusFilter}
                items={[
                  { value: 'all', label: 'All', count: projects.length },
                  {
                    value: 'completed',
                    label: 'Completed',
                    count: projects.filter((p) => p.status === 'completed').length,
                  },
                  {
                    value: 'running',
                    label: 'Running',
                    count: projects.filter((p) => p.status === 'running').length,
                  },
                  {
                    value: 'partial',
                    label: 'Partial',
                    count: projects.filter((p) => p.status === 'partial').length,
                  },
                  {
                    value: 'failed',
                    label: 'Failed',
                    count: projects.filter((p) => p.status === 'failed').length,
                  },
                ]}
              />
            </div>
          </div>
          {filtered.length > 0 && (
            <section aria-label="Featured project folders" className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {filtered.slice(0, 3).map((p) => (
                <FolderCard
                  key={p.id}
                  title={p.title}
                  subtitle={`${p.targetCompany} · ${formatRelativeDate(p.updatedAt)}`}
                  count={p.analysis?.overallScore ?? p.evidenceMatches.length}
                  sheets={buildSheets(p)}
                  onClick={() => navigate(`/projects/${p.id}`)}
                />
              ))}
            </section>
          )}
          <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-2">
            <div className="bg-white dark:bg-[#171717] border-apple rounded-[22px] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-black/6 dark:border-white/7 text-[11.5px] uppercase tracking-[0.06em] font-medium text-[#86868B] dark:text-[#737373]">
                    <th className="py-3.5 px-5">Project / Target Role</th>
                    <th className="py-3.5 px-4">Source Resume</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Alignment</th>
                    <th className="py-3.5 px-4 text-right">Evidence</th>
                    <th className="py-3.5 px-4">Updated</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/6 dark:divide-white/7 text-[13px]">
                  {filtered.map((p) => {
                    const st = statusInfo(p.status);
                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-[#F5F5F7]/70 dark:hover:bg-[#262626]/60 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <Link
                            to={`/projects/${p.id}`}
                            className="font-semibold text-[#171717] dark:text-white hover:text-[#F75001] transition-colors block"
                          >
                            {p.title}
                          </Link>
                          <span className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                            {p.targetCompany}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[#6E6E73] dark:text-[#A1A1A1] max-w-[180px] truncate">
                          {p.resumeFileName}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText tone={st.tone} label={st.label} subtleSurface />
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-data text-[#171717] dark:text-white">
                          {p.analysis ? (
                            <span>
                              <span className="text-[#F75001] font-semibold">
                                {p.analysis.overallScore}
                              </span>
                              /100
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-data text-[#6E6E73] dark:text-[#A1A1A1]">
                          {p.analysis ? `${p.analysis.evidenceCoveragePct}%` : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-[#6E6E73] dark:text-[#A1A1A1] whitespace-nowrap">
                          {formatRelativeDate(p.updatedAt)}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              to={`/projects/${p.id}`}
                              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#171717] dark:text-white hover:text-[#F75001] transition-colors px-2.5 py-1 rounded-full bg-[#F5F5F7] dark:bg-[#262626]"
                            >
                              <span>Open</span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-[#F75001]" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(p)}
                              aria-label={`Delete ${p.title}`}
                              className="p-1.5 rounded-full text-[#86868B] dark:text-[#737373] hover:text-[#D92D20] dark:hover:text-[#FF5B52] hover:bg-[#FEECEB] dark:hover:bg-[#FF3B30]/15 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-[13px] text-[#6E6E73] dark:text-[#A1A1A1]"
                      >
                        No projects match your current search and filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <DialogModal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete career project"
        description="This permanently removes the project, source excerpts, tailored claims, and mock interview history from your workspace."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={async () => {
                if (!confirmDelete) return;
                await deleteMutation.mutateAsync(confirmDelete.id);
                pushToast({
                  title: 'Project deleted',
                  description: `"${confirmDelete.title}" has been removed.`,
                  tone: 'neutral',
                });
                setConfirmDelete(null);
              }}
            >
              Delete project
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-[#171717] dark:text-white">
          Confirm deletion of <span className="font-semibold">{confirmDelete?.title}</span>.
        </p>
      </DialogModal>
    </div>
  );
}
