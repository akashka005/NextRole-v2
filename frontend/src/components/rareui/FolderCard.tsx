import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';

export interface FolderCardSheet {
  title: string;
  subtitle?: string;
  badge?: string;
}

export interface FolderCardProps {
  title: string;
  subtitle?: string;
  count?: number;
  sheets?: FolderCardSheet[];
  accentColor?: string;
  onClick?: () => void;
  className?: string;
}

const DEFAULT_SHEETS: FolderCardSheet[] = [
  { title: 'Evidence Ledger', subtitle: 'Verified claims', badge: '01' },
  { title: 'Skill Gap Matrix', subtitle: 'Role alignment', badge: '02' },
  { title: 'Tailored Resume', subtitle: 'ATS ready', badge: '03' },
];

const FOLDER_SPRING = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 26,
  mass: 0.8,
};
export function FolderCard({
  title,
  subtitle,
  count,
  sheets = DEFAULT_SHEETS,
  accentColor = '#F75001',
  onClick,
  className = '',
}: FolderCardProps) {
  const [hovered, setHovered] = useState(false);
  const displaySheets = sheets.slice(0, 3);

  const fanTransforms = [
    { x: -20, y: -24, rotate: -9 },
    { x: 0, y: -34, rotate: 0 },
    { x: 20, y: -22, rotate: 9 },
  ];

  const restTransforms = [
    { x: -6, y: -4, rotate: -2 },
    { x: 0, y: -7, rotate: 0 },
    { x: 6, y: -3, rotate: 2 },
  ];

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group relative pt-10 select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{ perspective: 900 }}
    >
      <div className="relative h-44 w-full rounded-[28px] bg-[#EBEBEF] dark:bg-[#171717] border-apple">
        <div
          className="absolute -top-3.5 left-6 h-5 w-20 rounded-t-xl"
          style={{ backgroundColor: accentColor }}
        />
        <div className="pointer-events-none absolute inset-x-4 top-2 h-28">
          {displaySheets.map((sheet, idx) => {
            const target = hovered ? fanTransforms[idx] : restTransforms[idx];
            return (
              <motion.div
                key={`${sheet.title}-${idx}`}
                initial={false}
                animate={target}
                transition={FOLDER_SPRING}
                style={{ zIndex: idx + 1 }}
                className="absolute inset-x-2 top-0 h-24 rounded-2xl bg-white dark:bg-[#242424] border-apple px-3.5 py-2.5 shadow-[0_8px_20px_-10px_rgba(0,0,0,0.28)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[#171717] dark:text-white truncate">
                    {sheet.title}
                  </span>
                  {sheet.badge && (
                    <span className="font-mono-data text-[10px] text-[#F75001]">
                      [{sheet.badge}]
                    </span>
                  )}
                </div>
                {sheet.subtitle && (
                  <p className="mt-0.5 text-[10.5px] text-[#6E6E73] dark:text-white/55 truncate">
                    {sheet.subtitle}
                  </p>
                )}
                <div className="mt-2.5 space-y-1.5">
                  <div className="h-1.5 w-3/4 rounded-full bg-black/8 dark:bg-white/10" />
                  <div className="h-1.5 w-1/2 rounded-full bg-black/5 dark:bg-white/7" />
                </div>
              </motion.div>
            );
          })}
        </div>
        <motion.div
          initial={false}
          animate={{
            rotateX: hovered ? -12 : 0,
            y: hovered ? 2 : 0,
          }}
          transition={FOLDER_SPRING}
          style={{ transformOrigin: 'bottom center', zIndex: 10 }}
          className="absolute inset-x-0 bottom-0 h-32 rounded-[26px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-5 flex flex-col justify-between shadow-[0_-6px_20px_-12px_rgba(0,0,0,0.35)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-runde text-[16px] font-bold tracking-tight text-[#171717] dark:text-white truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="mt-0.5 text-[12.5px] text-[#6E6E73] dark:text-white/60 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-[#F75001] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              strokeWidth={2}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="h-1.5 w-8 rounded-full" style={{ backgroundColor: accentColor }} />
            {count !== undefined && (
              <span className="font-mono-data text-[12px] font-medium text-[#F75001]">
                [{count}]
              </span>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}