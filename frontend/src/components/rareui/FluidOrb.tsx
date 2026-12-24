import React, { useEffect, useRef } from 'react';

export interface FluidOrbProps {
  color?: string;
  size?: number;
  className?: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? [247, 80, 1] : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? [247, 80, 1] : [r, g, b];
  }
  return [247, 80, 1];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function FluidOrb({
  color = '#F75001',
  size = 120,
  className = '',
}: FluidOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    const [r, g, b] = hexToRgb(color);
    const deepR = clampByte(r * 0.48);
    const deepG = clampByte(g * 0.34);
    const deepB = clampByte(b * 0.28);
    const lightR = clampByte(r + (255 - r) * 0.45);
    const lightG = clampByte(g + (255 - g) * 0.45);
    const lightB = clampByte(b + (255 - b) * 0.45);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    const drawFrame = (t: number) => {
      const w = size;
      const h = size;
      const cx = w / 2;
      const cy = h / 2;
      const radius = w / 2;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
      baseGrad.addColorStop(0, '#FFFFFF');
      baseGrad.addColorStop(0.24, `rgb(${lightR}, ${lightG}, ${lightB})`);
      baseGrad.addColorStop(0.58, `rgb(${r}, ${g}, ${b})`);
      baseGrad.addColorStop(1, `rgb(${deepR}, ${deepG}, ${deepB})`);
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);
      const blob1X = cx + Math.sin(t * 0.9) * radius * 0.38;
      const blob1Y = cy + radius * 0.22 + Math.cos(t * 0.7) * radius * 0.22;
      const grad1 = ctx.createRadialGradient(
        blob1X,
        blob1Y,
        radius * 0.05,
        blob1X,
        blob1Y,
        radius * 0.92
      );
      grad1.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
      grad1.addColorStop(0.55, `rgba(${deepR}, ${deepG}, ${deepB}, 0.55)`);
      grad1.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad1;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      const waveBaseY = h * 0.36;
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, waveBaseY + Math.sin(t * 1.15 + 1.4) * h * 0.08);
      const cp1x = w * 0.68;
      const cp1y = waveBaseY + Math.cos(t * 1.3) * h * 0.14;
      const cp2x = w * 0.32;
      const cp2y = waveBaseY - Math.sin(t * 1.05) * h * 0.14;
      const endY = waveBaseY + Math.cos(t * 0.95) * h * 0.08;
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, 0, endY);
      ctx.closePath();

      const topBandGrad = ctx.createLinearGradient(0, 0, 0, h * 0.54);
      topBandGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      topBandGrad.addColorStop(0.52, 'rgba(255, 255, 255, 0.72)');
      topBandGrad.addColorStop(1, `rgba(${lightR}, ${lightG}, ${lightB}, 0)`);
      ctx.fillStyle = topBandGrad;
      ctx.fill();
      ctx.restore();
      const blob2X = cx + Math.cos(t * 0.85) * radius * 0.34;
      const blob2Y = cy - radius * 0.32 + Math.sin(t * 1.1) * radius * 0.14;
      const grad2 = ctx.createRadialGradient(
        blob2X,
        blob2Y,
        radius * 0.02,
        blob2X,
        blob2Y,
        radius * 0.68
      );
      grad2.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      grad2.addColorStop(0.5, 'rgba(255, 255, 255, 0.28)');
      grad2.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad2;
      ctx.fillRect(0, 0, w, h);
      const rimGrad = ctx.createRadialGradient(
        cx,
        cy + radius * 0.72,
        radius * 0.05,
        cx,
        cy + radius * 0.72,
        radius * 0.75
      );
      rimGrad.addColorStop(0, `rgba(${lightR}, ${lightG}, ${lightB}, 0.42)`);
      rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = rimGrad;
      ctx.fillRect(0, 0, w, h);
      const vignette = ctx.createRadialGradient(
        cx,
        cy - radius * 0.12,
        radius * 0.58,
        cx,
        cy,
        radius
      );
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(0.84, 'rgba(0, 0, 0, 0.06)');
      vignette.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      ctx.restore();
    };

    if (reducedMotion) {
      drawFrame(1.2);
      return;
    }

    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      drawFrame(elapsed);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [color, size]);

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 select-none overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        boxShadow: `inset 0 1px 2px rgba(255,255,255,0.55), 0 12px 32px -12px ${color}66`,
      }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block rounded-full"
      />
    </div>
  );
}
