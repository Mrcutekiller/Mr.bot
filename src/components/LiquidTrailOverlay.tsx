import { useEffect, useRef } from "react";

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

/**
 * Lightweight, GPU-friendly liquid cursor trail rendered across both the Landing/Download Page
 * and the Mr.bot app. Pauses its animation loop automatically when the trail fades out.
 */
export function LiquidTrailOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const points: TrailPoint[] = [];
    let rafId = 0;
    let running = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (let i = points.length - 1; i >= 0; i--) {
        points[i]!.age += 1;
        if (points[i]!.age > 24) points.splice(i, 1);
      }

      if (points.length > 1) {
        for (let i = 1; i < points.length; i++) {
          const p0 = points[i - 1]!;
          const p1 = points[i]!;
          const life = 1 - p1.age / 24;
          if (life <= 0) continue;

          const grad = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
          grad.addColorStop(0, `rgba(62, 207, 142, ${0.38 * life})`);
          grad.addColorStop(1, `rgba(34, 211, 238, ${0.46 * life})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = Math.max(2, 18 * life);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        const head = points[points.length - 1]!;
        const headLife = Math.max(0, 1 - head.age / 24);
        if (headLife > 0) {
          const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 34);
          glow.addColorStop(0, `rgba(62, 207, 142, ${0.22 * headLife})`);
          glow.addColorStop(1, "rgba(62, 207, 142, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(head.x, head.y, 34, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (points.length > 0) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        running = false;
      }
    };

    const pushPoint = (x: number, y: number) => {
      points.push({ x, y, age: 0 });
      if (points.length > 28) points.shift();
      if (!running) {
        running = true;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const onPointerMove = (e: PointerEvent) => pushPoint(e.clientX, e.clientY);

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
