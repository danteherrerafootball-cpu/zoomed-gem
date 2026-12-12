import React, { useEffect, useRef } from 'react';
import type { Box, ScanResult } from '../scan/types';

interface FrameOverlayProps {
  scanEnabled: boolean;
  isSweeping: boolean;
  isReady: boolean;
  readyPulseCount: number;
  debug: boolean;
  fps: number;
  latestResultRef: React.MutableRefObject<ScanResult | null>;
  springInTimestampRef: React.MutableRefObject<number>;
  /** Ref updated on every rAF so shutter capture grabs the exact rendered smoothed box */
  renderedBoxRef: React.MutableRefObject<Box | null>;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawPlus(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  strokeStyle: string,
  lineWidth: number
): void {
  const half = size / 2;
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - half, cy);
  ctx.lineTo(cx + half, cy);
  ctx.moveTo(cx, cy - half);
  ctx.lineTo(cx, cy + half);
  ctx.stroke();
  ctx.restore();
}

function heatColor(v: number): [number, number, number, number] {
  const t = Math.max(0, Math.min(1, v));
  if (t < 0.04) return [0, 0, 0, 0];
  // Perceptual lift so daylight scenes clearly show warm saliency clusters in ?debug=1
  const p = Math.pow(t, 0.58);
  const r = 255;
  const g = Math.min(255, Math.round(235 * Math.pow(p, 1.45)));
  const b = Math.min(180, Math.round(140 * Math.pow(p, 3.2)));
  const a = Math.round(45 + p * 145);
  return [r, g, b, a];
}

// Smooth cubic-bezier(.2, .9, .3, 1)-like spring ease-out
function easeSpringOut(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3.2);
}

export const FrameOverlay: React.FC<FrameOverlayProps> = ({
  scanEnabled,
  isSweeping,
  isReady,
  readyPulseCount,
  debug,
  fps,
  latestResultRef,
  springInTimestampRef,
  renderedBoxRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const heatCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({ scanEnabled, isSweeping, isReady, debug, fps });
  propsRef.current = { scanEnabled, isSweeping, isReady, debug, fps };

  const readyPulseAtRef = useRef(0);
  useEffect(() => {
    if (readyPulseCount > 0) {
      readyPulseAtRef.current = performance.now();
    }
  }, [readyPulseCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cssW = 0;
    let cssH = 0;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = rect.width;
      cssH = rect.height;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    let animBox: Box | null = null;
    let opacity = 0;
    let dashOpacity = 1;
    let lastHudUpdate = 0;
    let rafId = 0;

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      const {
        scanEnabled: active,
        isSweeping: sweeping,
        isReady: ready,
        debug: debugOn,
        fps: scanFps,
      } = propsRef.current;

      if (cssW <= 0 || cssH <= 0) return;
      ctx.clearRect(0, 0, cssW, cssH);

      const latest = latestResultRef.current;

      // 1. Optional Debug Saliency Heatmap
      if (active && debugOn && latest?.saliency && latest.saliencyWidth && latest.saliencyHeight) {
        const sw = latest.saliencyWidth;
        const sh = latest.saliencyHeight;
        if (!heatCanvasRef.current) {
          heatCanvasRef.current = document.createElement('canvas');
        }
        const hc = heatCanvasRef.current;
        if (hc.width !== sw || hc.height !== sh) {
          hc.width = sw;
          hc.height = sh;
        }
        const hctx = hc.getContext('2d');
        if (hctx) {
          const img = hctx.createImageData(sw, sh);
          const data = img.data;
          const sal = latest.saliency;
          for (let i = 0; i < sw * sh; i++) {
            const [r, g, b, a] = heatColor(sal[i]);
            const o = i * 4;
            data[o] = r;
            data[o + 1] = g;
            data[o + 2] = b;
            data[o + 3] = a;
          }
          hctx.putImageData(img, 0, 0);
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(hc, 0, 0, cssW, cssH);
          ctx.restore();
        }
      }

      // 2. Optional Debug top-3 alternative boxes
      if (active && debugOn && latest?.alternatives?.length) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        for (const alt of latest.alternatives) {
          const ax = (alt.box.cx - alt.box.bw / 2) * cssW;
          const ay = (alt.box.cy - alt.box.bh / 2) * cssH;
          const aw = alt.box.bw * cssW;
          const ah = alt.box.bh * cssH;
          drawRoundedRectPath(ctx, ax, ay, aw, ah, 10);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Update debug HUD text at ~6 Hz without React re-render
      if (hudRef.current) {
        if (active && debugOn && now - lastHudUpdate > 160) {
          lastHudUpdate = now;
          const bd = latest?.breakdown;
          if (bd) {
            hudRef.current.textContent =
              `fps ${scanFps.toFixed(1)} | ${latest.elapsedMs.toFixed(1)}ms | score ${bd.total.toFixed(3)}\n` +
              `mass ${bd.mass.toFixed(2)}  dens ${bd.density.toFixed(2)}  3rds ${bd.thirdsScore.toFixed(2)}  size ${bd.sizePrior.toFixed(2)}\n` +
              `stab ${bd.stability.toFixed(2)}  cut -${bd.cutPenalty.toFixed(2)}  move -${bd.move.toFixed(2)}`;
          } else {
            hudRef.current.textContent = `fps ${scanFps.toFixed(1)} | no salient subject`;
          }
        }
      }

      const showFrame = active && !sweeping && Boolean(latest?.found && latest?.box);
      const targetBox = showFrame ? latest!.box! : null;

      // Fade opacity smoothly
      const targetOpacity = showFrame ? 1 : 0;
      opacity += (targetOpacity - opacity) * (reducedMotion ? 0.35 : 0.22);
      if (opacity < 0.01) {
        opacity = 0;
        if (!targetBox) {
          animBox = null;
          renderedBoxRef.current = null;
        }
        return;
      }

      if (targetBox) {
        if (!animBox) {
          animBox = { ...targetBox };
        } else {
          // 18% exponential interpolation per rAF (spec §5.3)
          const lerp = reducedMotion ? 0.35 : 0.18;
          animBox = {
            cx: animBox.cx + (targetBox.cx - animBox.cx) * lerp,
            cy: animBox.cy + (targetBox.cy - animBox.cy) * lerp,
            bw: animBox.bw + (targetBox.bw - animBox.bw) * lerp,
            bh: animBox.bh + (targetBox.bh - animBox.bh) * lerp,
          };
        }
        renderedBoxRef.current = animBox;
      }

      if (!animBox) return;

      // Spring-in scale 1.06 -> 1 over 280ms
      let scale = 1;
      let springAlpha = 1;
      const sinceSpring = now - springInTimestampRef.current;
      if (!reducedMotion && sinceSpring >= 0 && sinceSpring < 280) {
        const t = easeSpringOut(sinceSpring / 280);
        scale = 1.06 - 0.06 * t;
        springAlpha = Math.min(1, t * 1.4);
      }

      const finalAlpha = opacity * springAlpha;
      const boxCx = animBox.cx * cssW;
      const boxCy = animBox.cy * cssH;
      const boxW = animBox.bw * cssW * scale;
      const boxH = animBox.bh * cssH * scale;
      const boxX = boxCx - boxW / 2;
      const boxY = boxCy - boxH / 2;

      // Slightly darkened exterior mask so the found shot pops (rgba(0,0,0,.28))
      ctx.save();
      ctx.globalAlpha = finalAlpha;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.rect(0, 0, cssW, cssH);
      const r = Math.min(14, boxW / 2, boxH / 2);
      ctx.moveTo(boxX + r, boxY);
      ctx.lineTo(boxX + boxW - r, boxY);
      ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
      ctx.lineTo(boxX + boxW, boxY + boxH - r);
      ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
      ctx.lineTo(boxX + r, boxY + boxH);
      ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
      ctx.lineTo(boxX, boxY + r);
      ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
      ctx.closePath();
      ctx.fill('evenodd');
      ctx.restore();

      // Ready brightness pulse (120ms)
      let pulseBoost = 0;
      const sincePulse = now - readyPulseAtRef.current;
      if (!reducedMotion && sincePulse >= 0 && sincePulse < 120) {
        pulseBoost = Math.sin((sincePulse / 120) * Math.PI);
      }

      // Rounded yellow frame (14px radius, 3px stroke, soft outer glow)
      ctx.save();
      ctx.globalAlpha = finalAlpha;
      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 14);
      ctx.strokeStyle = ready
        ? pulseBoost > 0.1
          ? '#FFF28F'
          : '#FFE54C'
        : '#FFD60A';
      ctx.lineWidth = ready ? 3.25 + pulseBoost * 0.75 : 3;
      ctx.shadowColor = ready
        ? `rgba(255, 229, 76, ${0.48 + pulseBoost * 0.28})`
        : 'rgba(255, 214, 10, 0.35)';
      ctx.shadowBlur = ready ? 22 + pulseBoost * 8 : 18;
      ctx.stroke();
      ctx.restore();

      // Screen-centre crosshair "+" (white, 40% opacity)
      const centerX = cssW / 2;
      const centerY = cssH / 2;
      ctx.save();
      ctx.globalAlpha = finalAlpha;
      drawPlus(ctx, centerX, centerY, 12, 'rgba(255, 255, 255, 0.4)', 1.5);

      // Dashed yellow line from screen centre to target "+" (fades out when Ready)
      const targetDashAlpha = ready ? 0 : 1;
      dashOpacity += (targetDashAlpha - dashOpacity) * 0.18;
      const dist = Math.hypot(boxCx - centerX, boxCy - centerY);
      if (dashOpacity > 0.02 && dist > 8) {
        ctx.save();
        ctx.globalAlpha = finalAlpha * dashOpacity * 0.7;
        ctx.strokeStyle = '#FFD60A';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(boxCx, boxCy);
        ctx.stroke();
        ctx.restore();
      }

      // Yellow "+" target at the centre of the box (14px)
      drawPlus(
        ctx,
        boxCx,
        boxCy,
        14,
        ready ? '#FFE54C' : '#FFD60A',
        ready ? 2.2 : 1.8
      );
      ctx.restore();
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [latestResultRef, springInTimestampRef, renderedBoxRef]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="cam-overlay-canvas"
        data-testid="scan-overlay-canvas"
        aria-hidden="true"
      />
      {scanEnabled && debug && (
        <div ref={hudRef} className="cam-debug-hud" data-testid="debug-hud">
          fps {fps.toFixed(1)} | scanning…
        </div>
      )}
    </>
  );
};
