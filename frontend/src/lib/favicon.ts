/**
 * Animated canvas favicon matching NextRole's #F75001 RareUI squircle "N" mark.
 * Renders a smooth specular diagonal sheen + subtle breathing luminescence,
 * pausing automatically when the tab is hidden or reduced motion is requested.
 */

export function startAnimatedFavicon(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) {
    return () => {};
  }

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }

  const drawSquirclePath = (
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) => {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  };

  let frame = 0;
  const totalFrames = 36; // ~3.6s loop at 10fps — silky & ultra-lightweight

  const renderFrame = () => {
    const t = (frame % totalFrames) / totalFrames;
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    drawSquirclePath(ctx, 2, 2, 60, 60, 18);
    ctx.clip();

    // Living RareUI orange gradient
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, pulse > 0.5 ? '#FF6B24' : '#FF5E14');
    grad.addColorStop(0.55, '#F75001');
    grad.addColorStop(1, '#D63F00');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Sweeping specular diagonal sheen
    const sheenPos = -size + t * (size * 3.2);
    const sheen = ctx.createLinearGradient(
      sheenPos,
      0,
      sheenPos + 28,
      size
    );
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);

    // Subtle top Apple-bevel gloss
    const gloss = ctx.createLinearGradient(0, 2, 0, 28);
    gloss.addColorStop(0, `rgba(255, 255, 255, ${0.18 + pulse * 0.1})`);
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(0, 0, size, size);

    ctx.restore();

    // Crisp white geometric "N"
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = `rgba(255, 255, 255, ${0.25 + pulse * 0.25})`;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(20, 46);
    ctx.lineTo(20, 18);
    ctx.lineTo(26.4, 18);
    ctx.lineTo(38, 35.6);
    ctx.lineTo(38, 18);
    ctx.lineTo(44, 18);
    ctx.lineTo(44, 46);
    ctx.lineTo(37.8, 46);
    ctx.lineTo(26, 28.2);
    ctx.lineTo(26, 46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    link!.type = 'image/png';
    link!.href = canvas.toDataURL('image/png');
    frame = (frame + 1) % totalFrames;
  };

  renderFrame();

  let timer: number | null = window.setInterval(() => {
    if (!document.hidden) {
      renderFrame();
    }
  }, 100);

  const onVisibility = () => {
    if (!document.hidden) renderFrame();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
