import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, Loader2, X, AlertTriangle } from 'lucide-react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { uiSound } from '../../lib/sound';
import { RARE_EASE, RARE_SPRING } from './RareMotion';

export type SemanticTone = 'neutral' | 'success' | 'warning' | 'error' | 'info';

const TONE_STYLES: Record<SemanticTone, { fg: string; bg: string; Icon: React.ElementType }> = {
  success: {
    fg: 'text-[#1E7E4B] dark:text-emerald-400',
    bg: 'bg-[#EAF6EF] dark:bg-emerald-500/15',
    Icon: CheckCircle2,
  },
  warning: {
    fg: 'text-[#A16207] dark:text-amber-400',
    bg: 'bg-[#FEF6E7] dark:bg-amber-500/15',
    Icon: AlertTriangle,
  },
  error: {
    fg: 'text-[#D92D20] dark:text-[#FF5B52]',
    bg: 'bg-[#FEECEB] dark:bg-[#FF3B30]/15',
    Icon: AlertCircle,
  },
  info: {
    fg: 'text-[#2563EB] dark:text-blue-400',
    bg: 'bg-[#EEF4FF] dark:bg-blue-500/15',
    Icon: Info,
  },
  neutral: {
    fg: 'text-[#6E6E73] dark:text-[#A1A1A1]',
    bg: 'bg-[#EBEBEF] dark:bg-white/10',
    Icon: Info,
  },
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  onClick,
  ...props
}: ButtonProps) {
  const base =
    'group inline-flex items-center justify-center gap-2 font-medium rounded-2xl transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100';
  const variants = {
    primary:
      'bg-[#F75001] hover:bg-[#e04800] text-white shadow-[0_1px_2px_rgba(247,80,1,0.35),inset_0_1px_0_rgba(255,255,255,0.25)]',
    secondary:
      'bg-white dark:bg-[#171717] hover:bg-[#F5F5F7] dark:hover:bg-[#262626] text-neutral-900 dark:text-white border-apple',
    ghost:
      'bg-transparent text-[#6E6E73] dark:text-white/65 hover:text-[#171717] dark:hover:text-white hover:bg-[#EBEBEF] dark:hover:bg-[#262626] border border-transparent',
    danger:
      'bg-[#FF3B30] hover:bg-[#E03127] text-white shadow-[0_1px_2px_rgba(255,59,48,0.35),inset_0_1px_0_rgba(255,255,255,0.2)]',
  };
  const sizes = {
    sm: 'h-8 px-3.5 text-[12px]',
    md: 'h-10 px-4.5 text-[13.5px]',
    lg: 'h-11 px-5.5 text-[14px]',
  };

  return (
    <button
      disabled={disabled || loading}
      onClick={(e) => {
        if (!disabled && !loading) uiSound.click();
        onClick?.(e);
      }}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

export function StatusText({
  tone = 'neutral',
  label,
  showIcon = true,
  subtleSurface = false,
  className = '',
}: {
  tone?: SemanticTone;
  label: string;
  showIcon?: boolean;
  subtleSurface?: boolean;
  className?: string;
}) {
  const { fg, bg, Icon } = TONE_STYLES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 ${fg} ${
        subtleSurface ? `${bg} px-2.5 py-0.5 rounded-full` : ''
      } ${className}`}
    >
      {showIcon && <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />}
      <span>{label}</span>
    </span>
  );
}

export function PageHeader({
  kicker,
  title,
  description,
  editorialTitle = false,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  editorialTitle?: boolean;
  actions?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: RARE_EASE }}
      className="flex flex-col gap-4 pb-6 mb-8 border-b border-black/[0.06] dark:border-white/[0.07] md:flex-row md:items-end md:justify-between"
    >
      <div className="max-w-2xl space-y-1.5">
        {kicker && (
          <p className="font-mono-data text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#F75001]">
            {kicker}
          </p>
        )}
        <h1
          className={
            editorialTitle
              ? 'font-runde text-[34px] md:text-[42px] leading-[1.08] font-bold tracking-[-0.03em] text-[#171717] dark:text-white'
              : 'font-runde text-[26px] md:text-[32px] leading-[1.16] font-bold tracking-[-0.025em] text-[#171717] dark:text-white'
          }
        >
          {title}
        </h1>
        {description && (
          <p className="text-[14.5px] text-[#6E6E73] dark:text-white/60 leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
    </motion.div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: RARE_EASE }}
      className="max-w-xl mx-auto my-8 rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2"
    >
      <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple px-8 py-14 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] dark:bg-[#262626] border-apple text-[#F75001] flex items-center justify-center mx-auto mb-4">
          <Icon className="w-5 h-5" strokeWidth={1.8} />
        </div>
        <h2 className="font-runde text-[18px] font-bold tracking-[-0.015em] text-[#171717] dark:text-white mb-2">
          {title}
        </h2>
        <p className="text-[14px] text-[#6E6E73] dark:text-white/60 leading-relaxed mb-6">
          {description}
        </p>
        {action && <div className="flex justify-center">{action}</div>}
      </div>
    </motion.div>
  );
}

export function ErrorState({
  title = 'Unable to load this section',
  message,
  traceId,
  onRetry,
}: {
  title?: string;
  message: string;
  traceId?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-2 max-w-2xl">
      <div className="bg-white dark:bg-[#171717] border-apple rounded-[22px] p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#FF3B30] shrink-0 mt-0.5" strokeWidth={1.8} />
          <div className="space-y-2 flex-1">
            <h3 className="font-runde text-[15px] font-bold text-[#171717] dark:text-white">
              {title}
            </h3>
            <p className="text-[14px] text-[#6E6E73] dark:text-white/60">{message}</p>
            {traceId && (
              <p className="font-mono-data text-[12px] text-[#86868B] dark:text-[#737373]">
                Reference trace: {traceId}
              </p>
            )}
            {onRetry && (
              <div className="pt-2">
                <Button variant="secondary" size="sm" onClick={onRetry}>
                  Retry request
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading workspace content">
      <div className="space-y-2.5 pb-6 border-b border-black/[0.06] dark:border-white/[0.07]">
        <div className="h-3 w-28 bg-[#EBEBEF] dark:bg-[#262626] rounded-full" />
        <div className="h-8 w-80 bg-[#EBEBEF] dark:bg-[#262626] rounded-xl" />
        <div className="h-4 w-96 bg-[#F5F5F7] dark:bg-[#171717] rounded-lg" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px]"
          />
        ))}
      </div>
      <div className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] divide-y divide-black/[0.06] dark:divide-white/[0.07] overflow-hidden">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-14 px-6 flex items-center justify-between">
            <div className="h-4 w-64 bg-[#EBEBEF] dark:bg-[#262626] rounded-lg" />
            <div className="h-4 w-24 bg-[#EBEBEF] dark:bg-[#262626] rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DialogModal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={RARE_SPRING}
            className="w-full max-w-lg rounded-[28px] bg-[#F5F5F7] dark:bg-[#121212] border-apple p-2 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rounded-[22px] bg-white dark:bg-[#171717] border-apple overflow-hidden">
              <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.07]">
                <div>
                  <h2
                    id="modal-title"
                    className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white"
                  >
                    {title}
                  </h2>
                  {description && (
                    <p className="text-[13px] text-[#6E6E73] dark:text-white/60 mt-1">
                      {description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="p-1.5 rounded-xl text-[#6E6E73] dark:text-white/60 hover:text-[#171717] dark:hover:text-white hover:bg-[#EBEBEF] dark:hover:bg-[#262626] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-6 py-5 max-h-[70vh] overflow-y-auto">{children}</div>
              {footer && (
                <div className="px-6 py-4 bg-[#F5F5F7] dark:bg-[#121212] border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-end gap-2.5">
                  {footer}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ToastHost() {
  const toasts = useWorkspaceStore((s) => s.toasts);
  const dismiss = useWorkspaceStore((s) => s.dismissToast);

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full no-print pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => {
          const tone = t.tone ?? 'neutral';
          const style = TONE_STYLES[tone];
          const Icon = style.Icon;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={RARE_SPRING}
              className="pointer-events-auto bg-white dark:bg-[#171717] border-apple rounded-2xl px-4 py-3 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.35)] flex items-start gap-3"
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.fg}`} strokeWidth={1.85} />
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium text-[#171717] dark:text-white">{t.title}</p>
                {t.description && (
                  <p className="text-[12px] text-[#6E6E73] dark:text-white/60 mt-0.5">
                    {t.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="text-[#86868B] dark:text-[#737373] hover:text-[#171717] dark:hover:text-white p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(ms?: number): string {
  if (ms === undefined) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatRelativeDate(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
