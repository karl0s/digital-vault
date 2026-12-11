import { useEffect, useRef, useState } from 'react';
import { HalationLogo } from './HalationLogo';
import type { Thermal, ThermalSettings } from './thermalEngine';

// thermalEngine's overhang, as fractions of the logo's width (its box is 1060
// wide; the canvas 1240×500, 90 out to each side and 100 above and below).
// Kept here as plain numbers so the engine itself stays out of the first load.
const LEFT = `${(-90 / 1060) * 100}%`;
const TOP = `${(-100 / 1060) * 100}%`;
const WIDTH = `${(1240 / 1060) * 100}%`;

/**
 * The wordmark with its hover: HalationLogo, untouched, and over it a canvas
 * where the letters under the cursor melt into a heat-map (owner, 2026-12-11).
 *
 * At rest this is HalationLogo and nothing else: same SVG, same box, same
 * layout. The hover is extra, and only where it can be used: a mouse, and no
 * "reduce motion" setting. Its code (thermalEngine.ts) is fetched when the
 * browser is idle, never with the page.
 *
 * To go back to the logo with no hover, render <HalationLogo> in HeroSearch
 * again, with the same props as below. Nothing else changes.
 */
export function ThermalLogo({ settings }: {
  /** The playground's sliders. The site passes nothing and gets THERMAL_DEFAULTS. */
  settings?: ThermalSettings;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // While warm the canvas shows the logo, heat and all, and the SVG is hidden.
  const [warm, setWarm] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let gone = false;
    let thermal: Thermal | null = null;
    const start = () => {
      import('./thermalEngine')
        .then(m => m.startThermal({
          wrap,
          canvas,
          settings: () => settingsRef.current ?? m.THERMAL_DEFAULTS,
          onWarm: setWarm,
          alive: () => !gone,
        }))
        .then(t => { if (gone) t?.dispose(); else thermal = t; })
        .catch(() => { /* no hover; the logo is unchanged */ });
    };
    const idle = typeof window.requestIdleCallback === 'function';
    const id = idle ? window.requestIdleCallback(start, { timeout: 4000 }) : window.setTimeout(start, 1500);
    return () => {
      gone = true;
      if (idle) window.cancelIdleCallback(id); else window.clearTimeout(id);
      thermal?.dispose();
    };
  }, []);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <HalationLogo
        scale={1}
        style={{ width: '100%', height: 'auto', visibility: warm ? 'hidden' : undefined }}
      />
      {/* Zero-height anchor at the logo's top-left. Percentage margins are
          measured against its width, which is the logo's, so the canvas keeps
          its place whatever sits under the SVG in this line of text. */}
      <div aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: 0, pointerEvents: 'none' }}>
        <canvas
          ref={canvasRef}
          style={{
            display: 'block',
            marginLeft: LEFT,
            marginTop: TOP,
            width: WIDTH,
            aspectRatio: '1240 / 500',
            opacity: warm ? 1 : 0,
          }}
        />
      </div>
    </div>
  );
}
