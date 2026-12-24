import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

export interface HookSidebarItem {
  id: string;
  label: string;
  to?: string;
  icon?: React.ElementType;
  badge?: string | number;
  disabled?: boolean;
}

export interface HookSidebarProps {
  items: HookSidebarItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  label?: string;
  collapsed?: boolean;
  className?: string;
}

const HOOK_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.75,
};

export function HookSidebar({
  items,
  activeId,
  onSelect,
  label,
  collapsed = false,
  className = '',
}: HookSidebarProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [activeY, setActiveY] = useState<number | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [hoverY, setHoverY] = useState<number | null>(null);

  const measureItemY = useCallback((id: string | null): number | null => {
    if (!id) return null;
    const el = itemRefs.current[id];
    const container = listRef.current;
    if (!el || !container) return null;
    const elRect = el.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    return elRect.top - containerRect.top + elRect.height / 2;
  }, []);

  useLayoutEffect(() => {
    if (collapsed) return;
    const update = () => {
      setActiveY(measureItemY(activeId));
      setHoverY(hoverId ? measureItemY(hoverId) : null);
    };
    update();

    const container = listRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(container);
    return () => ro.disconnect();
  }, [activeId, hoverId, items, collapsed, measureItemY]);

  const handleItemClick = (e: React.MouseEvent, item: HookSidebarItem) => {
    if (item.disabled) {
      e.preventDefault();
      return;
    }
    if (onSelect) {
      e.preventDefault();
      onSelect(item.id);
    }
  };

  return (
    <nav aria-label={label ?? 'Workspace navigation'} className={`w-full select-none ${className}`}>
      {label && !collapsed && (
        <div className="px-2 pb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#86868B] dark:text-[#737373]">
          {label}
        </div>
      )}

      <div
        ref={listRef}
        className={`relative flex flex-col gap-1 ${collapsed ? 'items-center' : 'pl-6'}`}
        onMouseLeave={() => {
          setHoverId(null);
          setHoverY(null);
        }}
      >
        {!collapsed && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 bottom-0 w-6 overflow-visible"
          >
            <div
              className="absolute left-[9px] top-2 bottom-2 w-px border-l border-dashed border-black/10 dark:border-white/10"
            />
            {hoverY !== null && hoverId !== activeId && (
              <motion.div
                initial={false}
                animate={{ height: Math.max(12, hoverY) }}
                transition={HOOK_SPRING}
                className="absolute left-[9px] top-0 w-4 overflow-visible"
              >
                <div className="absolute left-0 top-0 bottom-[6px] w-px border-l border-dashed border-[#F75001]/40" />
                <div
                  className="absolute left-0 bottom-0 w-3.5 h-[7px] rounded-bl-[6px] border-l border-b border-dashed border-[#F75001]/40"
                />
                <span className="absolute -right-[1px] -bottom-[2px] h-1.5 w-1.5 rounded-full bg-[#F75001]/45" />
              </motion.div>
            )}
            {activeY !== null && (
              <motion.div
                initial={false}
                animate={{ height: Math.max(12, activeY) }}
                transition={HOOK_SPRING}
                className="absolute left-[9px] top-0 w-4 overflow-visible"
              >
                <div className="absolute left-0 top-0 bottom-[6px] w-px border-l-[1.5px] border-dashed border-[#F75001]" />
                <div
                  className="absolute left-0 bottom-0 w-3.5 h-[7px] rounded-bl-[6px] border-l-[1.5px] border-b-[1.5px] border-dashed border-[#F75001]"
                />
                <span className="absolute -right-[2px] -bottom-[2.5px] h-2 w-2 rounded-full bg-[#F75001] shadow-[0_0_8px_rgba(247,80,1,0.7)]" />
              </motion.div>
            )}
          </div>
        )}

        {items.map((item) => {
          const isActive = item.id === activeId;
          const Icon = item.icon;
          const sharedClasses = collapsed
            ? `relative flex h-10 w-10 items-center justify-center rounded-2xl transition-colors duration-150 ${item.disabled
              ? 'opacity-40 cursor-not-allowed'
              : isActive
                ? 'bg-[#F75001]/12 text-[#F75001] dark:bg-[#F75001]/15'
                : 'text-[#6E6E73] dark:text-[#A1A1A1] hover:bg-[#EBEBEF] dark:hover:bg-[#262626] hover:text-[#171717] dark:hover:text-white cursor-pointer'
            }`
            : `group relative flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 ${item.disabled
              ? 'opacity-40 cursor-not-allowed'
              : isActive
                ? 'bg-white dark:bg-[#171717] text-[#171717] dark:text-white border-apple'
                : 'text-[#6E6E73] dark:text-white/60 hover:text-[#171717] dark:hover:text-white hover:bg-[#EBEBEF]/70 dark:hover:bg-[#262626]/70 cursor-pointer'
            }`;

          const content = collapsed ? (
            <>
              {isActive && (
                <motion.span
                  layoutId="rare-hook-collapsed-dot"
                  transition={HOOK_SPRING}
                  className="absolute -left-1.5 h-4 w-1 rounded-full bg-[#F75001]"
                />
              )}
              {Icon ? (
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
              ) : (
                <span className="text-xs font-semibold">{item.label.slice(0, 1)}</span>
              )}
            </>
          ) : (
            <>
              <span className="flex items-center gap-2.5 min-w-0">
                {Icon && (
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${isActive
                        ? 'text-[#F75001]'
                        : 'text-[#86868B] dark:text-[#737373] group-hover:text-[#171717] dark:group-hover:text-white'
                      }`}
                    strokeWidth={1.8}
                  />
                )}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`font-mono-data text-[11px] shrink-0 ${isActive
                      ? 'text-[#F75001]'
                      : 'text-[#86868B] dark:text-[#737373]'
                    }`}
                >
                  [{item.badge}]
                </span>
              )}
            </>
          );

          if (item.to && !onSelect) {
            return (
              <a
                key={item.id}
                ref={(el) => {
                  itemRefs.current[item.id] = el;
                }}
                href={item.disabled ? undefined : item.to}
                title={collapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                aria-disabled={item.disabled || undefined}
                onMouseEnter={() => {
                  if (!item.disabled) {
                    setHoverId(item.id);
                    setHoverY(measureItemY(item.id));
                  }
                }}
                onClick={(e) => handleItemClick(e, item)}
                className={sharedClasses}
              >
                {content}
              </a>
            );
          }

          return (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              type="button"
              disabled={item.disabled}
              title={collapsed ? item.label : undefined}
              aria-current={isActive ? 'page' : undefined}
              onMouseEnter={() => {
                if (!item.disabled) {
                  setHoverId(item.id);
                  setHoverY(measureItemY(item.id));
                }
              }}
              onClick={(e) => handleItemClick(e, item)}
              className={sharedClasses}
            >
              {content}
            </button>
          );
        })}
      </div>
    </nav>
  );
}