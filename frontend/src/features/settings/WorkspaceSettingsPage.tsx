import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Palette, Shield } from 'lucide-react';
import { api } from '../../api/client';
import {
  useContractQuery,
  useDeleteWorkspaceMutation,
  useUpdateWorkspaceSettingsMutation,
  useWorkspaceQuery,
} from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  Button,
  ErrorState,
  PageHeader,
  PageSkeleton,
  formatBytes,
  formatRelativeDate,
} from '../../components/ui/Primitives';
import { DeleteButton, ThemeToggle } from '../../components/rareui';

const INPUT_CLS =
  'w-full h-10 px-3.5 bg-[#F5F5F7] dark:bg-[#121212] border border-black/[0.08] dark:border-white/[0.1] rounded-xl font-mono-data text-[13px] text-[#171717] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F75001]/35 focus:border-[#F75001] transition-colors';

export function WorkspaceSettingsPage() {
  const navigate = useNavigate();
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const workspaceQuery = useWorkspaceQuery();
  const contractQuery = useContractQuery();
  const updateSettings = useUpdateWorkspaceSettingsMutation();
  const deleteWorkspace = useDeleteWorkspaceMutation();

  const [retentionDays, setRetentionDays] = useState(90);
  const [inactivityDeleteDays, setInactivityDeleteDays] = useState(30);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (workspaceQuery.data) {
      setRetentionDays(workspaceQuery.data.retentionDays);
      setInactivityDeleteDays(workspaceQuery.data.inactivityDeleteDays);
    }
  }, [workspaceQuery.data]);

  if (workspaceQuery.isLoading) return <PageSkeleton rows={4} />;
  if (workspaceQuery.isError || !workspaceQuery.data) {
    return (
      <ErrorState
        message={workspaceQuery.error?.message || 'Unable to load workspace settings.'}
        onRetry={() => void workspaceQuery.refetch()}
      />
    );
  }

  const ws = workspaceQuery.data;

  const handleSaveRetention = async () => {
    try {
      await updateSettings.mutateAsync({ retentionDays, inactivityDeleteDays });
      pushToast({ title: 'Retention policy updated', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Unable to update settings',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await api.exportWorkspace();
      pushToast({
        title: 'Workspace exported',
        description: 'All projects, executions, and tracked applications saved to JSON.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    try {
      await deleteWorkspace.mutateAsync();
      pushToast({
        title: 'Workspace permanently deleted',
        description: 'Local workspace records and session credentials have been erased.',
        tone: 'neutral',
      });
      navigate('/');
    } catch (err) {
      pushToast({
        title: 'Deletion failed',
        description: err instanceof Error ? err.message : 'Try again.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        kicker="System"
        title="Workspace Settings & Privacy"
        description="Manage appearance, workspace retention, export your structured career archive, or permanently erase this workspace."
      />
      <section className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
        <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 space-y-4">
          <h2 className="font-runde text-[16.5px] font-bold tracking-tight text-[#171717] dark:text-white">
            Workspace overview
          </h2>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-[13px] pt-3 border-t border-black/[0.06] dark:border-white/[0.07]">
            <div>
              <dt className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                Created
              </dt>
              <dd className="font-medium text-[#171717] dark:text-white mt-1">
                {formatRelativeDate(ws.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                Storage used
              </dt>
              <dd className="font-mono-data font-semibold text-[#171717] dark:text-white mt-1">
                {formatBytes(ws.storageBytes)}
              </dd>
            </div>
            <div>
              <dt className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                Career projects
              </dt>
              <dd className="font-mono-data font-semibold text-[#F75001] mt-1">
                {ws.projectCount}
              </dd>
            </div>
            <div>
              <dt className="font-mono-data text-[10.5px] uppercase tracking-wider text-[#86868B] dark:text-[#737373]">
                App version
              </dt>
              <dd className="font-mono-data font-semibold text-[#171717] dark:text-white mt-1">
                v{contractQuery.data?.version || '2.0.0'}
              </dd>
            </div>
          </dl>
        </div>
      </section>
      <section className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
        <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#F75001]" strokeWidth={1.85} />
              <h2 className="font-runde text-[16.5px] font-bold tracking-tight text-[#171717] dark:text-white">
                Appearance
              </h2>
            </div>
            <p className="text-[13px] text-[#6E6E73] dark:text-white/60">
              Switch between RareUI Dark (<span className="font-mono-data">#000000</span>) and Light (<span className="font-mono-data">#FFFFFF</span>) surfaces across your entire workspace.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-data text-[11.5px] text-[#86868B] dark:text-[#737373]">
              Toggle theme
            </span>
            <ThemeToggle />
          </div>
        </div>
      </section>

      <section className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
        <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 space-y-5">
          <div>
            <h2 className="font-runde text-[16.5px] font-bold tracking-tight text-[#171717] dark:text-white">
              Data retention &amp; inactivity deletion
            </h2>
            <p className="text-[13px] text-[#6E6E73] dark:text-white/60 mt-0.5">
              Configure how long workspace artifacts and execution traces are retained.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
            <div className="space-y-1.5">
              <label
                htmlFor="retention-days"
                className="font-medium text-[#171717] dark:text-white block"
              >
                Maximum retention window (days)
              </label>
              <input
                id="retention-days"
                type="number"
                min={7}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className={INPUT_CLS}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inactivity-days"
                className="font-medium text-[#171717] dark:text-white block"
              >
                Auto-delete after inactivity (days)
              </label>
              <input
                id="inactivity-days"
                type="number"
                min={7}
                max={180}
                value={inactivityDeleteDays}
                onChange={(e) => setInactivityDeleteDays(Number(e.target.value))}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              variant="secondary"
              loading={updateSettings.isPending}
              onClick={() => void handleSaveRetention()}
            >
              Save retention policy
            </Button>
          </div>
        </div>
      </section>

      <section className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
        <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#F75001]" strokeWidth={1.85} />
            <h2 className="font-runde text-[16.5px] font-bold tracking-tight text-[#171717] dark:text-white">
              Privacy &amp; AI inference disclosure
            </h2>
          </div>
          <p className="text-[13px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
            Your workspace uses a server-issued credential stored in an HttpOnly cookie (never displayed in the UI or written to browser localStorage). Local-first storage keeps workspace records isolated, but does not make submitted documents anonymous.
          </p>
          <p className="text-[13px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
            During analysis and mock interviews, redacted resume excerpts and job descriptions are sent server-side to{' '}
            <span className="font-medium text-[#171717] dark:text-white">
              {contractQuery.data?.aiProvider || 'Google Gemini Interactions API'}
            </span>{' '}
            (
            <span className="font-mono-data text-[12px] text-[#F75001]">
              {contractQuery.data?.aiModel || 'gemini-helium'}
            </span>
            ) with stateless mode enabled so prompts are not retained server-side.
          </p>
        </div>
      </section>
      <section className="rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
        <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-runde text-[15.5px] font-bold text-[#171717] dark:text-white">
                Export workspace data
              </h2>
              <p className="text-[13px] text-[#6E6E73] dark:text-white/60 mt-0.5">
                Download all career projects, evidence mappings, claims, traces, and tracked applications as JSON.
              </p>
            </div>
            <Button variant="secondary" loading={exporting} onClick={() => void handleExport()}>
              <Download className="w-4 h-4" />
              <span>Export JSON</span>
            </Button>
          </div>

          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-runde text-[15.5px] font-bold text-[#FF3B30]">
                Delete workspace
              </h2>
              <p className="text-[13px] text-[#6E6E73] dark:text-white/60">
                Press and hold to permanently erase {ws.projectCount} project(s),{' '}
                {ws.applicationCount} tracked application(s), all source documents, traces, and invalidate your workspace credential.
              </p>
            </div>
            <DeleteButton
              label="Hold to erase workspace"
              holdingLabel="Keep holding..."
              confirmedLabel="Workspace erased"
              holdDurationMs={1400}
              disabled={deleteWorkspace.isPending}
              onConfirm={() => void handleDeleteWorkspace()}
              className="shrink-0"
            />
          </div>
        </div>
      </section>
    </div>
  );
}