import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Download,
  Edit3,
  FileText,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import {
  useProjectQuery,
  useUpdateClaimMutation,
  useUpdateSectionSummaryMutation,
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
import { GooeyNav } from '../../components/rareui';
import type { ClaimVerificationState, TailoredClaim } from '../../types/domain';

function claimStatusDisplay(state: ClaimVerificationState): {
  tone: SemanticTone;
  label: string;
} {
  switch (state) {
    case 'verified':
      return { tone: 'success', label: 'Verified' };
    case 'accepted':
      return { tone: 'success', label: 'Accepted' };
    case 'partially_supported':
      return { tone: 'warning', label: 'Partially supported' };
    case 'user_edited':
      return { tone: 'info', label: 'User edited' };
    case 'unsupported':
      return { tone: 'error', label: 'Unsupported' };
    case 'rejected':
      return { tone: 'neutral', label: 'Rejected' };
  }
}

export function ResumeStudioPage() {
  const { id } = useParams();
  const pushToast = useWorkspaceStore((s) => s.pushToast);

  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);
  const updateClaim = useUpdateClaimMutation(id || '');
  const updateSummary = useUpdateSectionSummaryMutation(id || '');

  const [viewMode, setViewMode] = useState<'tailored' | 'diff' | 'original'>('tailored');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
  const [editingClaim, setEditingClaim] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [editingSummarySecId, setEditingSummarySecId] = useState<string | null>(null);
  const [summaryDraft, setSummaryDraft] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [includeProvenance, setIncludeProvenance] = useState(false);
  const [exporting, setExporting] = useState(false);

  const studio = project?.resumeStudio;
  const sections = useMemo(
    () => [...(studio?.sections ?? [])].sort((a, b) => a.order - b.order),
    [studio?.sections]
  );
  const allClaims = useMemo(() => sections.flatMap((s) => s.claims), [sections]);
  const excerptMap = useMemo(
    () => new Map((project?.resumeExcerpts ?? []).map((e) => [e.id, e])),
    [project?.resumeExcerpts]
  );

  const selectedClaim: TailoredClaim | null =
    allClaims.find((c) => c.id === selectedClaimId) || allClaims[0] || null;

  if (isLoading) return <PageSkeleton rows={6} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load Resume Studio.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!studio) {
    return (
      <EmptyState
        icon={FileText}
        title="Tailored resume not generated yet"
        description="Complete Stage 4 (Resume tailoring) to review evidence-backed claims, compare diffs, and export DOCX/PDF documents."
        action={
          <Link to={`/projects/${project.id}`}>
            <Button>View execution timeline</Button>
          </Link>
        }
      />
    );
  }

  const unsupportedCount = allClaims.filter((c) => c.verificationState === 'unsupported').length;

  const handleClaimAction = async (
    claim: TailoredClaim,
    action: 'accept' | 'reject' | 'edit' | 'reset',
    editedText?: string
  ) => {
    try {
      await updateClaim.mutateAsync({ claimId: claim.id, action, editedText });
      setEditingClaim(false);
      pushToast({
        title:
          action === 'accept'
            ? 'Claim accepted'
            : action === 'reject'
              ? 'Claim rejected from export'
              : action === 'edit'
                ? 'Manual edit saved (marked User edited)'
                : 'Claim reset to AI draft',
        tone: action === 'reject' ? 'neutral' : 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to save claim.',
        tone: 'error',
      });
    }
  };

  const handleExport = async (format: 'docx' | 'pdf') => {
    setExporting(true);
    try {
      await api.exportResume(project.id, format, includeProvenance);
      pushToast({
        title: `Exported ${format.toUpperCase()} resume`,
        description: includeProvenance
          ? 'Included provenance annotations as requested.'
          : 'Clean formatting exported without internal provenance metadata.',
        tone: 'success',
      });
      setExportOpen(false);
    } catch (err) {
      pushToast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to generate export.',
        tone: 'error',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          kicker="Resume Studio"
          title="Evidence-Grounded Document Editor"
          description="Inspect every tailored bullet against original resume excerpts, accept or revise wording, and export recruiter-ready DOCX or PDF documents."
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <GooeyNav
                size="sm"
                value={viewMode}
                onChange={setViewMode}
                items={[
                  { value: 'tailored', label: 'Tailored' },
                  { value: 'diff', label: 'Before / After' },
                  { value: 'original', label: 'Original' },
                ]}
              />
              <Button onClick={() => setExportOpen(true)}>
                <Download className="w-4 h-4" />
                <span>Export resume</span>
              </Button>
            </div>
          }
        />
      </div>

      {unsupportedCount > 0 && (
        <div className="no-print flex items-start gap-3 p-4 rounded-2xl bg-[#FEECEB] dark:bg-[#FF3B30]/12 border border-[#FF3B30]/25 text-[13px] text-[#D92D20] dark:text-[#FF5B52]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            <span className="font-semibold">
              {unsupportedCount} unsupported claim{unsupportedCount > 1 ? 's' : ''} detected.
            </span>{' '}
            Review flagged claims in the right provenance panel and edit or reject them before exporting.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <aside className="xl:col-span-3 space-y-5 no-print">
          <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
            <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-4 space-y-3">
              <h2 className="font-runde text-[13.5px] font-bold tracking-tight text-[#171717] dark:text-white">
                Document structure
              </h2>
              <ul className="space-y-1">
                {sections.map((sec) => {
                  const active = (activeSectionId || sections[0]?.id) === sec.id;
                  const activeCount = sec.claims.filter(
                    (c) => c.verificationState !== 'rejected'
                  ).length;
                  return (
                    <li key={sec.id}>
                      <a
                        href={`#section-${sec.id}`}
                        onClick={() => setActiveSectionId(sec.id)}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-[13px] transition-colors ${active
                            ? 'bg-[#F75001]/12 text-[#F75001] font-medium'
                            : 'text-[#6E6E73] dark:text-white/60 hover:bg-[#F5F5F7] dark:hover:bg-[#262626] hover:text-[#171717] dark:hover:text-white'
                          }`}
                      >
                        <span className="truncate">{sec.title}</span>
                        <span
                          className={`font-mono-data text-[11px] ${active ? 'text-[#F75001]' : 'text-[#86868B] dark:text-[#737373]'
                            }`}
                        >
                          [{activeCount}]
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <div className="rounded-[24px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
            <div className="rounded-[18px] bg-white dark:bg-[#171717] border-apple p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-runde text-[13.5px] font-bold tracking-tight text-[#171717] dark:text-white">
                  ATS parse feedback
                </h2>
                <span className="font-mono-data text-[12px] font-semibold text-[#F75001] bg-[#F75001]/10 px-2 py-0.5 rounded-full">
                  {studio.atsScore}/100
                </span>
              </div>
              <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.07] text-[12px]">
                {studio.atsFeedback.map((fb) => (
                  <li key={fb.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="capitalize font-medium text-[#171717] dark:text-white">
                        {fb.category}
                      </span>
                      <StatusText
                        tone={
                          fb.severity === 'pass'
                            ? 'success'
                            : fb.severity === 'warning'
                              ? 'warning'
                              : 'error'
                        }
                        label={fb.severity}
                        showIcon={false}
                      />
                    </div>
                    <p className="text-[#6E6E73] dark:text-white/60 leading-relaxed">
                      {fb.message}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
        <section className="xl:col-span-5 rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 print-surface">
          <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-6 md:p-8 space-y-7">
            {viewMode === 'original' ? (
              <div className="space-y-4">
                <div className="pb-4 border-b border-black/[0.06] dark:border-white/[0.07]">
                  <p className="font-mono-data text-[11px] uppercase tracking-[0.06em] text-[#F75001]">
                    Original Uploaded Document
                  </p>
                  <h2 className="font-runde text-[20px] font-bold tracking-tight text-[#171717] dark:text-white mt-1">
                    {project.resumeFileName}
                  </h2>
                </div>
                <pre className="whitespace-pre-wrap text-[13px] leading-relaxed text-[#171717] dark:text-[#E5E5E5] font-mono-data">
                  {project.resumeRawText}
                </pre>
              </div>
            ) : (
              <>
                <div className="pb-5 border-b border-black/[0.1] dark:border-white/[0.12]">
                  <h2 className="font-runde text-[28px] md:text-[32px] font-bold tracking-[-0.025em] leading-tight text-[#171717] dark:text-white">
                    {studio.candidateLabel}
                  </h2>
                  <p className="text-[14px] text-[#6E6E73] dark:text-white/60 mt-1">
                    {studio.targetHeadline}
                  </p>
                </div>

                {sections.map((sec) => (
                  <div key={sec.id} id={`section-${sec.id}`} className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                      <h3 className="font-mono-data text-[12px] font-semibold tracking-[0.06em] uppercase text-[#171717] dark:text-white">
                        {sec.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSummarySecId(sec.id);
                          setSummaryDraft(sec.tailoredSummary);
                        }}
                        className="no-print text-[11.5px] font-medium text-[#6E6E73] dark:text-white/55 hover:text-[#F75001] cursor-pointer transition-colors"
                      >
                        Edit intro
                      </button>
                    </div>

                    {editingSummarySecId === sec.id ? (
                      <div className="space-y-2.5 no-print">
                        <textarea
                          rows={3}
                          value={summaryDraft}
                          onChange={(e) => setSummaryDraft(e.target.value)}
                          className="w-full p-3 bg-[#F5F5F7] dark:bg-[#121212] border border-black/[0.08] dark:border-white/[0.1] rounded-xl text-[13px] text-[#171717] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F75001]/35 focus:border-[#F75001]"
                        />
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            loading={updateSummary.isPending}
                            onClick={async () => {
                              await updateSummary.mutateAsync({
                                sectionId: sec.id,
                                tailoredSummary: summaryDraft,
                              });
                              setEditingSummarySecId(null);
                              pushToast({ title: 'Section summary updated', tone: 'success' });
                            }}
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingSummarySecId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      sec.tailoredSummary && (
                        <p className="text-[13px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                          {sec.tailoredSummary}
                        </p>
                      )
                    )}

                    <ul className="space-y-2.5">
                      {sec.claims.map((claim) => {
                        const isSelected = selectedClaim?.id === claim.id;
                        const isRejected = claim.verificationState === 'rejected';
                        const disp = claimStatusDisplay(claim.verificationState);
                        const finalWording =
                          claim.verificationState === 'user_edited' && claim.userEditedText
                            ? claim.userEditedText
                            : claim.tailoredText;

                        return (
                          <li key={claim.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClaimId(claim.id);
                                setEditingClaim(false);
                              }}
                              className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${isSelected
                                  ? 'bg-[#F5F5F7] dark:bg-[#222222] border-[#F75001]/65 ring-1 ring-[#F75001]/25'
                                  : 'bg-transparent border-transparent hover:border-black/[0.08] dark:hover:border-white/[0.08] hover:bg-[#F5F5F7]/70 dark:hover:bg-[#1F1F1F]'
                                } ${isRejected ? 'opacity-50 line-through' : ''}`}
                            >
                              {viewMode === 'diff' && (
                                <div className="mb-2.5 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.07] text-[12px] text-[#6E6E73] dark:text-white/55">
                                  <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] block mb-0.5">
                                    BEFORE (ORIGINAL)
                                  </span>
                                  <span>{claim.originalText}</span>
                                </div>
                              )}
                              <p className="text-[13.5px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                                • {finalWording}
                              </p>
                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 no-print">
                                <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                                  {claim.sourceExcerptIds.length > 0
                                    ? `Sources: ${claim.sourceExcerptIds.join(', ')}`
                                    : 'No direct source link'}
                                </span>
                                <StatusText
                                  tone={disp.tone}
                                  label={disp.label}
                                  showIcon={false}
                                  subtleSurface
                                />
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>

        {/* Right: Claim Provenance & Review Panel */}
        <aside className="xl:col-span-4 rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 sticky top-20 no-print">
          <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple p-5 space-y-5">
            {selectedClaim ? (
              <>
                <div className="pb-4 border-b border-black/[0.06] dark:border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data text-[11px] text-[#F75001]">
                      Claim {selectedClaim.id}
                    </span>
                    <StatusText
                      tone={claimStatusDisplay(selectedClaim.verificationState).tone}
                      label={claimStatusDisplay(selectedClaim.verificationState).label}
                      subtleSurface
                    />
                  </div>
                  <h2 className="font-runde text-[16px] font-bold tracking-tight text-[#171717] dark:text-white">
                    Claim provenance &amp; review
                  </h2>
                  <p className="text-[12.5px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                    {selectedClaim.verificationNote}
                  </p>
                </div>

                {editingClaim ? (
                  <div className="space-y-3">
                    <label className="text-[12px] font-medium text-[#171717] dark:text-white block">
                      Manual wording revision
                    </label>
                    <textarea
                      rows={5}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full p-3 bg-[#F5F5F7] dark:bg-[#121212] border border-black/[0.08] dark:border-white/[0.1] rounded-xl text-[13px] text-[#171717] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F75001]/35 focus:border-[#F75001]"
                    />
                    <p className="text-[11.5px] text-[#6E6E73] dark:text-white/60">
                      Note: Manually edited content is labeled{' '}
                      <span className="font-medium text-[#171717] dark:text-white">User edited</span>{' '}
                      and is never marked as independently verified.
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        loading={updateClaim.isPending}
                        onClick={() => void handleClaimAction(selectedClaim, 'edit', editDraft)}
                      >
                        Save manual edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingClaim(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      loading={updateClaim.isPending}
                      onClick={() => void handleClaimAction(selectedClaim, 'accept')}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditDraft(
                          selectedClaim.userEditedText || selectedClaim.tailoredText
                        );
                        setEditingClaim(true);
                      }}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={updateClaim.isPending}
                      onClick={() => void handleClaimAction(selectedClaim, 'reject')}
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </Button>
                    {(selectedClaim.verificationState === 'user_edited' ||
                      selectedClaim.verificationState === 'rejected') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={updateClaim.isPending}
                          onClick={() => void handleClaimAction(selectedClaim, 'reset')}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset</span>
                        </Button>
                      )}
                  </div>
                )}

                <div className="space-y-3.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.07] text-[12.5px]">
                  <div>
                    <p className="font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] mb-1">
                      Transformation explanation
                    </p>
                    <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                      {selectedClaim.transformationReason}
                    </p>
                  </div>

                  <div>
                    <p className="font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] mb-1">
                      Original bullet wording
                    </p>
                    <p className="p-3 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple text-[#6E6E73] dark:text-white/65 leading-relaxed">
                      {selectedClaim.originalText}
                    </p>
                  </div>

                  <div>
                    <p className="font-mono-data text-[11px] uppercase tracking-wider text-[#86868B] dark:text-[#737373] mb-1.5">
                      Anchored source excerpts [{selectedClaim.sourceExcerptIds.length}]
                    </p>
                    {selectedClaim.sourceExcerptIds.length === 0 ? (
                      <p className="p-3 rounded-2xl bg-[#FEECEB] dark:bg-[#FF3B30]/12 border border-[#FF3B30]/20 text-[#D92D20] dark:text-[#FF5B52]">
                        No original source excerpt linked. Verify manually or reject this claim.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedClaim.sourceExcerptIds.map((eid) => {
                          const ex = excerptMap.get(eid);
                          if (!ex) return null;
                          return (
                            <div
                              key={eid}
                              className="p-3 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple space-y-1"
                            >
                              <p className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                                {ex.id} · {ex.section} · {ex.location}
                              </p>
                              <p className="text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                                {ex.text}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-[#6E6E73] dark:text-white/60">
                Select any claim to inspect provenance.
              </p>
            )}
          </div>
        </aside>
      </div>
      <DialogModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Tailored Resume"
        description="Rejected claims are automatically excluded. Internal provenance annotations remain omitted unless you explicitly enable them."
        footer={
          <>
            <Button variant="secondary" onClick={() => setExportOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setExportOpen(false);
                window.setTimeout(() => window.print(), 120);
              }}
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </Button>
            <Button
              variant="secondary"
              loading={exporting}
              onClick={() => void handleExport('pdf')}
            >
              Download PDF
            </Button>
            <Button loading={exporting} onClick={() => void handleExport('docx')}>
              <Download className="w-4 h-4" />
              <span>Download DOCX</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple text-[13px] space-y-1">
            <p className="font-medium text-[#171717] dark:text-white">{studio.candidateLabel}</p>
            <p className="text-[#6E6E73] dark:text-white/60">
              {allClaims.filter((c) => c.verificationState !== 'rejected').length} active claims
              across {sections.length} sections
            </p>
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={includeProvenance}
              onChange={(e) => setIncludeProvenance(e.target.checked)}
              className="mt-0.5 accent-[#F75001]"
            />
            <span className="text-[13px] text-[#6E6E73] dark:text-white/60">
              <span className="font-medium text-[#171717] dark:text-white block">
                Include internal provenance metadata
              </span>
              Appends source excerpt IDs and verification states to each bullet (useful for internal review, off by default for external applications).
            </span>
          </label>
        </div>
      </DialogModal>
    </div>
  );
}