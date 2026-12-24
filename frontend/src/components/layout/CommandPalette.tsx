import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Briefcase,
  ClipboardList,
  CornerDownLeft,
  FileText,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  Map as MapIcon,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { useProjectsQuery } from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { RARE_SPRING } from '../ui/RareMotion';

interface CommandItem {
  id: string;
  label: string;
  group: string;
  hint?: string;
  icon: React.ElementType;
  to: string;
}

export function CommandPalette() {
  const open = useWorkspaceStore((s) => s.commandOpen);
  const setOpen = useWorkspaceStore((s) => s.setCommandOpen);
  const currentProjectId = useWorkspaceStore((s) => s.currentProjectId);
  const { data: projects = [] } = useProjectsQuery(open);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const navigate = useNavigate();

  const activeId = currentProjectId || projects[0]?.id;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      { id: 'overview', label: 'Workspace Overview', group: 'Workspace', icon: LayoutDashboard, to: '/workspace' },
      { id: 'projects', label: 'Career Projects', group: 'Workspace', icon: FolderKanban, to: '/projects' },
      { id: 'new', label: 'New Career Analysis', group: 'Workspace', icon: Plus, to: '/projects/new' },
      { id: 'tracker', label: 'Application Tracker', group: 'Career Development', icon: Briefcase, to: '/tracker' },
      { id: 'activity', label: 'Agent Activity & Traces', group: 'System', icon: Activity, to: '/activity' },
      { id: 'settings', label: 'Workspace Settings', group: 'System', icon: Settings, to: '/settings' },
    ];

    if (activeId) {
      base.push(
        { id: 'analysis', label: 'Analysis Overview', group: 'Current Project', icon: Target, to: `/projects/${activeId}/analysis` },
        { id: 'evidence', label: 'Evidence Intelligence', group: 'Current Project', icon: GitBranch, to: `/projects/${activeId}/evidence` },
        { id: 'skills', label: 'Skill Gap Analysis', group: 'Current Project', icon: ShieldCheck, to: `/projects/${activeId}/skills` },
        { id: 'resume', label: 'Resume Studio', group: 'Current Project', icon: FileText, to: `/projects/${activeId}/resume` },
        { id: 'interview', label: 'Interview Preparation', group: 'Current Project', icon: ClipboardList, to: `/projects/${activeId}/interview` },
        { id: 'battlecard', label: 'Interview Battlecard', group: 'Current Project', icon: ClipboardList, to: `/projects/${activeId}/battlecard` },
        { id: 'roadmap', label: 'Learning Roadmap', group: 'Current Project', icon: MapIcon, to: `/projects/${activeId}/roadmap` },
        { id: 'mock', label: 'Mock Interview', group: 'Current Project', icon: MessageSquare, to: `/projects/${activeId}/mock-interview` }
      );
    }

    for (const p of projects) {
      base.push({
        id: `prj-${p.id}`,
        label: p.title,
        group: 'Switch Project',
        hint: p.status,
        icon: FolderKanban,
        to: `/projects/${p.id}`,
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
    );
  }, [activeId, projects, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const go = (item: CommandItem) => {
    setOpen(false);
    setQuery('');
    navigate(item.to);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4 no-print"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command menu"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4 }}
            transition={RARE_SPRING}
            className="w-full max-w-xl rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple overflow-hidden">
              <div className="flex items-center gap-3 px-4 h-13 border-b border-black/[0.06] dark:border-white/[0.07]">
                <Search
                  className="w-4 h-4 text-[#F75001] shrink-0"
                  strokeWidth={2}
                />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSelectedIndex((i) => Math.min(i + 1, items.length - 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSelectedIndex((i) => Math.max(i - 1, 0));
                    } else if (e.key === 'Enter' && items[selectedIndex]) {
                      e.preventDefault();
                      go(items[selectedIndex]);
                    }
                  }}
                  placeholder="Jump to workspace view, intelligence tool, or project..."
                  className="flex-1 text-[14px] text-neutral-900 dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] bg-transparent outline-none"
                />
                <span className="font-mono-data text-[10.5px] text-[#6E6E73] dark:text-white/60 bg-[#F5F5F7] dark:bg-[#262626] border-apple px-2 py-0.5 rounded-lg">
                  ESC
                </span>
              </div>

              <div className="max-h-[380px] overflow-y-auto p-2 space-y-0.5">
                {items.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-[#6E6E73] dark:text-white/55">
                    No matching workspace routes or projects.
                  </p>
                ) : (
                  items.map((item, idx) => {
                    const Icon = item.icon;
                    const selected = idx === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => go(item)}
                        className="relative w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-left cursor-pointer transition-colors"
                      >
                        {selected && (
                          <motion.span
                            layoutId="cmd-active-row"
                            transition={RARE_SPRING}
                            className="absolute inset-0 bg-[#F75001]/12 dark:bg-[#F75001]/18 border border-[#F75001]/35 rounded-2xl"
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 transition-colors ${
                              selected
                                ? 'text-[#F75001]'
                                : 'text-[#6E6E73] dark:text-white/55'
                            }`}
                            strokeWidth={1.85}
                          />
                          <span
                            className={`text-[13.5px] font-medium truncate transition-colors ${
                              selected
                                ? 'text-neutral-900 dark:text-white'
                                : 'text-[#171717] dark:text-white/80'
                            }`}
                          >
                            {item.label}
                          </span>
                        </span>
                        <span className="relative z-10 flex items-center gap-2 text-[11.5px] font-mono-data shrink-0 ml-3">
                          <span
                            className={
                              selected
                                ? 'text-[#F75001]'
                                : 'text-[#86868B] dark:text-[#737373]'
                            }
                          >
                            {item.hint
                              ? `${item.group} · ${item.hint}`
                              : item.group}
                          </span>
                          {selected && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-[#F75001]" />
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
