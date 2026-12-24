import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  useContractQuery,
  useCreateWorkspaceMutation,
  useWorkspaceQuery,
} from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { Button } from '../../components/ui/Primitives';
import { RARE_EASE } from '../../components/ui/RareMotion';
import {
  FluidOrb,
  FolderCard,
  GooeyNav,
  InlineAIStatus,
  StepPlayer,
  ThemeToggle,
  type InlineAIState,
} from '../../components/rareui';
import { uiSound } from '../../lib/sound';

const SPECIMEN_CLAIMS = {
  verified: {
    label: 'Verified',
    toneClass:
      'text-[#1E7E4B] bg-[#EAF6EF] dark:text-emerald-400 dark:bg-emerald-500/15',
    Icon: CheckCircle2,
    claim:
      'Re-architected settlement webhook pipeline in Go and Kafka, reducing p99 latency from 420ms to 85ms at 99.98% availability.',
    sourceId: 'src-04 · Meridian Ledger Inc.',
    sourceText:
      '“Re-architected the settlement webhook pipeline in Go and Kafka, cutting p99 processing latency from 420ms to 85ms while sustaining 14,000 events/sec at 99.98% availability.”',
    verdict:
      'Every metric (420ms → 85ms, 99.98%) and technology (Go, Kafka) matches original source text.',
  },
  partial: {
    label: 'Partially supported',
    toneClass:
      'text-[#A16207] bg-[#FEF6E7] dark:text-amber-400 dark:bg-amber-500/15',
    Icon: AlertTriangle,
    claim:
      'Led company-wide OpenTelemetry adoption and multi-region failover automation across all platform services.',
    sourceId: 'src-06 · Meridian Ledger Inc.',
    sourceText:
      '“Led a 4-engineer platform working group establishing OpenTelemetry tracing, SLO error budgets, and zero-downtime schema migration playbooks.”',
    verdict:
      'OpenTelemetry working group is verified, but “company-wide” and “multi-region failover” exceed source scope—flagged for edit.',
  },
  unsupported: {
    label: 'Unsupported',
    toneClass:
      'text-[#D92D20] bg-[#FEECEB] dark:text-[#FF5B52] dark:bg-[#FF3B30]/15',
    Icon: AlertCircle,
    claim:
      'Managed multi-cluster Kubernetes federation and Terraform IaC modules across three AWS regions.',
    sourceId: 'No anchored resume excerpt',
    sourceText:
      'No mention of Kubernetes federation or Terraform infrastructure ownership appears in the uploaded resume.',
    verdict:
      'Flagged automatically by Stage 7 Quality Verification and blocked from silent acceptance.',
  },
} as const;

const PIPELINE_STAGES: ReadonlyArray<{
  id: string;
  name: string;
  aiState: InlineAIState;
  detail: string;
}> = [
    {
      id: '01',
      name: 'Ingestion & Redaction',
      aiState: 'analyzing',
      detail:
        'Strips contact PII and indexes every resume bullet into immutable source excerpts.',
    },
    {
      id: '02',
      name: 'JD Decomposition',
      aiState: 'analyzing',
      detail:
        'Extracts weighted must-have and preferred requirements with verbatim JD citations.',
    },
    {
      id: '03',
      name: 'Evidence & Skill Mapping',
      aiState: 'thinking',
      detail:
        'Classifies every requirement against excerpts and builds the interactive evidence graph.',
    },
    {
      id: '04',
      name: 'Resume Tailoring',
      aiState: 'writing',
      detail:
        'Drafts targeted bullets where every sentence links explicitly back to source IDs.',
    },
    {
      id: '05',
      name: 'Interview Preparation',
      aiState: 'writing',
      detail:
        'Generates technical, behavioral, project, and role questions anchored to real history.',
    },
    {
      id: '06',
      name: 'Battlecard Synthesis',
      aiState: 'thinking',
      detail:
        'Compiles a print-ready interview-day briefing with STAR stories and gap mitigations.',
    },
    {
      id: '07',
      name: 'Truthfulness Audit',
      aiState: 'verifying',
      detail:
        'Independently checks every generated claim against source excerpts before export.',
    },
  ];

const ORB_SWATCHES = [
  { hex: '#F75001', label: 'Rare Orange' },
  { hex: '#1A73F2', label: 'Cobalt' },
  { hex: '#34C759', label: 'Emerald' },
  { hex: '#FF3B30', label: 'Crimson' },
] as const;

export function EntryPage() {
  const navigate = useNavigate();
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const workspaceQuery = useWorkspaceQuery();
  const contractQuery = useContractQuery();
  const createWorkspace = useCreateWorkspaceMutation();

  const [specimenState, setSpecimenState] = useState<
    'verified' | 'partial' | 'unsupported'
  >('verified');
  const [activeStageIdx, setActiveStageIdx] = useState(2);
  const [orbColor, setOrbColor] = useState<string>('#F75001');

  const hasActiveWorkspace =
    workspaceQuery.isSuccess && Boolean(workspaceQuery.data);

  const handleEnterWorkspace = async () => {
    if (hasActiveWorkspace) {
      navigate('/workspace');
      return;
    }
    try {
      await createWorkspace.mutateAsync();
      pushToast({
        title: 'Private workspace initialized',
        description:
          'Your session credential is stored securely via HttpOnly cookie.',
        tone: 'success',
      });
      navigate('/workspace');
    } catch (err) {
      pushToast({
        title: 'Could not initialize workspace',
        description:
          err instanceof Error ? err.message : 'Please try again.',
        tone: 'error',
      });
    }
  };

  const activeClaim = SPECIMEN_CLAIMS[specimenState];
  const ClaimIcon = activeClaim.Icon;
  const activeStage = PIPELINE_STAGES[activeStageIdx] ?? PIPELINE_STAGES[0];
  const versionLabel = contractQuery.data?.version
    ? `v${contractQuery.data.version.split('.').slice(0, 2).join('.')}`
    : 'v2.0';

  return (
    <div
      id="top"
      className="min-h-screen bg-white dark:bg-black text-neutral-900 dark:text-white p-2 md:p-3 transition-colors duration-200"
    >
      <header className="fixed inset-x-0 top-5 md:top-7 z-50 px-4 pointer-events-none">
        <div className="max-w-3xl mx-auto flex justify-between items-center gap-3">
          <a
            href="#top"
            className="pointer-events-auto h-12 rounded-full px-4 bg-white/90 dark:bg-[#171717]/90 backdrop-blur-md border-apple inline-flex items-center gap-2.5 shrink-0 hover:bg-white dark:hover:bg-[#1f1f1f] transition-colors"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#F75001] text-white shadow-[0_2px_10px_-2px_rgba(247,80,1,0.65)]"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 13V3L13 13V3"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="font-runde font-semibold text-[15px] tracking-tight text-neutral-900 dark:text-white">
              NextRole
            </span>
          </a>
          <nav
            aria-label="Primary sections"
            className="pointer-events-auto hidden md:flex items-center h-12 rounded-full px-3 bg-white/90 dark:bg-[#171717]/90 backdrop-blur-md border-apple"
          >
            {[
              { label: 'Showcase', href: '#showcase' },
              { label: 'Pipeline', href: '#pipeline' },
              { label: 'Evidence', href: '#evidence' },
              { label: 'Privacy', href: '#privacy' },
            ].map((link, idx) => (
              <React.Fragment key={link.href}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-px bg-black/10 dark:bg-white/15"
                  />
                )}
                <a
                  href={link.href}
                  className="px-3.5 py-1.5 text-[13px] font-medium text-[#6E6E73] dark:text-white/65 hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  {link.label}
                </a>
              </React.Fragment>
            ))}
          </nav>
          <div className="pointer-events-auto h-12 rounded-full px-3 flex items-center gap-2.5 bg-white/90 dark:bg-[#171717]/90 backdrop-blur-md border-apple shrink-0">
            <span className="font-mono-data text-[11.5px] font-medium text-[#6E6E73] dark:text-white/70 pl-1">
              {versionLabel}
            </span>
            <span
              aria-hidden="true"
              className="h-4 w-px bg-black/10 dark:bg-white/15"
            />
            <ThemeToggle size="sm" />
          </div>
        </div>
      </header>

      <section className="rounded-[45px] bg-[#F5F5F7] dark:bg-[#121212] border-apple min-h-[min(100svh-1.5rem,56rem)] flex flex-col items-center justify-center relative overflow-hidden px-6 pt-28 pb-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rare-dot-canvas opacity-60 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_40%,#000_35%,transparent_100%)]"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <span className="font-runde font-extrabold text-[min(72vw,42rem)] leading-none tracking-tighter text-black/[0.03] dark:text-white/[0.03]">
            N
          </span>
        </div>
        <div className="relative z-10 flex flex-col items-center text-center max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: RARE_EASE }}
            className="inline-flex items-center gap-2.5 bg-white dark:bg-[#171717] border-apple rounded-full pl-2 pr-3.5 py-1.5 text-xs mb-7"
          >
            <FluidOrb size={20} color="#F75001" />
            <span className="font-mono-data font-semibold tracking-[0.06em] text-[#F75001]">
              EVIDENCE-FIRST
            </span>
            <span
              aria-hidden="true"
              className="h-3.5 w-px bg-black/10 dark:bg-white/15"
            />
            <span className="text-[#6E6E73] dark:text-white/70 font-medium">
              Zero-Login Career Intelligence
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.06, ease: RARE_EASE }}
            className="font-runde text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-balance text-center max-w-4xl leading-[1.04] text-neutral-900 dark:text-white"
          >
            Career claims grounded in your real evidence.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.14, ease: RARE_EASE }}
            className="mt-6 max-w-xl text-center text-neutral-600 dark:text-white/60 text-base sm:text-lg leading-relaxed"
          >
            Turn any resume and job description into a verifiable intelligence
            workspace—mapping requirements to verbatim excerpts, auditing every
            tailored claim, and synthesizing interview briefings with zero
            fabrication.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.22, ease: RARE_EASE }}
            className="mt-9 flex flex-wrap items-center justify-center gap-3"
          >
            <div className="inline-flex items-center gap-2.5 bg-white dark:bg-[#171717] border-apple h-12 px-4 rounded-2xl font-mono-data text-xs text-[#6E6E73] dark:text-white/75">
              <Terminal className="w-3.5 h-3.5 text-[#F75001] shrink-0" />
              <span>npx nextrole · zero-login · local-first</span>
            </div>

            <Button
              size="lg"
              loading={createWorkspace.isPending}
              onClick={handleEnterWorkspace}
              className="h-12 px-6 rounded-2xl text-[14px] font-semibold"
            >
              <span>
                {hasActiveWorkspace ? 'Open workspace' : 'Create workspace'}
              </span>
              <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Button>
          </motion.div>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.3 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono-data text-[11.5px] text-[#86868B] dark:text-[#737373]"
          >
            <span>[01] No registration</span>
            <span>[02] 7-stage SSE pipeline</span>
            <span>[03] DOCX &amp; PDF export</span>
            <span>[04] One-click erasure</span>
          </motion.div>
        </div>
      </section>

      <section
        id="showcase"
        className="max-w-6xl mx-auto py-14 grid grid-cols-1 md:grid-cols-12 gap-4"
      >
        <div className="md:col-span-7 rounded-[32px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 flex flex-col">
          <div className="rounded-[24px] bg-white dark:bg-[#0B0B0B] border-apple p-6 flex-1 flex flex-col justify-between gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#86868B] dark:text-[#737373]">
                Live Claim Audit · [03] States
              </span>
              <GooeyNav
                size="sm"
                value={specimenState}
                onChange={(next) => {
                  uiSound.tick();
                  setSpecimenState(next);
                }}
                items={[
                  { value: 'verified', label: 'Verified' },
                  { value: 'partial', label: 'Partial' },
                  { value: 'unsupported', label: 'Unsupported' },
                ]}
              />
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={specimenState}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: RARE_EASE }}
                className="space-y-3"
              >
                <div className="p-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#141414] border-apple space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                      GENERATED CLAIM
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${activeClaim.toneClass}`}
                    >
                      <ClaimIcon className="w-3.5 h-3.5" strokeWidth={1.9} />
                      {activeClaim.label}
                    </span>
                  </div>
                  <p className="text-[14px] font-medium text-neutral-900 dark:text-white leading-relaxed">
                    {activeClaim.claim}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-[#171717] border-apple space-y-1.5">
                  <p className="font-mono-data text-[11px] text-[#F75001]">
                    {activeClaim.sourceId}
                  </p>
                  <p className="text-[13px] text-[#6E6E73] dark:text-white/75 leading-relaxed">
                    {activeClaim.sourceText}
                  </p>
                </div>

                <p className="text-[12.5px] text-[#6E6E73] dark:text-white/60 leading-relaxed px-1">
                  <span className="font-semibold text-neutral-900 dark:text-white">
                    Verdict:{' '}
                  </span>
                  {activeClaim.verdict}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="font-runde font-semibold text-[15px] text-neutral-900 dark:text-white">
                Truthfulness Ledger
              </span>
              <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                [01]
              </span>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#F75001]" strokeWidth={2} />
          </div>
        </div>
        <div
          id="pipeline"
          className="md:col-span-5 rounded-[32px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 flex flex-col"
        >
          <div className="rounded-[24px] bg-white dark:bg-[#0B0B0B] border-apple p-6 flex-1 flex flex-col justify-between gap-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#86868B] dark:text-[#737373]">
                Stage {activeStage.id} / 07
              </span>
              <span className="font-mono-data text-[11px] text-[#F75001]">
                SSE STREAM
              </span>
            </div>

            <div className="space-y-4">
              <InlineAIStatus
                status={activeStage.aiState}
                label={activeStage.name}
                subContext={`Stage ${activeStage.id}`}
                showElapsed={false}
                className="w-full"
              />

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStage.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: RARE_EASE }}
                  className="p-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#141414] border-apple min-h-[96px] flex flex-col justify-center"
                >
                  <p className="font-runde text-[15px] font-semibold text-neutral-900 dark:text-white">
                    {activeStage.id} · {activeStage.name}
                  </p>
                  <p className="mt-1.5 text-[13px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                    {activeStage.detail}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <StepPlayer
                steps={PIPELINE_STAGES.length}
                value={activeStageIdx}
                onValueChange={(next) => {
                  uiSound.tick();
                  setActiveStageIdx(next);
                }}
                autoPlayMs={2800}
              />
            </div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="font-runde font-semibold text-[15px] text-neutral-900 dark:text-white">
                7-Stage Agent Pipeline
              </span>
              <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                [02]
              </span>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#F75001]" strokeWidth={2} />
          </div>
        </div>
        <div className="md:col-span-4 rounded-[32px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 flex flex-col">
          <div className="rounded-[24px] bg-white dark:bg-[#0B0B0B] border-apple p-6 flex-1 flex flex-col items-center justify-between gap-5">
            <div className="w-full flex items-center justify-between">
              <span className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#86868B] dark:text-[#737373]">
                Mock Interviewer
              </span>
              <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                {orbColor}
              </span>
            </div>

            <div className="py-2 flex items-center justify-center">
              <FluidOrb size={132} color={orbColor} />
            </div>

            <div
              role="radiogroup"
              aria-label="Choose orb accent color"
              className="inline-flex items-center gap-2.5 px-3 py-2 rounded-full bg-[#F5F5F7] dark:bg-[#171717] border-apple"
            >
              {ORB_SWATCHES.map((swatch) => {
                const selected = orbColor === swatch.hex;
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={swatch.label}
                    onClick={() => {
                      uiSound.tick();
                      setOrbColor(swatch.hex);
                    }}
                    className={`h-5 w-5 rounded-full cursor-pointer transition-transform ${selected
                        ? 'scale-115 ring-2 ring-offset-2 ring-offset-[#F5F5F7] dark:ring-offset-[#171717] ring-neutral-900 dark:ring-white'
                        : 'opacity-75 hover:opacity-100 hover:scale-105'
                      }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
            </div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="font-runde font-semibold text-[15px] text-neutral-900 dark:text-white">
                Ambient AI Coach
              </span>
              <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                [03]
              </span>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#F75001]" strokeWidth={2} />
          </div>
        </div>

        <div
          id="evidence"
          className="md:col-span-4 rounded-[32px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 flex flex-col"
        >
          <div className="rounded-[24px] bg-white dark:bg-[#0B0B0B] border-apple p-6 flex-1 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#86868B] dark:text-[#737373]">
                Hover to fan dossier
              </span>
              <span className="font-mono-data text-[11px] text-[#F75001]">
                3 ARTIFACTS
              </span>
            </div>

            <FolderCard
              title="Staff Backend Dossier"
              subtitle="Verified excerpts & exports"
              count={14}
              onClick={handleEnterWorkspace}
              sheets={[
                {
                  title: 'Evidence Ledger',
                  subtitle: '14 verified excerpts',
                  badge: '01',
                },
                {
                  title: 'Skill Gap Matrix',
                  subtitle: '92% must-have coverage',
                  badge: '02',
                },
                {
                  title: 'Tailored Resume',
                  subtitle: 'Clean DOCX & PDF',
                  badge: '03',
                },
              ]}
            />
          </div>

          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="font-runde font-semibold text-[15px] text-neutral-900 dark:text-white">
                Evidence Dossier
              </span>
              <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                [04]
              </span>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#F75001]" strokeWidth={2} />
          </div>
        </div>
        <button
          type="button"
          onClick={handleEnterWorkspace}
          disabled={createWorkspace.isPending}
          className="group md:col-span-4 rounded-[32px] bg-[#F75001] text-white p-8 flex flex-col justify-between text-left cursor-pointer hover:bg-[#e04800] transition-colors shadow-[0_18px_40px_-18px_rgba(247,80,1,0.55)] disabled:opacity-70"
        >
          <div className="flex items-center justify-between w-full">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-mono-data text-[11px] font-medium tracking-[0.04em] text-white">
              ZERO-LOGIN SESSION
            </span>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 group-hover:bg-white/25 transition-colors">
              <ArrowUpRight
                className="w-5 h-5 text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                strokeWidth={2.2}
              />
            </span>
          </div>

          <div className="space-y-3 my-8">
            <h2 className="font-runde text-3xl sm:text-[34px] font-bold tracking-tight leading-[1.08] text-white">
              {hasActiveWorkspace
                ? 'Open Private Workspace'
                : 'Launch Private Workspace'}
            </h2>
            <p className="text-[14px] text-white/85 leading-relaxed">
              Initialize an HttpOnly workspace in one click. Upload a resume,
              paste a JD, and watch all 7 verification stages stream live.
            </p>
          </div>

          <div className="flex items-center justify-between w-full pt-4 border-t border-white/20 font-mono-data text-[12px] text-white/90">
            <span>
              {createWorkspace.isPending
                ? 'Initializing session...'
                : 'Start immediately'}
            </span>
            <span>↗</span>
          </div>
        </button>
      </section>

      <section id="privacy" className="max-w-6xl mx-auto pb-12">
        <div className="rounded-[32px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-6 md:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#F75001]">
                Privacy &amp; Boundaries
              </p>
              <h2 className="font-runde text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 dark:text-white mt-1">
                Honest control over your career archive.
              </h2>
            </div>
            <span className="font-mono-data text-[11.5px] text-[#86868B] dark:text-[#737373]">
              Provider: {contractQuery.data?.aiProvider || 'Groq API'} · Zero
              server retention
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-[24px] bg-white dark:bg-[#0B0B0B] border-apple p-5 space-y-2">
              <Lock className="w-4 h-4 text-[#F75001]" strokeWidth={1.9} />
              <h3 className="font-runde text-[15px] font-semibold text-neutral-900 dark:text-white">
                HttpOnly Credential
              </h3>
              <p className="text-[13px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                Zero registration. Server-issued workspace tokens stay out of
                localStorage, URLs, and logs.
              </p>
            </div>

            <div className="rounded-[24px] bg-white dark:bg-[#0B0B0B] border-apple p-5 space-y-2">
              <ShieldCheck
                className="w-4 h-4 text-[#F75001]"
                strokeWidth={1.9}
              />
              <h3 className="font-runde text-[15px] font-semibold text-neutral-900 dark:text-white">
                Stateless AI Inference
              </h3>
              <p className="text-[13px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                Redacted excerpts run server-side with strict source-ID
                provenance and zero model training retention.
              </p>
            </div>

            <div className="rounded-[24px] bg-white dark:bg-[#0B0B0B] border-apple p-5 space-y-2">
              <Trash2 className="w-4 h-4 text-[#F75001]" strokeWidth={1.9} />
              <h3 className="font-runde text-[15px] font-semibold text-neutral-900 dark:text-white">
                Export &amp; Erase
              </h3>
              <p className="text-[13px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                Download your entire workspace as JSON or permanently delete
                every project and trace on demand.
              </p>
            </div>
          </div>
        </div>
      </section>
      <footer className="relative overflow-hidden rounded-[40px] bg-[#0B0B0B] text-white border-apple pt-10 px-6 md:px-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rare-orange-glow"
        />

        <div className="relative z-10 max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-white/10 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-white/65">
            <a href="#showcase" className="hover:text-white transition-colors">
              Showcase
            </a>
            <a href="#pipeline" className="hover:text-white transition-colors">
              Pipeline
            </a>
            <a href="#evidence" className="hover:text-white transition-colors">
              Evidence
            </a>
            <a href="#privacy" className="hover:text-white transition-colors">
              Privacy
            </a>
          </div>

          <div className="flex items-center gap-3 font-mono-data text-[11.5px] text-white/55">
            <span>
              UI crafted with{' '}
              <a
                href="https://www.rareui.com"
                target="_blank"
                rel="noreferrer"
                className="text-white/85 hover:text-[#F75001] transition-colors underline underline-offset-4"
              >
                Rare UI · rareui.com
              </a>
            </span>
          </div>
        </div>
        <div className="relative z-10 pt-6 pb-2 select-none overflow-hidden text-center">
          <p className="font-runde font-bold tracking-[-0.04em] leading-[0.84] text-white text-[clamp(4.2rem,19vw,18rem)]">
            NextRole
          </p>
        </div>
      </footer>
    </div>
  );
}