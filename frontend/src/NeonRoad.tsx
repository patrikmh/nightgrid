import { useEffect, useRef } from "react";

type RoadProps = { speed: number; lean: number; regen: boolean; paused: boolean };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function NeonRoad(props: RoadProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  live.current = props;

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const ctx = node.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let carry = 0;
    let offset = 0;
    let slowTicks = 0;
    let slow = false;
    let width = 1;
    let height = 1;
    let dpr = 1;

    const resize = () => {
      const rect = node.getBoundingClientRect();
      const nextDpr = slow ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      const nextWidth = Math.max(1, rect.width);
      const nextHeight = Math.max(1, rect.height);
      if (nextWidth === width && nextHeight === height && nextDpr === dpr && node.width > 0) return;
      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      node.width = Math.round(width * dpr);
      node.height = Math.round(height * dpr);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);

    const project = (x: number, z: number, vanishX: number, horizon: number, curve: number) => {
      const depth = 0.28 / Math.max(0.16, z);
      const bend = curve * z * z * 0.045;
      return {
        x: vanishX + (x + bend) * depth * width * 0.52,
        y: horizon + depth * (height - horizon),
        depth,
      };
    };

    const draw = (now: number) => {
      const dt = Math.min(80, now - last);
      last = now;
      if (dt > 40) slowTicks += 1;
      else slowTicks = Math.max(0, slowTicks - 1);
      if (slowTicks > 150 && !slow) {
        slow = true;
        resize();
      }
      carry += dt;
      const budget = slow ? 66 : 33;
      if (carry < budget) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const step = carry;
      carry = 0;
      const { speed, lean, regen, paused } = live.current;
      if (!document.hidden && !paused) offset += (step / 1000) * (6 + speed * 0.22);
      if (document.hidden || width < 2 || height < 2) {
        raf = requestAnimationFrame(draw);
        return;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const horizon = height * (width < 440 && height < 360 ? 0.52 : 0.34);
      const curve = clamp(lean, -1.4, 1.4);
      const vanishX = width * 0.5 - curve * width * 0.06;
      const glow = regen ? "#B6FF3C" : "#19F0FF";
      const rail = regen ? "#19F0FF" : "#FF2E88";

      const sky = ctx.createLinearGradient(0, 0, 0, horizon + 8);
      sky.addColorStop(0, "#05070B");
      sky.addColorStop(0.72, regen ? "#0c1a10" : "#071018");
      sky.addColorStop(1, regen ? "#16301a" : "#0a2430");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, horizon + 8);

      ctx.fillStyle = glow;
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.ellipse(vanishX, horizon, width * 0.22, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = glow;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      ctx.lineTo(width, horizon);
      ctx.stroke();
      ctx.globalAlpha = 1;

      const slices = 32;
      const scroll = offset % 1;
      for (let i = slices; i >= 1; i -= 1) {
        const zFar = 0.28 + (i + scroll) * 0.18;
        const zNear = 0.28 + (i - 1 + scroll) * 0.18;
        const farL = project(-1.15, zFar, vanishX, horizon, curve);
        const farR = project(1.15, zFar, vanishX, horizon, curve);
        const nearL = project(-1.15, zNear, vanishX, horizon, curve);
        const nearR = project(1.15, zNear, vanishX, horizon, curve);
        const near = 1 - i / slices;
        ctx.fillStyle = `rgba(${12 + near * 16}, ${18 + near * 14}, ${26 + near * 16}, 0.96)`;
        ctx.beginPath();
        ctx.moveTo(farL.x, farL.y);
        ctx.lineTo(farR.x, farR.y);
        ctx.lineTo(nearR.x, nearR.y);
        ctx.lineTo(nearL.x, nearL.y);
        ctx.closePath();
        ctx.fill();

        if (i % 2 === 0) {
          const a = project(-0.03, zFar, vanishX, horizon, curve);
          const b = project(0.03, zFar, vanishX, horizon, curve);
          const c = project(0.03, zNear, vanishX, horizon, curve);
          const d = project(-0.03, zNear, vanishX, horizon, curve);
          ctx.fillStyle = glow;
          ctx.globalAlpha = 0.25 + near * 0.7;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.strokeStyle = i % 3 === 0 ? rail : glow;
        ctx.globalAlpha = 0.28 + near * 0.7;
        ctx.lineWidth = 1 + near * 3.5;
        ctx.beginPath();
        ctx.moveTo(farL.x, farL.y);
        ctx.lineTo(nearL.x, nearL.y);
        ctx.moveTo(farR.x, farR.y);
        ctx.lineTo(nearR.x, nearR.y);
        ctx.stroke();
        ctx.globalAlpha = 1;

        if (i % 4 === 0) {
          const left = project(-1.7, zNear, vanishX, horizon, curve);
          const right = project(1.7, zNear, vanishX, horizon, curve);
          const post = 8 + near * 72;
          ctx.fillStyle = i % 8 === 0 ? rail : glow;
          ctx.globalAlpha = 0.25 + near * 0.6;
          ctx.fillRect(left.x - 1.5, left.y - post, 2 + near * 2, post);
          ctx.fillRect(right.x - 1.5, right.y - post, 2 + near * 2, post);
          ctx.globalAlpha = 1;
        }
      }

      const fog = ctx.createLinearGradient(0, horizon, 0, height);
      fog.addColorStop(0, "rgba(5,7,11,0.35)");
      fog.addColorStop(0.28, "rgba(5,7,11,0)");
      fog.addColorStop(1, "rgba(5,7,11,0.28)");
      ctx.fillStyle = fog;
      ctx.fillRect(0, horizon, width, height - horizon);

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvas} className="road" aria-hidden="true" />;
}
