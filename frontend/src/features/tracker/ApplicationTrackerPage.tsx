import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import {
  useCreateApplicationMutation,
  useDeleteApplicationMutation,
  useProjectsQuery,
  useTrackerQuery,
  useUpdateApplicationMutation,
} from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  Button,
  DialogModal,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
  type SemanticTone,
} from '../../components/ui/Primitives';
import type { ApplicationRecord, ApplicationStatus } from '../../types/domain';

const STATUSES: Array<{ value: ApplicationStatus; label: string; tone: SemanticTone }> = [
  { value: 'saved', label: 'Saved', tone: 'neutral' },
  { value: 'applied', label: 'Applied', tone: 'info' },
  { value: 'assessment', label: 'Assessment', tone: 'warning' },
  { value: 'interview', label: 'Interview', tone: 'info' },
  { value: 'offer', label: 'Offer', tone: 'success' },
  { value: 'rejected', label: 'Rejected', tone: 'error' },
  { value: 'withdrawn', label: 'Withdrawn', tone: 'neutral' },
];

const EMPTY_FORM: Omit<ApplicationRecord, 'id' | 'updatedAt'> = {
  company: '',
  role: '',
  status: 'saved',
  location: '',
  url: '',
  appliedDate: new Date().toISOString().slice(0, 10),
  notes: '',
  projectId: '',
};

const INPUT_CLS =
  'w-full h-10 px-3.5 bg-[#F5F5F7] dark:bg-[#121212] border border-black/[0.08] dark:border-white/[0.1] rounded-xl text-[13px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#F75001]/35 focus:border-[#F75001] transition-colors';

export function ApplicationTrackerPage() {
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const trackerQuery = useTrackerQuery();
  const projectsQuery = useProjectsQuery();
  const createApp = useCreateApplicationMutation();
  const updateApp = useUpdateApplicationMutation();
  const deleteApp = useDeleteApplicationMutation();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'date' | 'company'>('updated');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const applications = trackerQuery.data ?? [];
  const projects = projectsQuery.data ?? [];
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...applications]
      .filter((a) => {
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (!q) return true;
        return (
          a.company.toLowerCase().includes(q) ||
          a.role.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q) ||
          a.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'company') return a.company.localeCompare(b.company);
        if (sortBy === 'date') return b.appliedDate.localeCompare(a.appliedDate);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [applications, search, statusFilter, sortBy]);

  if (trackerQuery.isLoading) return <PageSkeleton rows={5} />;
  if (trackerQuery.isError) {
    return (
      <ErrorState
        message={trackerQuery.error.message}
        onRetry={() => void trackerQuery.refetch()}
      />
    );
  }

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      appliedDate: new Date().toISOString().slice(0, 10),
    });
    setModalOpen(true);
  };

  const openEdit = (record: ApplicationRecord) => {
    setEditingId(record.id);
    setForm({
      company: record.company,
      role: record.role,
      status: record.status,
      location: record.location,
      url: record.url,
      appliedDate: record.appliedDate,
      notes: record.notes,
      projectId: record.projectId || '',
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.company.trim() || !form.role.trim()) return;
    try {
      const payload = {
        ...form,
        projectId: form.projectId || undefined,
      };
      if (editingId) {
        await updateApp.mutateAsync({ appId: editingId, payload });
        pushToast({ title: 'Application updated', tone: 'success' });
      } else {
        await createApp.mutateAsync(payload);
        pushToast({ title: 'Application added to tracker', tone: 'success' });
      }
      setModalOpen(false);
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save record.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Career Development"
        title="Application Tracker"
        description="Track real saved and active applications alongside their linked NextRole career projects."
        actions={
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4" />
            <span>Log application</span>
          </Button>
        }
      />

      {applications.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No tracked applications yet"
          description="Keep a grounded record of every role you save or apply to, linked directly to its tailored resume and battlecard."
          action={
            <Button onClick={openCreate}>
              <Plus className="w-4 h-4" />
              <span>Add first application</span>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${statusFilter === 'all'
                    ? 'bg-[#F75001] text-white'
                    : 'bg-[#F5F5F7] dark:bg-[#171717] border-apple text-[#6E6E73] dark:text-white/65 hover:text-[#171717] dark:hover:text-white'
                  }`}
              >
                All{' '}
                <span className="font-mono-data opacity-80">[{applications.length}]</span>
              </button>
              {STATUSES.map((s) => {
                const count = applications.filter((a) => a.status === s.value).length;
                if (count === 0 && statusFilter !== s.value) return null;
                const active = statusFilter === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => setStatusFilter(s.value)}
                    className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${active
                        ? 'bg-[#F75001] text-white'
                        : 'bg-[#F5F5F7] dark:bg-[#171717] border-apple text-[#6E6E73] dark:text-white/65 hover:text-[#171717] dark:hover:text-white'
                      }`}
                  >
                    {s.label} <span className="font-mono-data opacity-80">[{count}]</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#86868B] dark:text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search company, role, location, or notes..."
                  className="w-full h-10 pl-10 pr-3.5 bg-white dark:bg-[#171717] border-apple rounded-2xl text-[13px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#F75001]/35"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | ApplicationStatus)}
                  className={`h-10 px-3.5 rounded-2xl text-[12.5px] font-medium border-apple bg-white dark:bg-[#171717] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#F75001]/35 ${statusFilter !== 'all'
                      ? 'text-[#F75001]'
                      : 'text-[#171717] dark:text-white'
                    }`}
                >
                  <option value="all">All statuses ({applications.length})</option>
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sort applications"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'updated' | 'date' | 'company')}
                  className="h-10 px-3.5 rounded-2xl text-[12.5px] font-medium border-apple bg-white dark:bg-[#171717] text-[#171717] dark:text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#F75001]/35"
                >
                  <option value="updated">Sort: Recently updated</option>
                  <option value="date">Sort: Date</option>
                  <option value="company">Sort: Company A–Z</option>
                </select>
              </div>
            </div>
          </div>
          <div className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
            <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px] min-w-[780px]">
                <thead>
                  <tr className="border-b border-black/[0.06] dark:border-white/[0.07] font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] bg-[#F5F5F7]/70 dark:bg-[#121212]/70">
                    <th className="py-3.5 px-5">Role &amp; Company</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Linked Project</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Notes</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                  {filtered.map((app) => {
                    const linked = app.projectId ? projectMap.get(app.projectId) : null;
                    const statusMeta =
                      STATUSES.find((s) => s.value === app.status) || STATUSES[0];
                    return (
                      <tr
                        key={app.id}
                        className="hover:bg-[#F5F5F7]/60 dark:hover:bg-[#1F1F1F] transition-colors align-top"
                      >
                        <td className="py-4 px-5">
                          <p className="font-runde font-bold text-[14px] text-[#171717] dark:text-white">
                            {app.role}
                          </p>
                          <div className="flex items-center gap-2 text-[12px] text-[#6E6E73] dark:text-white/60 mt-0.5">
                            <span>{app.company}</span>
                            {app.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{app.location}</span>
                              </>
                            )}
                            {app.url && (
                              <a
                                href={app.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open job posting for ${app.company}`}
                                className="inline-flex items-center text-[#F75001] hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          <select
                            aria-label={`Update status for ${app.role}`}
                            value={app.status}
                            onChange={(e) =>
                              updateApp.mutate({
                                appId: app.id,
                                payload: { status: e.target.value as ApplicationStatus },
                              })
                            }
                            className="h-8 px-2.5 bg-[#F5F5F7] dark:bg-[#121212] border border-black/[0.08] dark:border-white/[0.1] rounded-xl text-[12px] font-medium text-[#171717] dark:text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#F75001]/35"
                          >
                            {STATUSES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                          <div className="mt-1.5">
                            <StatusText
                              tone={statusMeta.tone}
                              label={statusMeta.label}
                              showIcon={false}
                              subtleSurface
                            />
                          </div>
                        </td>

                        <td className="py-4 px-4 text-[12.5px]">
                          {linked ? (
                            <Link
                              to={`/projects/${linked.id}`}
                              className="text-[#F75001] hover:underline font-medium"
                            >
                              {linked.title}
                            </Link>
                          ) : (
                            <span className="text-[#86868B] dark:text-[#737373]">Unlinked</span>
                          )}
                        </td>

                        <td className="py-4 px-4 font-mono-data text-[12px] text-[#6E6E73] dark:text-white/60 whitespace-nowrap">
                          {app.appliedDate || '—'}
                        </td>

                        <td className="py-4 px-4 text-[12px] text-[#6E6E73] dark:text-white/60 max-w-xs">
                          <p className="line-clamp-2">{app.notes || '—'}</p>
                        </td>

                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(app)}
                            className="text-[12px] font-medium text-[#171717] dark:text-white hover:text-[#F75001] mr-3 cursor-pointer transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${app.role} at ${app.company}`}
                            onClick={() => deleteApp.mutate(app.id)}
                            className="p-1.5 rounded-lg text-[#86868B] dark:text-[#737373] hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <DialogModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Application' : 'Log Career Application'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={createApp.isPending || updateApp.isPending}
              disabled={!form.company.trim() || !form.role.trim()}
              onClick={() => void handleSave()}
            >
              {editingId ? 'Save changes' : 'Add application'}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-[13px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
                Company *
              </label>
              <input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Veridian Infrastructure"
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
                Role title *
              </label>
              <input
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder="Staff Platform Engineer"
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as ApplicationStatus })
                }
                className={INPUT_CLS}
              >
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
                Date
              </label>
              <input
                type="date"
                value={form.appliedDate}
                onChange={(e) => setForm({ ...form, appliedDate: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
                Location / Remote
              </label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Remote (US)"
                className={INPUT_CLS}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
                Linked Career Project
              </label>
              <select
                value={form.projectId || ''}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
              Posting URL (https://)
            </label>
            <input
              type="url"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://company.com/careers/role"
              className={INPUT_CLS}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-[#6E6E73] dark:text-white/65">
              Notes
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Recruiter contact, interview stages, compensation range..."
              className="w-full p-3.5 bg-[#F5F5F7] dark:bg-[#121212] border border-black/[0.08] dark:border-white/[0.1] rounded-xl text-[13px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#F75001]/35 focus:border-[#F75001] transition-colors"
            />
          </div>
        </div>
      </DialogModal>
    </div>
  );
}