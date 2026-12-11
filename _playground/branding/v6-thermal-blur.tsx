/**
 * v6 — thermal blur on hover. LIVE since 2026-12-11.
 *
 * Under the cursor the wordmark's letters melt into the "thermal blur" look of
 * an After Effects tutorial the owner chose: a blur whose strength varies across
 * the word, bent by slow noise, its brightness remapped through a heat-map ramp,
 * with glow and grain. At rest it is the logo as it always was.
 *
 * This page is the tuning bench for the live component, not a copy of it: it
 * renders components/logos/ThermalLogo.tsx itself and hands it the sliders, so
 * what moves here is exactly what the site would do with those numbers. The
 * site's own numbers are THERMAL_DEFAULTS in components/logos/thermalEngine.ts.
 *
 * See _playground/branding/logo.md for the notes.
 */

import { useState } from 'react';
import { ThermalLogo } from '../../components/logos/ThermalLogo';
import { THERMAL_DEFAULTS, type ThermalSettings } from '../../components/logos/thermalEngine';

// The site's @font-face rules name the files relative to the page ("./fonts/…"),
// which a playground URL two folders down cannot reach. The same Archivo 700 file
// is declared again here by its full path; the last rule for a family wins.
if (!document.getElementById('playground-archivo')) {
  const face = document.createElement('style');
  face.id = 'playground-archivo';
  face.textContent = `@font-face{font-family:'Archivo';font-weight:700;font-stretch:100%;src:url('${import.meta.env.BASE_URL}fonts/archivo-700-latin.woff2') format('woff2');}`;
  document.head.appendChild(face);
}

interface Controls extends ThermalSettings {
  size: 'site' | 'large';
}

const DEFAULTS: Controls = { ...THERMAL_DEFAULTS, size: 'site' };

// ─── The playground page ─────────────────────────────────────────────────────

const SLIDERS: [keyof ThermalSettings, string, number, number, number, string][] = [
  ['blur', 'Blur', 2, 24, 0.5, 'How far the letters melt (tutorial: lens blur 80)'],
  ['radius', 'Heat radius', 30, 260, 1, 'How much of the word the cursor heats'],
  ['feather', 'Heat edge', 10, 140, 1, 'Soft or hard edge to the heat (tutorial: box blur 125)'],
  ['cool', 'Cooling', 0.1, 3, 0.05, 'Seconds for the heat to fade behind the cursor'],
  ['disp', 'Displacement', 0, 60, 1, 'How far the noise bends the edges (tutorial: 100)'],
  ['noiseScale', 'Noise size', 15, 200, 1, 'Small = busy flames, large = slow swells (tutorial: 210)'],
  ['noiseContrast', 'Noise contrast', 0.5, 5, 0.1, 'Low = gentle sway, high = distinct tongues (tutorial: 270)'],
  ['noiseSpeed', 'Noise speed', 0, 1, 0.01, 'How fast the flames move (tutorial: time × 100)'],
  ['drift', 'Wiggle', 0, 1, 0.01, 'Drift of the heat itself (tutorial: wiggle(1, 30))'],
  ['glow', 'Glow', 0, 2.5, 0.05, 'Bloom of the hottest colours (tutorial: 43 / 0.4, twice)'],
  ['grain', 'Grain', 0, 0.8, 0.01, 'Film grain in the colours'],
  ['gamma', 'Curve', 0.8, 1.6, 0.01, 'Above 1 trims the blue haze'],
];

// Inline styles throughout: Tailwind does not read _playground (styles/globals.css,
// `@source not`), so a class the site itself does not use would not exist.
const ui = {
  label: { width: 112, flexShrink: 0, fontSize: 12, color: '#9ca3af' } as React.CSSProperties,
  row: { display: 'flex', alignItems: 'center', gap: 12 } as React.CSSProperties,
  pill: (on: boolean): React.CSSProperties => ({
    cursor: 'pointer', borderRadius: 999, padding: '4px 12px', fontSize: 12, fontFamily: 'inherit',
    border: `1px solid ${on ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.15)'}`,
    background: on ? 'rgba(255,255,255,0.15)' : 'transparent',
    color: on ? '#fff' : '#9ca3af',
  }),
};

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div style={ui.row}>
      <span style={ui.label}>{label}</span>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {options.map(([v, text]) => (
          <button key={v} type="button" onClick={() => onChange(v)} style={ui.pill(v === value)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

// Any control can be set in the address (?mode=intro&blur=20), to share a look.
function fromQuery(): Controls {
  const out: Record<string, unknown> = { ...DEFAULTS };
  new URLSearchParams(window.location.search).forEach((value, key) => {
    if (!(key in DEFAULTS)) return;
    const was = DEFAULTS[key as keyof Controls];
    if (typeof was === 'number') { if (Number.isFinite(Number(value))) out[key] = Number(value); }
    else out[key] = value;
  });
  return out as unknown as Controls;
}

export default function ThermalBlurPlayground() {
  const [ctrl, setCtrl] = useState<Controls>(fromQuery);
  const set = <K extends keyof Controls>(k: K, v: Controls[K]) => setCtrl(c => ({ ...c, [k]: v }));
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const site = ctrl.size === 'site';

  return (
    <div style={{ minHeight: '100vh', background: '#141414', color: '#fff' }}>
      <div style={{ padding: '32px 32px 0' }}>
        <a href={`${base}/playground`} style={{ fontSize: 12, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6b7280', textDecoration: 'none' }}>
          ← Playground
        </a>
      </div>

      {/* The masthead as the site draws it on a desktop (components/HeroSearch.tsx):
          a 1024px column, the logo 70% of it, the same red light from above. */}
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 16px 32px', textAlign: 'center' }}>
        <div style={{ pointerEvents: 'none', position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 90% 55% at 50% -5%, rgba(229,9,20,0.10) 0%, transparent 65%)' }} />
        <div style={{ position: 'relative', width: '100%', maxWidth: site ? 1024 : 1700 }}>
          <div style={{ display: 'flex', width: '100%', justifyContent: 'center' }}>
            <div style={{ width: site ? '70%' : '92%' }}>
              <ThermalLogo settings={ctrl} />
            </div>
          </div>
          <p style={{ margin: '-8px 0 0', fontSize: 16, letterSpacing: '0.25em', textTransform: 'uppercase', color: '#9ca3af' }}>
            1,277 live shows worth reliving.
          </p>
        </div>
        <p style={{ position: 'relative', margin: '32px 0 0', fontSize: 12, color: '#6b7280' }}>Move the cursor over the logo.</p>
      </div>

      <div style={{ maxWidth: 860, margin: '0 auto', padding: '0 32px 64px', display: 'grid', gap: 12 }}>
        <Choice label="On hover" value={ctrl.mode} onChange={v => set('mode', v)} options={[['cursor', 'Heat follows the cursor'], ['intro', 'Whole word, as the video opens']]} />
        <Choice label="Size" value={ctrl.size} onChange={v => set('size', v)} options={[['site', 'As on the site'], ['large', 'Large']]} />

        <div style={{ display: 'grid', gap: 8, paddingTop: 16 }}>
          {SLIDERS.map(([key, label, min, max, step, hint]) => (
            <label key={key} style={ui.row} title={hint}>
              <span style={ui.label}>{label}</span>
              <input
                type="range" min={min} max={max} step={step}
                value={ctrl[key] as number}
                onChange={e => set(key, Number(e.target.value) as never)}
                style={{ flex: 1, accentColor: '#fff' }}
              />
              <span style={{ width: 48, textAlign: 'right', fontFamily: 'ui-monospace, monospace', fontSize: 12, color: '#d1d5db' }}>{ctrl[key] as number}</span>
              <span style={{ width: 330, fontSize: 11, color: '#6b7280' }}>{hint}</span>
            </label>
          ))}
        </div>

        <div style={{ ...ui.row, paddingTop: 16, alignItems: 'flex-start' }}>
          <button
            type="button"
            onClick={() => setCtrl(c => ({ ...DEFAULTS, mode: c.mode, size: c.size }))}
            style={{ ...ui.pill(true), flexShrink: 0, padding: '6px 16px' }}
          >
            Reset sliders
          </button>
          <code style={{ userSelect: 'all', fontSize: 11, color: '#6b7280' }}>
            {SLIDERS.map(([k]) => `${k}: ${ctrl[k]}`).join(', ')}
          </code>
        </div>
      </div>
    </div>
  );
}
