import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Trash2 } from 'lucide-react';

export interface DeleteButtonProps {
  onConfirm: () => void;
  label?: string;
  holdingLabel?: string;
  confirmedLabel?: string;
  holdDurationMs?: number;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function DeleteButton({
  onConfirm,
  label = 'Hold to delete',
  holdingLabel = 'Keep holding...',
  confirmedLabel = 'Deleted',
  holdDurationMs = 1100,
  disabled = false,
  size = 'md',
  className = '',
}: DeleteButtonProps) {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const resetTimerRef = useRef<number | null>(null);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsHolding(false);
    setProgress(0);
  }, []);

  const startHold = useCallback(() => {
    if (disabled || confirmed || isHolding) return;
    setIsHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / holdDurationMs);
      setProgress(pct);
      if (pct >= 1) {
        rafRef.current = null;
        setIsHolding(false);
        setConfirmed(true);
        onConfirm();
        resetTimerRef.current = window.setTimeout(() => {
          setConfirmed(false);
          setProgress(0);
        }, 1600);
        return;
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [disabled, confirmed, isHolding, holdDurationMs, onConfirm]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const sizeCls = size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-10 px-4 text-[13.5px]';

  return (
    <motion.button
      type="button"
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          cancelHold();
        }
      }}
      aria-label={label}
      className={`relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-2xl font-medium select-none cursor-pointer transition-colors border-apple bg-white dark:bg-[#171717] text-[#FF3B30] hover:bg-[#FFF5F5] dark:hover:bg-[#231515] disabled:opacity-45 disabled:cursor-not-allowed ${sizeCls} ${className}`}
    >
      <span
        aria-hidden="true"
        style={{
          transform: `scaleX(${confirmed ? 1 : progress})`,
          transformOrigin: '0% 50%',
        }}
        className="pointer-events-none absolute inset-0 bg-[#FF3B30] transition-opacity duration-150"
      />
      <span
        className={`relative z-10 inline-flex items-center gap-2 transition-colors duration-100 ${confirmed || progress > 0.48 ? 'text-white' : 'text-[#FF3B30]'
          }`}
      >
        {confirmed ? (
          <Check className="h-4 w-4 shrink-0" strokeWidth={2.2} />
        ) : (
          <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.85} />
        )}
        <span>
          {confirmed ? confirmedLabel : isHolding ? holdingLabel : label}
        </span>
      </span>
    </motion.button>
  );
}