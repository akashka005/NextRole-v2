import React, { useEffect, useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Briefcase,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  Loader2,
  Map as MapIcon,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Target,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  useCreateWorkspaceMutation,
  useExecutionsQuery,
  useProjectsQuery,
  useWorkspaceQuery,
} from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { uiSound } from '../../lib/sound';
import { Button } from '../ui/Primitives';
import { RARE_EASE } from '../ui/RareMotion';
import {
  FluidOrb,
  HookSidebar,
  InlineAIStatus,
  ThemeToggle,
  type HookSidebarItem,
} from '../rareui';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  id: string;
  label: string;
  to: string;
  icon: React.ElementType;
  requiresProject?: boolean;
  badge?: string | number;
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams();

  const [soundOn, setSoundOn] = React.useState(() => uiSound.isEnabled());
  const sidebarCollapsed = useWorkspaceStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useWorkspaceStore((s) => s.toggleSidebar);
  const mobileNavOpen = useWorkspaceStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useWorkspaceStore((s) => s.setMobileNavOpen);
  const setCommandOpen = useWorkspaceStore((s) => s.setCommandOpen);
  const currentProjectId = useWorkspaceStore((s) => s.currentProjectId);
  const setCurrentProjectId = useWorkspaceStore((s) => s.setCurrentProjectId);

  const workspaceQuery = useWorkspaceQuery();
  const createWorkspace = useCreateWorkspaceMutation();
  const hasWorkspace = workspaceQuery.isSuccess;

  const { data: projects = [] } = useProjectsQuery(hasWorkspace);
  const { data: executions = [] } = useExecutionsQuery(hasWorkspace);

  useEffect(() => {
    if (params.id) {
      setCurrentProjectId(params.id);
    } else if (!currentProjectId && projects.length > 0) {
      setCurrentProjectId(projects[0].id);
    }
  }, [params.id, projects, currentProjectId, setCurrentProjectId]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname, setMobileNavOpen]);

  const activeProjectId = params.id || currentProjectId || projects[0]?.id || null;
  const activeProject = projects.find((p) => p.id === activeProjectId) || null;
  const runningExecution = executions.find(
    (e) => e.status === 'running' || e.status === 'queued'
  );

  const navGroups = useMemo<Array<{ title: string; items: NavItem[] }>>(() => {
    const pid = activeProjectId;
    return [
      {
        title: 'Workspace',
        items: [
          { id: 'overview', label: 'Overview', to: '/workspace', icon: LayoutDashboard },
          {
            id: 'projects',
            label: 'Career Projects',
            to: '/projects',
            icon: FolderKanban,
            badge: projects.length > 0 ? projects.length : undefined,
          },
          { id: 'new-analysis', label: 'New Analysis', to: '/projects/new', icon: Plus },
        ],
      },
      {
        title: 'Intelligence',
        items: [
          {
            id: 'analysis',
            label: 'Analysis Results',
            to: pid ? `/projects/${pid}/analysis` : '/projects/new',
            icon: Target,
            requiresProject: true,
          },
          {
            id: 'evidence',
            label: 'Evidence Intelligence',
            to: pid ? `/projects/${pid}/evidence` : '/projects/new',
            icon: GitBranch,
            requiresProject: true,
          },
          {
            id: 'skills',
            label: 'Skill Gap Analysis',
            to: pid ? `/projects/${pid}/skills` : '/projects/new',
            icon: ShieldCheck,
            requiresProject: true,
          },
          {
            id: 'resume',
            label: 'Resume Studio',
            to: pid ? `/projects/${pid}/resume` : '/projects/new',
            icon: FileText,
            requiresProject: true,
          },
          {
            id: 'interview',
            label: 'Interview Preparation',
            to: pid ? `/projects/${pid}/interview` : '/projects/new',
            icon: ClipboardList,
            requiresProject: true,
          },
          {
            id: 'battlecard',
            label: 'Battlecard',
            to: pid ? `/projects/${pid}/battlecard` : '/projects/new',
            icon: FileSpreadsheet,
            requiresProject: true,
          },
        ],
      },
      {
        title: 'Career Development',
        items: [
          {
            id: 'roadmap',
            label: 'Learning Roadmaps',
            to: pid ? `/projects/${pid}/roadmap` : '/projects/new',
            icon: MapIcon,
            requiresProject: true,
          },
          {
            id: 'mock-interview',
            label: 'Mock Interviews',
            to: pid ? `/projects/${pid}/mock-interview` : '/projects/new',
            icon: MessageSquare,
            requiresProject: true,
          },
          { id: 'tracker', label: 'Application Tracker', to: '/tracker', icon: Briefcase },
        ],
      },
      {
        title: 'System',
        items: [
          { id: 'activity', label: 'Agent Activity', to: '/activity', icon: Activity },
          { id: 'settings', label: 'Workspace Settings', to: '/settings', icon: Settings },
        ],
      },
    ];
  }, [activeProjectId, projects.length]);

  const activeNavId = useMemo(() => {
    for (const group of navGroups) {
      for (const item of group.items) {
        const isDisabled = item.requiresProject && !activeProjectId;
        if (isDisabled) continue;
        if (
          location.pathname === item.to ||
          (item.to === '/projects' &&
            location.pathname.startsWith('/projects/') &&
            location.pathname !== '/projects/new' &&
            location.pathname.split('/').length === 3)
        ) {
          return item.id;
        }
      }
    }
    return '';
  }, [navGroups, activeProjectId, location.pathname]);

  const itemRouteMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const group of navGroups) {
      for (const item of group.items) {
        map.set(item.id, item.to);
      }
    }
    return map;
  }, [navGroups]);

  const breadcrumbs = useMemo(() => {
    const path = location.pathname;
    const crumbs: Array<{ label: string; to?: string }> = [
      { label: 'Workspace', to: '/workspace' },
    ];
    if (path === '/workspace') return crumbs;
    if (path === '/projects') {
      crumbs.push({ label: 'Career Projects' });
    } else if (path === '/projects/new') {
      crumbs.push({ label: 'Career Projects', to: '/projects' });
      crumbs.push({ label: 'New Analysis' });
    } else if (path.startsWith('/projects/') && params.id) {
      crumbs.push({ label: 'Career Projects', to: '/projects' });
      const projLabel = activeProject
        ? activeProject.targetRole || activeProject.title
        : 'Project';
      const segment = path.split('/')[3];
      if (!segment) {
        crumbs.push({ label: projLabel });
      } else {
        crumbs.push({ label: projLabel, to: `/projects/${params.id}` });
        const segLabels: Record<string, string> = {
          analysis: 'Analysis Overview',
          evidence: 'Evidence Intelligence',
          skills: 'Skill Gap Analysis',
          resume: 'Resume Studio',
          interview: 'Interview Preparation',
          battlecard: 'Interview Battlecard',
          roadmap: 'Learning Roadmap',
          'mock-interview': 'Mock Interview',
        };
        crumbs.push({ label: segLabels[segment] || segment });
      }
    } else if (path === '/tracker') {
      crumbs.push({ label: 'Application Tracker' });
    } else if (path === '/activity') {
      crumbs.push({ label: 'Agent Observatory' });
    } else if (path === '/settings') {
      crumbs.push({ label: 'Workspace Settings' });
    }
    return crumbs;
  }, [location.pathname, params.id, activeProject]);

  const handleProjectSwitch = (newProjectId: string) => {
    setCurrentProjectId(newProjectId);
    const segments = location.pathname.split('/');
    if (segments[1] === 'projects' && segments[2] && segments[2] !== 'new') {
      const sub = segments[3] ? `/${segments[3]}` : '';
      navigate(`/projects/${newProjectId}${sub}`);
    } else {
      navigate(`/projects/${newProjectId}`);
    }
  };

  if (workspaceQuery.isLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-black text-neutral-900 dark:text-white flex items-center justify-center p-6">
        <div className="inline-flex items-center gap-3 rounded-full bg-[#F5F5F7] dark:bg-[#121212] border-apple px-5 py-3 text-[#6E6E73] dark:text-white/70">
          <Loader2 className="w-4 h-4 animate-spin text-[#F75001]" />
          <span className="text-[13.5px] font-medium">
            Restoring private workspace...
          </span>
        </div>
      </div>
    );
  }

  if (workspaceQuery.isError) {
    return (
      <div className="min-h-screen bg-white dark:bg-black text-neutral-900 dark:text-white flex items-center justify-center p-4 md:p-6">
        <div className="w-full max-w-md rounded-[32px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2">
          <div className="rounded-[24px] bg-white dark:bg-[#171717] border-apple p-7 space-y-5">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2.5">
                <FluidOrb size={24} color="#F75001" />
                <span className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[#F75001]">
                  NextRole Workspace
                </span>
              </div>
              <ThemeToggle size="sm" />
            </div>

            <div className="space-y-2">
              <h1 className="font-runde text-[28px] font-bold tracking-tight leading-tight text-neutral-900 dark:text-white">
                Initialize a private workspace
              </h1>
              <p className="text-[14px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
                Your browser does not have an active workspace credential yet, or
                the previous session expired. Create a private local-first
                workspace to continue.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                loading={createWorkspace.isPending}
                onClick={() => createWorkspace.mutate()}
              >
                Create a private workspace
              </Button>
              <Button variant="secondary" onClick={() => navigate('/')}>
                Return to overview
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const renderNavContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      <div
        className={`h-14 flex items-center shrink-0 ${collapsed ? 'justify-center px-1' : 'justify-between px-2'
          }`}
      >
        <Link
          to="/workspace"
          className="flex items-center gap-2.5 text-neutral-900 dark:text-white whitespace-nowrap shrink-0 group"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#F75001] text-white shadow-[0_2px_10px_-2px_rgba(247,80,1,0.65)] shrink-0">
            <svg
              width="14"
              height="14"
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
          {!collapsed && (
            <span className="font-runde text-[16px] font-bold tracking-tight">
              NextRole
            </span>
          )}
        </Link>

        {!collapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Collapse sidebar"
            className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#6E6E73] dark:text-white/55 hover:text-neutral-900 dark:hover:text-white hover:bg-[#F5F5F7] dark:hover:bg-[#171717] cursor-pointer transition-colors"
          >
            <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
          </button>
        )}
      </div>
      {collapsed && (
        <div className="hidden lg:flex justify-center pb-2">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Expand sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-2xl text-[#6E6E73] dark:text-white/55 hover:text-neutral-900 dark:hover:text-white hover:bg-[#F5F5F7] dark:hover:bg-[#171717] cursor-pointer transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <div className={`pb-4 ${collapsed ? 'flex justify-center' : 'px-1'}`}>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Open command search"
          className={
            collapsed
              ? 'inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5F5F7] dark:bg-[#171717] border-apple text-[#6E6E73] dark:text-white/65 hover:text-neutral-900 dark:hover:text-white cursor-pointer transition-colors'
              : 'w-full h-10 px-3 rounded-2xl bg-[#F5F5F7] dark:bg-[#171717] border-apple flex items-center justify-between gap-2 text-[12.5px] text-[#6E6E73] dark:text-white/60 hover:text-neutral-900 dark:hover:text-white cursor-pointer transition-colors'
          }
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
            {!collapsed && <span className="truncate">Quick jump...</span>}
          </span>
          {!collapsed && (
            <span className="font-mono-data text-[10.5px] px-1.5 py-0.5 rounded-md bg-white dark:bg-[#262626] text-[#6E6E73] dark:text-white/70 border-apple">
              ⌘K
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-1 pb-4 space-y-5">
        {navGroups.map((group) => {
          const hookItems: HookSidebarItem[] = group.items.map((item) => ({
            id: item.id,
            label: item.label,
            to: item.to,
            icon: item.icon,
            badge: item.badge,
            disabled: Boolean(item.requiresProject && !activeProjectId),
          }));
          const groupOwnsActive = group.items.some((i) => i.id === activeNavId);

          return (
            <HookSidebar
              key={group.title}
              label={group.title}
              items={hookItems}
              activeId={groupOwnsActive ? activeNavId : ''}
              collapsed={collapsed}
              onSelect={(id) => {
                const target = itemRouteMap.get(id);
                if (target) {
                  uiSound.tick();
                  navigate(target);
                }
              }}
            />
          );
        })}
      </div>
      {!collapsed && (
        <div className="pt-3 px-1 shrink-0">
          <div className="flex items-center justify-between px-3 py-2.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#121212] border-apple">
            <span className="inline-flex items-center gap-2 text-[12px] font-medium text-neutral-900 dark:text-white">
              <FluidOrb size={16} color="#F75001" />
              <span>Private vault</span>
            </span>
            <span className="font-mono-data text-[11px] text-[#F75001]">
              [{projects.length}]
            </span>
          </div>
        </div>
      )}
    </div>
  );

  const completedStagesCount = runningExecution
    ? runningExecution.stages.filter((s) => s.status === 'completed').length
    : 0;

  return (
    <div className="min-h-screen bg-white dark:bg-black text-neutral-900 dark:text-white flex p-2 md:p-3 gap-3 transition-colors duration-200">
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-transparent sticky top-3 h-[calc(100vh-1.5rem)] transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] no-print ${sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
          }`}
      >
        {renderNavContent(sidebarCollapsed)}
      </aside>
      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 md:hidden bg-black/50 backdrop-blur-sm flex no-print"
            onClick={() => setMobileNavOpen(false)}
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: RARE_EASE }}
              className="w-[280px] max-w-[85vw] bg-white dark:bg-[#0B0B0B] h-full border-r border-black/10 dark:border-white/10 p-3 flex flex-col shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-end pb-1">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-xl text-[#6E6E73] dark:text-white/60 hover:text-neutral-900 dark:hover:text-white hover:bg-[#F5F5F7] dark:hover:bg-[#171717]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{renderNavContent(false)}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex-1 min-w-0 rounded-[32px] bg-[#F5F5F7] dark:bg-[#121212] border-apple flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 min-h-[60px] bg-[#F5F5F7]/85 dark:bg-[#121212]/85 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.06] px-4 md:px-7 py-2.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-1 rounded-xl text-[#6E6E73] dark:text-white/65 hover:text-neutral-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#171717]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-[13px] min-w-0"
            >
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={`${crumb.label}-${idx}`}>
                  {idx > 0 && (
                    <ChevronRight className="w-3.5 h-3.5 text-[#86868B] dark:text-[#737373] shrink-0" />
                  )}
                  {crumb.to ? (
                    <Link
                      to={crumb.to}
                      className="text-[#6E6E73] dark:text-white/55 hover:text-neutral-900 dark:hover:text-white truncate whitespace-nowrap transition-colors"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-runde font-semibold text-neutral-900 dark:text-white truncate whitespace-nowrap">
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {runningExecution && (
              <button
                type="button"
                onClick={() => navigate(`/projects/${runningExecution.projectId}`)}
                className="cursor-pointer hidden sm:inline-flex"
              >
                <InlineAIStatus
                  status="analyzing"
                  label="Pipeline running"
                  subContext={`${completedStagesCount}/${runningExecution.stages.length}`}
                  showElapsed={false}
                  className="py-1.5 px-3 rounded-full text-[12px]"
                />
              </button>
            )}

            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-[#171717]/90 backdrop-blur-md border-apple p-1 pl-2">
              {projects.length > 0 && (
                <div className="relative hidden sm:block">
                  <select
                    aria-label="Select active career project"
                    value={activeProjectId || ''}
                    onChange={(e) => handleProjectSwitch(e.target.value)}
                    className="appearance-none h-8 pl-2.5 pr-7 rounded-full bg-[#F5F5F7] dark:bg-[#262626] text-[12px] font-medium text-neutral-900 dark:text-white max-w-[190px] truncate cursor-pointer outline-none transition-colors hover:bg-[#EBEBEF] dark:hover:bg-[#303030]"
                  >
                    {projects.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        className="bg-white dark:bg-[#171717] text-neutral-900 dark:text-white"
                      >
                        {p.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6E6E73] dark:text-white/60 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
              )}

              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Open command search"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[12px] text-[#6E6E73] dark:text-white/65 hover:text-neutral-900 dark:hover:text-white hover:bg-[#F5F5F7] dark:hover:bg-[#262626] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Search className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span className="hidden lg:inline font-mono-data text-[10.5px]">
                  ⌘K
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !soundOn;
                  uiSound.setEnabled(next);
                  setSoundOn(next);
                }}
                title={
                  soundOn ? 'Mute tactile UI sounds' : 'Enable tactile UI sounds'
                }
                aria-label={
                  soundOn ? 'Mute tactile UI sounds' : 'Enable tactile UI sounds'
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6E6E73] dark:text-white/65 hover:text-neutral-900 dark:hover:text-white hover:bg-[#F5F5F7] dark:hover:bg-[#262626] transition-colors cursor-pointer"
              >
                {soundOn ? (
                  <Volume2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" strokeWidth={1.8} />
                )}
              </button>

              <span
                aria-hidden="true"
                className="h-4 w-px bg-black/10 dark:bg-white/15"
              />

              <ThemeToggle size="sm" />
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-9 py-6 lg:py-8 pb-20 md:pb-12">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Mobile primary navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-14 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md border-t border-black/[0.08] dark:border-white/[0.08] grid grid-cols-4 z-30 no-print"
      >
        {[
          { label: 'Overview', to: '/workspace', icon: LayoutDashboard },
          { label: 'Projects', to: '/projects', icon: FolderKanban },
          { label: 'New', to: '/projects/new', icon: Plus },
          { label: 'Tracker', to: '/tracker', icon: Briefcase },
        ].map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${active
                ? 'text-[#F75001]'
                : 'text-[#6E6E73] dark:text-white/55'
                }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.85} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <CommandPalette />
    </div>
  );
}