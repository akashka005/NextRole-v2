import React, { useEffect, useState } from 'react';
import { useSpring } from 'motion/react';

export interface AnimatedCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}
export function AnimatedCounter({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  className = '',
}: AnimatedCounterProps) {
  const springVal = useSpring(value, {
    stiffness: 140,
    damping: 24,
    mass: 0.65,
  });
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    springVal.set(value);
  }, [value, springVal]);

  useEffect(() => {
    const unsubscribe = springVal.on('change', (latest) => {
      setDisplay(latest);
    });
    return unsubscribe;
  }, [springVal]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString();

  return (
    <span className={`font-mono-data tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
