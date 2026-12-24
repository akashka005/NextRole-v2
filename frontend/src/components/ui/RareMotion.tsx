import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
} from 'motion/react';
import { uiSound } from '../../lib/sound';

export const RARE_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.75,
};

export const BENCHO_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 34,
  mass: 0.65,
};

export const RARE_EASE = [0.16, 1, 0.3, 1] as const;
export function FluidOrb({
  size = 44,
  active = true,
  className = '',
}: {
  size?: number;
  active?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <motion.span
        animate={
          active
            ? { scale: [1, 1.14, 1], opacity: [0.22, 0.42, 0.22] }
            : { scale: 1, opacity: 0.14 }
        }
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-0 rounded-full bg-radial from-[#171717]/25 via-[#171717]/8 to-transparent blur-[4px]"
      />
      <motion.span
        animate={active ? { rotate: 360 } : undefined}
        transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
        className="absolute inset-[3px] rounded-full border border-[#171717]/15"
        style={{
          background:
            'conic-gradient(from 0deg, rgba(23,23,23,0.16), rgba(23,23,23,0.02) 45%, rgba(23,23,23,0.18) 75%, rgba(23,23,23,0.02))',
        }}
      />
      <motion.span
        animate={active ? { scale: [0.96, 1.03, 0.96] } : undefined}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        className="relative rounded-full shadow-[inset_0_2px_4px_rgba(255,255,255,0.55),0_2px_8px_rgba(23,23,23,0.22)]"
        style={{
          width: size * 0.56,
          height: size * 0.56,
          background:
            'radial-gradient(circle at 32% 28%, #52524E 0%, #1C1C1B 58%, #0C0C0B 100%)',
        }}
      />
    </div>
  );
}
export function MagneticWrapper({
  children,
  strength = 0.18,
  className = '',
}: {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, BENCHO_SPRING);
  const y = useSpring(rawY, BENCHO_SPRING);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    rawX.set(dx * strength);
    rawY.set(dy * strength);
  };

  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      style={{ x, y }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`inline-flex ${className}`}
    >
      {children}
    </motion.div>
  );
}
export function LiquidToggle({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        uiSound.tick();
        onChange(!checked);
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${checked
          ? 'bg-[#F75001] shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]'
          : 'bg-[#DFDFDA] dark:bg-[#262626] shadow-[inset_0_1px_2px_rgba(23,23,23,0.12)]'
        }`}
    >
      <motion.span
        layout
        transition={BENCHO_SPRING}
        className={`block h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(23,23,23,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] ${checked ? 'ml-auto' : 'mr-auto'
          }`}
      />
    </button>
  );
}
export function PrecisionGauge({
  value,
  max = 100,
  size = 112,
  strokeWidth = 7,
  label,
  sublabel,
}: {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
}) {
  const clamped = Math.max(0, Math.min(max, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = clamped / max;
  const dashOffset = circumference * (1 - ratio);

  const strokeColor =
    clamped >= 75 ? '#256B46' : clamped >= 50 ? '#926316' : '#B43B36';

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-[#EBEBEF] dark:stroke-white/10"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.85, ease: RARE_EASE }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <RollingNumber
            value={clamped}
            className="text-[24px] font-semibold tracking-[-0.03em] text-[#171717] dark:text-white"
          />
          {sublabel && (
            <span className="font-mono-data text-[10px] text-[#86868B] dark:text-[#737373]">{sublabel}</span>
          )}
        </div>
      </div>
      {label && <span className="text-[12px] font-medium text-[#6E6E73] dark:text-white/60">{label}</span>}
    </div>
  );
}
export function DynamicIslandPill({
  status,
  label,
  detail,
  onClick,
}: {
  status: 'idle' | 'running' | 'completed';
  label: string;
  detail?: string;
  onClick?: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.button
      type="button"
      layout
      onClick={() => {
        uiSound.tick();
        onClick?.();
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      transition={BENCHO_SPRING}
      className="hidden sm:inline-flex items-center gap-2 h-8 px-3 rounded-full bg-[#191918] text-white text-[12px] font-medium shadow-[0_4px_12px_-4px_rgba(23,23,23,0.38),inset_0_1px_0_rgba(255,255,255,0.16)] cursor-pointer overflow-hidden whitespace-nowrap"
    >
      <span className="relative flex h-2 w-2 shrink-0">
        {status === 'running' && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        )}
        <span
          className={`relative inline-flex rounded-full h-2 w-2 ${status === 'running'
              ? 'bg-emerald-400'
              : status === 'completed'
                ? 'bg-emerald-400'
                : 'bg-[#A8A8A0]'
            }`}
        />
      </span>
      <span className="tracking-[-0.01em]">{label}</span>
      <AnimatePresence>
        {hovered && detail && (
          <motion.span
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            transition={{ duration: 0.18, ease: RARE_EASE }}
            className="text-[11px] font-mono-data text-[#B5B5AE] border-l border-white/15 pl-2 overflow-hidden"
          >
            {detail}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
export function SpotlightPanel({
  children,
  className = '',
  interactive = true,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  onClick?: () => void;
}) {
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handleMouseLeave = () => {
    mouseX.set(-200);
    mouseY.set(-200);
  };

  const spotlight = useMotionTemplate`radial-gradient(340px circle at ${mouseX}px ${mouseY}px, rgba(247, 80, 1, 0.08), transparent 72%)`;

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      whileHover={interactive ? { y: -2 } : undefined}
      transition={{ duration: 0.18, ease: RARE_EASE }}
      className={`relative overflow-hidden bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] transition-[border-color,box-shadow] duration-200 ${interactive
          ? 'hover:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.22)]'
          : ''
        } ${className}`}
    >
      {interactive && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{ background: spotlight }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}
export function SpringSegmentedControl<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  className = '',
}: {
  items: ReadonlyArray<{ value: NoInfer<T>; label: string; icon?: React.ElementType; count?: number }>;
  value: T;
  onChange: (next: NoInfer<T>) => void;
  layoutId: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center gap-0.5 p-1 bg-[#EBEBEF] dark:bg-[#171717] border-apple rounded-full ${className}`}
    >
      {items.map((item) => {
        const active = item.value === value;
        const Icon = item.icon;
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => {
              if (!active) uiSound.tick();
              onChange(item.value);
            }}
            className={`relative px-3.5 h-8 rounded-full text-[12px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${active
                ? 'text-white'
                : 'text-[#6E6E73] dark:text-white/60 hover:text-[#171717] dark:hover:text-white'
              }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={BENCHO_SPRING}
                className="absolute inset-0 bg-[#F75001] rounded-full shadow-[0_1px_4px_rgba(247,80,1,0.35)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />}
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className={`font-mono-data text-[11px] ${active ? 'text-white/85' : 'text-[#86868B] dark:text-[#737373]'}`}>
                  [{item.count}]
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function RollingNumber({
  value,
  suffix = '',
  className = '',
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const springVal = useSpring(value, { stiffness: 120, damping: 24, mass: 0.6 });
  const [display, setDisplay] = useState(Math.round(value));

  useEffect(() => {
    springVal.set(value);
  }, [value, springVal]);

  useEffect(() => {
    const unsub = springVal.on('change', (latest) => {
      setDisplay(Math.round(latest));
    });
    return unsub;
  }, [springVal]);

  return (
    <span className={`font-mono-data tabular-nums ${className}`}>
      {display}
      {suffix}
    </span>
  );
}

export function KineticArrow({
  icon: Icon,
  className = 'w-4 h-4',
}: {
  icon: React.ElementType;
  className?: string;
}) {
  return (
    <span className="relative inline-flex overflow-hidden w-4 h-4 items-center justify-center shrink-0">
      <Icon
        className={`${className} transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-4`}
        strokeWidth={1.75}
      />
      <Icon
        aria-hidden="true"
        className={`${className} absolute -translate-x-4 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0`}
        strokeWidth={1.75}
      />
    </span>
  );
}

export function KineticHeadline({
  text,
  className = '',
  as = 'h1',
}: {
  text: string;
  className?: string;
  as?: 'h1' | 'h2';
}) {
  const words = text.split(' ');
  const Tag = as === 'h1' ? motion.h1 : motion.h2;

  return (
    <Tag
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.035,
          },
        },
      }}
      className={className}
    >
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-bottom mr-[0.24em]">
          <motion.span
            className="inline-block"
            variants={{
              hidden: { y: '100%', opacity: 0 },
              visible: {
                y: '0%',
                opacity: 1,
                transition: { duration: 0.42, ease: RARE_EASE },
              },
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

export function SpringCollapse({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.24, ease: RARE_EASE }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function StaggerGrid({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.05 } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.28, ease: RARE_EASE } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
