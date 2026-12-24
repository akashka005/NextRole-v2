import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  PenLine,
  ScanSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export type InlineAIState =
  | 'thinking'
  | 'analyzing'
  | 'verifying'
  | 'writing'
  | 'done'
  | 'error';

export interface InlineAIStatusProps {
  status: InlineAIState;
  label?: string;
  subContext?: string;
  showElapsed?: boolean;
  className?: string;
}

const DEFAULT_LABELS: Record<InlineAIState, string> = {
  thinking: 'Thinking...',
  analyzing: 'Analyzing evidence...',
  verifying: 'Verifying claims...',
  writing: 'Writing response...',
  done: 'Complete',
  error: 'Unable to complete',
};

const STATE_ICONS: Record<InlineAIState, React.ElementType> = {
  thinking: Sparkles,
  analyzing: ScanSearch,
  verifying: ShieldCheck,
  writing: PenLine,
  done: CheckCircle2,
  error: AlertCircle,
};

function isActiveState(status: InlineAIState): boolean {
  return (
    status === 'thinking' ||
    status === 'analyzing' ||
    status === 'verifying' ||
    status === 'writing'
  );
}

export function InlineAIStatus({
  status,
  label,
  subContext,
  showElapsed = true,
  className = '',
}: InlineAIStatusProps) {
  const active = isActiveState(status);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!active) return;
    const startedAt = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [active]);

  const Icon = STATE_ICONS[status];
  const displayLabel = label ?? DEFAULT_LABELS[status];
  const elapsedFormatted = `${(elapsedMs / 1000).toFixed(1)}s`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#171717] border-apple px-3.5 py-2 text-[13px] ${className}`}
    >
      <span className="relative inline-flex h-5 w-5 items-center justify-center shrink-0">
        {active && (
          <motion.span
            animate={{ scale: [1, 1.45, 1], opacity: [0.45, 0, 0.45] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full bg-[#F75001]/35"
          />
        )}
        <motion.span
          animate={active ? { rotate: [0, 8, -8, 0] } : undefined}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="relative inline-flex items-center justify-center"
        >
          <Icon
            className={`h-4 w-4 ${status === 'done'
                ? 'text-emerald-600 dark:text-emerald-400'
                : status === 'error'
                  ? 'text-[#FF3B30]'
                  : 'text-[#F75001]'
              }`}
            strokeWidth={1.9}
          />
        </motion.span>
      </span>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
        <span
          className={`font-medium leading-tight ${active
              ? 'rare-shimmer-text'
              : status === 'error'
                ? 'text-[#FF3B30]'
                : 'text-[#171717] dark:text-white'
            }`}
        >
          {displayLabel}
        </span>

        {subContext && (
          <span className="text-[12px] text-[#6E6E73] dark:text-white/55 truncate">
            {subContext}
          </span>
        )}
      </div>

      {showElapsed && (active || elapsedMs > 0) && (
        <span className="ml-auto pl-2 font-mono-data text-[11px] text-[#86868B] dark:text-[#737373] shrink-0">
          {elapsedFormatted}
        </span>
      )}
    </div>
  );
}