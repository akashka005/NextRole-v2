import React from 'react';
import { motion } from 'motion/react';

export interface TaskListItem {
  id: string;
  label: string;
  description?: string;
  completed: boolean;
  tag?: string;
}

export interface TaskListProps {
  items: TaskListItem[];
  onToggle: (id: string, completed: boolean) => void;
  className?: string;
}

const CHECK_SPRING = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 30,
};

export function TaskList({ items, onToggle, className = '' }: TaskListProps) {
  return (
    <ul className={`flex flex-col gap-2 ${className}`}>
      {items.map((item) => (
        <motion.li key={item.id} layout>
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            onClick={() => onToggle(item.id, !item.completed)}
            aria-pressed={item.completed}
            className={`group flex w-full items-start gap-3 rounded-2xl px-4 py-3 text-left transition-colors cursor-pointer border-apple ${item.completed
                ? 'bg-[#F5F5F7]/70 dark:bg-[#121212]'
                : 'bg-white dark:bg-[#171717] hover:bg-[#F5F5F7] dark:hover:bg-[#1F1F1F]'
              }`}
          >
            <motion.span
              animate={{
                backgroundColor: item.completed ? '#F75001' : 'rgba(0,0,0,0)',
                borderColor: item.completed ? '#F75001' : 'rgba(134,134,139,0.45)',
                scale: item.completed ? [1, 1.12, 1] : 1,
              }}
              transition={CHECK_SPRING}
              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[7px] border-[1.5px]"
            >
              <svg
                viewBox="0 0 14 14"
                fill="none"
                className="h-3 w-3 text-white"
                aria-hidden="true"
              >
                <motion.path
                  d="M2.5 7.3L5.6 10.4L11.5 3.8"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={false}
                  animate={{
                    pathLength: item.completed ? 1 : 0,
                    opacity: item.completed ? 1 : 0,
                  }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
            </motion.span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="relative inline-block max-w-full">
                  <span
                    className={`text-[13.5px] font-medium transition-colors duration-200 ${item.completed
                        ? 'text-[#86868B] dark:text-[#737373]'
                        : 'text-[#171717] dark:text-white'
                      }`}
                  >
                    {item.label}
                  </span>
                  <motion.span
                    aria-hidden="true"
                    initial={false}
                    animate={{ scaleX: item.completed ? 1 : 0 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: '0% 50%' }}
                    className="pointer-events-none absolute left-0 right-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-[#86868B] dark:bg-[#737373]"
                  />
                </span>

                {item.tag && (
                  <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373] shrink-0">
                    [{item.tag}]
                  </span>
                )}
              </div>

              {item.description && (
                <p
                  className={`mt-0.5 text-[12.5px] leading-snug transition-colors duration-200 ${item.completed
                      ? 'text-[#86868B]/80 dark:text-[#737373]/80'
                      : 'text-[#6E6E73] dark:text-white/60'
                    }`}
                >
                  {item.description}
                </p>
              )}
            </div>
          </motion.button>
        </motion.li>
      ))}
    </ul>
  );
}