import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Pause, Play, RotateCcw } from 'lucide-react';

export interface StepPlayerProps {
  steps: number;
  value: number;
  onValueChange: (next: number) => void;
  autoPlayMs?: number;
  className?: string;
}

const STEP_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
};

export function StepPlayer({
  steps,
  value,
  onValueChange,
  autoPlayMs = 4000,
  className = '',
}: StepPlayerProps) {
  const safeSteps = Math.max(1, steps);
  const clampedValue = Math.max(0, Math.min(safeSteps - 1, value));
  const [isPlaying, setIsPlaying] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setTimeout(() => {
      if (clampedValue < safeSteps - 1) {
        onValueChange(clampedValue + 1);
      } else {
        setIsPlaying(false);
        setFinished(true);
      }
    }, autoPlayMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, clampedValue, safeSteps, autoPlayMs, onValueChange]);

  const handleTogglePlay = () => {
    if (finished || (!isPlaying && clampedValue >= safeSteps - 1)) {
      setFinished(false);
      onValueChange(0);
      setIsPlaying(true);
      return;
    }
    setFinished(false);
    setIsPlaying((prev) => !prev);
  };

  const handleSelectStep = (idx: number) => {
    setFinished(false);
    onValueChange(idx);
  };

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        role="tablist"
        aria-label="Step progress"
        className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-[#F5F5F7] dark:bg-[#171717] border-apple"
      >
        {Array.from({ length: safeSteps }).map((_, idx) => {
          const isActive = idx === clampedValue;
          return (
            <motion.button
              key={idx}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`Go to step ${idx + 1} of ${safeSteps}`}
              onClick={() => handleSelectStep(idx)}
              animate={{ width: isActive ? 36 : 8 }}
              transition={STEP_SPRING}
              className={`relative h-2 rounded-full overflow-hidden cursor-pointer transition-colors ${isActive
                  ? 'bg-black/15 dark:bg-white/20'
                  : 'bg-black/20 dark:bg-white/25 hover:bg-black/35 dark:hover:bg-white/45'
                }`}
            >
              {isActive && (
                <motion.span
                  key={`${clampedValue}-${isPlaying ? 'play' : 'pause'}`}
                  initial={{ scaleX: isPlaying ? 0 : 1 }}
                  animate={{ scaleX: 1 }}
                  transition={
                    isPlaying
                      ? { duration: autoPlayMs / 1000, ease: 'linear' }
                      : { duration: 0.2 }
                  }
                  style={{ transformOrigin: '0% 50%' }}
                  className="absolute inset-0 rounded-full bg-[#F75001]"
                />
              )}
            </motion.button>
          );
        })}
      </div>
      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        onClick={handleTogglePlay}
        aria-label={finished ? 'Replay steps' : isPlaying ? 'Pause steps' : 'Play steps'}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F5F7] dark:bg-[#171717] hover:bg-[#EBEBEF] dark:hover:bg-[#262626] text-[#171717] dark:text-white border-apple cursor-pointer transition-colors"
      >
        {finished ? (
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
        ) : isPlaying ? (
          <Pause className="h-3.5 w-3.5 fill-current" strokeWidth={2} />
        ) : (
          <Play className="h-3.5 w-3.5 fill-current translate-x-[0.5px]" strokeWidth={2} />
        )}
      </motion.button>
    </div>
  );
}