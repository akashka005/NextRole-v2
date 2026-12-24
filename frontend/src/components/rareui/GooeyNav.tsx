import React, { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

export interface GooeyNavItem<T extends string> {
  value: NoInfer<T>;
  label: string;
  icon?: React.ElementType;
  count?: number;
}

export interface GooeyNavProps<T extends string> {
  items: ReadonlyArray<GooeyNavItem<T>>;
  value: T;
  onChange: (next: NoInfer<T>) => void;
  size?: 'sm' | 'md';
  className?: string;
}

const GOOEY_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 28,
  mass: 0.72,
};
export function GooeyNav<T extends string>({
  items,
  value,
  onChange,
  size = 'md',
  className = '',
}: GooeyNavProps<T>) {
  const rawId = useId();
  const filterId = `rare-gooey-${rawId.replace(/:/g, '')}`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillRect, setPillRect] = useState<{ left: number; width: number } | null>(null);

  const measureActive = useCallback(() => {
    const activeBtn = buttonRefs.current[value];
    const container = containerRef.current;
    if (!activeBtn || !container) return;
    const btnBox = activeBtn.getBoundingClientRect();
    const containerBox = container.getBoundingClientRect();
    setPillRect({
      left: btnBox.left - containerBox.left,
      width: btnBox.width,
    });
  }, [value]);

  useLayoutEffect(() => {
    measureActive();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measureActive);
    ro.observe(container);
    return () => ro.disconnect();
  }, [measureActive, items, size]);

  const heightCls = size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-10 px-4 text-[13px]';

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex items-center p-1 rounded-full bg-[#EBEBEF] dark:bg-[#171717] border-apple select-none ${className}`}
    >
      <svg aria-hidden="true" className="absolute w-0 h-0 pointer-events-none">
        <defs>
          <filter id={filterId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div
        aria-hidden="true"
        style={{ filter: `url(#${filterId})` }}
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
      >
        {pillRect && (
          <motion.div
            initial={false}
            animate={{
              x: pillRect.left,
              width: pillRect.width,
            }}
            transition={GOOEY_SPRING}
            className="absolute top-1 bottom-1 left-0 rounded-full bg-[#F75001]"
          />
        )}
      </div>
      <div className="relative z-10 inline-flex items-center gap-0.5">
        {items.map((item) => {
          const isActive = item.value === value;
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              ref={(el) => {
                buttonRefs.current[item.value] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(item.value)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${heightCls} ${isActive
                ? 'text-white'
                : 'text-[#6E6E73] dark:text-white/60 hover:text-[#171717] dark:hover:text-white'
                }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />}
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span
                  className={`font-mono-data text-[11px] ${isActive ? 'text-white/85' : 'text-[#86868B] dark:text-[#737373]'
                    }`}
                >
                  [{item.count}]
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}