import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  FileText,
  FolderPlus,
  GitBranch,
  Map,
  Plus,
} from 'lucide-react';
import {
  useExecutionsQuery,
  useProjectsQuery,
  useTrackerQuery,
} from '../../hooks/useQueries';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
  formatDuration,
  formatRelativeDate,
  type SemanticTone,
} from '../../components/ui/Primitives';
import { KineticArrow } from '../../components/ui/RareMotion';
import { AnimatedCounter, FolderCard, type FolderCardSheet } from '../../components/rareui';
import type { CareerProject, ProjectStatus } from '../../types/domain';

function projectStatusTone(status: ProjectStatus): { tone: SemanticTone; label: string } {
  switch (status) {
    case 'completed':
      return { tone: 'success', label: 'Completed' };
    case 'running':
      return { tone: 'info', label: 'Running' };
    case 'partial':
      return { tone: 'warning', label: 'Partial results' };
    case 'failed':
      return { tone: 'error', label: 'Needs attention' };
    default:
      return { tone: 'neutral', label: 'Draft' };
  }
}

function buildProjectSheets(project: CareerProject): FolderCardSheet[] {
  const claimCount =
    project.resumeStudio?.sections.reduce((acc, s) => acc + s.claims.length, 0) ?? 0;
  return [
    {
      title: 'Alignment Score',
      subtitle: project.analysis
        ? `${project.analysis.overallScore}/100 · ${project.analysis.evidenceCoveragePct}% cov`
        : 'Pending analysis',
      badge: '01',
    },
    {
      title: 'Evidence Map',
      subtitle: `${project.evidenceMatches.length} requirements mapped`,
      badge: '02',
    },
    {
      title: 'Resume Studio',
      subtitle: claimCount > 0 ? `${claimCount} tracked claims` : project.resumeFileName,
      badge: '03',
    },
  ];
}

export function WorkspaceOverviewPage() {
  const navigate = useNavigate();
  const projectsQuery = useProjectsQuery();
  const executionsQuery = useExecutionsQuery();
  const trackerQuery = useTrackerQuery();

  if (projectsQuery.isLoading) {
    return <PageSkeleton rows={4} />;
  }

  if (projectsQuery.isError) {
    return (
      <ErrorState
        message={projectsQuery.error.message}
        onRetry={() => void projectsQuery.refetch()}
      />
    );
  }

  const projects = projectsQuery.data ?? [];
  const executions = executionsQuery.data ?? [];
  const applications = trackerQuery.data ?? [];

  const totalMilestones = projects.reduce((sum, p) => sum + p.roadmap.length, 0);
  const completedMilestones = projects.reduce(
    (sum, p) => sum + p.roadmap.filter((m) => m.completed).length,
    0
  );
  const totalVerifiedClaims = projects.reduce(
    (sum, p) =>
      sum +
      (p.resumeStudio?.sections.flatMap((s) => s.claims).filter(
        (c) => c.verificationState === 'verified' || c.verificationState === 'accepted'
      ).length ?? 0),
    0
  );

  return (
    <div className="space-y-10">
      <PageHeader
        kicker="Workspace Overview"
        title="Career Intelligence Workspace"
        editorialTitle
        description="Manage evidence-grounded role analyses, inspect claim provenance, and track skill development across your active applications."
        actions={
          <Button onClick={() => navigate('/projects/new')}>
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>New analysis</span>
            <KineticArrow icon={ArrowRight} className="w-3.5 h-3.5" />
          </Button>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderPlus}
          title="Start your first career analysis"
          description="Upload a resume and paste a target job description. NextRole will map every requirement to verifiable source excerpts, generate a tailored resume with provenance tracking, and prepare an interview battlecard."
          action={
            <Button size="lg" onClick={() => navigate('/projects/new')}>
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Create career project</span>
              <KineticArrow icon={ArrowRight} />
            </Button>
          }
        />
      ) : (
        <>
          <section
            aria-label="Workspace summary"
            className="grid grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="group bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 transition-colors hover:bg-[#EBEBEF]/70 dark:hover:bg-[#171717]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
                  Career projects
                </p>
                <ArrowUpRight className="w-4 h-4 text-[#F75001] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <p className="text-[32px] font-bold tracking-tight text-[#171717] dark:text-white mt-2 leading-none">
                <AnimatedCounter value={projects.length} />
              </p>
              <p className="text-[12px] text-[#86868B] dark:text-[#737373] mt-2">
                <span className="font-mono-data text-[#F75001]">
                  [{projects.filter((p) => p.status === 'completed').length}]
                </span>{' '}
                completed
              </p>
            </div>

            <div className="group bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 transition-colors hover:bg-[#EBEBEF]/70 dark:hover:bg-[#171717]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
                  Verified &amp; accepted claims
                </p>
                <ArrowUpRight className="w-4 h-4 text-[#F75001] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <p className="text-[32px] font-bold tracking-tight text-[#171717] dark:text-white mt-2 leading-none">
                <AnimatedCounter value={totalVerifiedClaims} />
              </p>
              <p className="text-[12px] text-[#86868B] dark:text-[#737373] mt-2">
                Traced to source excerpts
              </p>
            </div>

            <div className="group bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 transition-colors hover:bg-[#EBEBEF]/70 dark:hover:bg-[#171717]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
                  Learning milestones
                </p>
                <ArrowUpRight className="w-4 h-4 text-[#F75001] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <p className="text-[32px] font-bold tracking-tight text-[#171717] dark:text-white mt-2 leading-none font-mono-data">
                <AnimatedCounter value={completedMilestones} />
                <span className="text-[#86868B] dark:text-[#737373]">/{totalMilestones}</span>
              </p>
              <p className="text-[12px] text-[#86868B] dark:text-[#737373] mt-2">
                Skill roadmap progress
              </p>
            </div>

            <Link
              to="/tracker"
              className="group bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 transition-colors hover:bg-[#EBEBEF]/70 dark:hover:bg-[#171717] block"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
                  Tracked applications
                </p>
                <ArrowUpRight className="w-4 h-4 text-[#F75001] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <p className="text-[32px] font-bold tracking-tight text-[#171717] dark:text-white mt-2 leading-none">
                <AnimatedCounter value={applications.length} />
              </p>
              <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1] group-hover:text-[#F75001] transition-colors mt-2 inline-flex items-center gap-1">
                <span>Open tracker</span>
              </p>
            </Link>
          </section>
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2 className="font-runde text-[19px] font-bold tracking-tight text-[#171717] dark:text-white">
                  Recent project dossiers
                </h2>
                <span className="font-mono-data text-[12px] text-[#F75001]">
                  [{Math.min(projects.length, 3)}]
                </span>
              </div>
              <Link
                to="/projects"
                className="text-[13px] font-medium text-[#6E6E73] dark:text-[#A1A1A1] hover:text-[#171717] dark:hover:text-white inline-flex items-center gap-1 transition-colors"
              >
                <span>View all projects</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#F75001]" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {projects.slice(0, 3).map((project) => (
                <FolderCard
                  key={project.id}
                  title={project.title}
                  subtitle={`${project.targetCompany} · ${formatRelativeDate(project.updatedAt)}`}
                  count={project.analysis?.overallScore ?? project.evidenceMatches.length}
                  sheets={buildProjectSheets(project)}
                  onClick={() => navigate(`/projects/${project.id}`)}
                />
              ))}
            </div>
          </section>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <section className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white">
                  All active analyses
                </h2>
                <Link
                  to="/projects"
                  className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1] hover:text-[#171717] dark:hover:text-white inline-flex items-center gap-1 transition-colors"
                >
                  <span>Directory</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#F75001]" />
                </Link>
              </div>

              <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-2 space-y-2">
                {projects.slice(0, 5).map((project) => {
                  const st = projectStatusTone(project.status);
                  const availableModules = [
                    project.analysis ? { label: 'Analysis', to: `/projects/${project.id}/analysis` } : null,
                    project.evidenceMatches.length > 0
                      ? { label: 'Evidence', to: `/projects/${project.id}/evidence` }
                      : null,
                    project.resumeStudio
                      ? { label: 'Resume Studio', to: `/projects/${project.id}/resume` }
                      : null,
                    project.battlecard
                      ? { label: 'Battlecard', to: `/projects/${project.id}/battlecard` }
                      : null,
                  ].filter(Boolean) as Array<{ label: string; to: string }>;

                  return (
                    <div
                      key={project.id}
                      className="bg-white dark:bg-[#171717] border-apple rounded-[20px] p-5 hover:bg-[#F5F5F7]/70 dark:hover:bg-[#1F1F1F] transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <Link
                            to={`/projects/${project.id}`}
                            className="group inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#171717] dark:text-white hover:text-[#F75001] transition-colors max-w-full"
                          >
                            <span className="truncate">{project.title}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#F75001] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </Link>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                            <span>{project.resumeFileName}</span>
                            <span aria-hidden="true">·</span>
                            <span>Updated {formatRelativeDate(project.updatedAt)}</span>
                            {project.analysis && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-data text-[#171717] dark:text-white font-medium">
                                  {project.analysis.overallScore}/100 alignment
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <StatusText tone={st.tone} label={st.label} subtleSurface />
                      </div>

                      {availableModules.length > 0 && (
                        <div className="mt-3.5 pt-3 border-t border-black/6 dark:border-white/7 flex flex-wrap items-center gap-4 text-[12px]">
                          {availableModules.map((mod) => (
                            <Link
                              key={mod.to}
                              to={mod.to}
                              className="group text-[#6E6E73] dark:text-[#A1A1A1] hover:text-[#171717] dark:hover:text-white font-medium inline-flex items-center gap-1 transition-colors"
                            >
                              <span>{mod.label}</span>
                              <ArrowUpRight className="w-3 h-3 text-[#F75001] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
            <aside className="lg:col-span-4 space-y-6">
              {projects[0] && (
                <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 space-y-4">
                  <div>
                    <h2 className="font-runde text-[15px] font-bold tracking-tight text-[#171717] dark:text-white">
                      Active project workspaces
                    </h2>
                    <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1] truncate mt-0.5">
                      {projects[0].title}
                    </p>
                  </div>
                  <div className="divide-y divide-black/6 dark:divide-white/7 border-t border-black/6 dark:border-white/7">
                    {[
                      {
                        label: 'Evidence Intelligence',
                        icon: GitBranch,
                        to: `/projects/${projects[0].id}/evidence`,
                        meta: `${projects[0].evidenceMatches.length} mapped`,
                      },
                      {
                        label: 'Resume Studio',
                        icon: FileText,
                        to: `/projects/${projects[0].id}/resume`,
                        meta: projects[0].resumeStudio
                          ? `${projects[0].resumeStudio.sections.reduce((a, s) => a + s.claims.length, 0)} claims`
                          : 'Pending',
                      },
                      {
                        label: 'Learning Roadmap',
                        icon: Map,
                        to: `/projects/${projects[0].id}/roadmap`,
                        meta: `${projects[0].roadmap.length} steps`,
                      },
                      {
                        label: 'Application Tracker',
                        icon: Briefcase,
                        to: '/tracker',
                        meta: `${applications.length} saved`,
                      },
                    ].map((row) => {
                      const Icon = row.icon;
                      return (
                        <Link
                          key={row.label}
                          to={row.to}
                          className="py-3 flex items-center justify-between text-[13px] text-[#171717] dark:text-white group"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-xl bg-white dark:bg-[#171717] border-apple flex items-center justify-center text-[#6E6E73] dark:text-[#A1A1A1] group-hover:text-[#F75001] transition-colors">
                              <Icon className="w-3.5 h-3.5" strokeWidth={1.8} />
                            </span>
                            <span className="font-medium group-hover:text-[#F75001] transition-colors">
                              {row.label}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-mono-data text-[11.5px] text-[#86868B] dark:text-[#737373]">
                            <span>{row.meta}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#F75001] opacity-75 group-hover:opacity-100" />
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-runde text-[15px] font-bold tracking-tight text-[#171717] dark:text-white">
                    Recent agent runs
                  </h2>
                  <Link
                    to="/activity"
                    className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1] hover:text-[#F75001] inline-flex items-center gap-1 transition-colors"
                  >
                    <span>Observatory</span>
                    <ArrowUpRight className="w-3 h-3 text-[#F75001]" />
                  </Link>
                </div>

                {executions.length === 0 ? (
                  <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1]">
                    No workflow executions recorded yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-black/6 dark:divide-white/7 border-t border-black/6 dark:border-white/7">
                    {executions.slice(0, 4).map((exec) => {
                      const doneCount = exec.stages.filter((s) => s.status === 'completed').length;
                      const totalMs = exec.stages.reduce((s, st) => s + (st.durationMs ?? 0), 0);
                      return (
                        <li key={exec.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              to={`/projects/${exec.projectId}`}
                              className="text-[13px] font-medium text-[#171717] dark:text-white hover:text-[#F75001] transition-colors truncate"
                            >
                              {exec.projectTitle}
                            </Link>
                            <span className="font-mono-data text-[11px] text-[#F75001] shrink-0">
                              [{doneCount}/{exec.stages.length}]
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                            <span className="inline-flex items-center gap-1.5">
                              {exec.status === 'completed' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Activity className="w-3.5 h-3.5 text-[#F75001]" />
                              )}
                              <span className="capitalize">{exec.status}</span>
                            </span>
                            <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                              {totalMs > 0 ? formatDuration(totalMs) : 'In progress'}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}