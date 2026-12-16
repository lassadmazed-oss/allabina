'use client'
// Swimming-pool option block (agent 2, 14/12), shared by the start form (/commencer) and Maison Éco.
// A switch «نحبّ مسبح», then the size chips (or a custom L × W), the finish, the options and the live range in dinars
// HT. Controlled: value = null means no pool. Colours come from the page (--text, --muted, --line, --surface,
// --accent) and fall back to the current text colour, so it reads on the light wizard and on the dark v3 panel.
// Nothing under 14 px; every target ≥ 48 px.
import { useId } from 'react'
import {
  DEFAULT_POOL,
  POOL_FACTORS,
  POOL_INCLUDED,
  POOL_SHELL_INCLUDED,
  POOL_SHELL_PER_M2,
  POOL_SHELL_TEXT,
  POOL_SIDE,
  POOL_SIZES,
  POOL_TAG,
  POOL_TEXT,
  poolEstimate,
  poolPerM2Text,
  poolRangeText,
  poolShellCost,
  poolSides,
  type PoolChoice,
  type PoolFinish,
} from '@/lib/pool/estimate'
import { formatHT } from '@/lib/maison-eco/pricing'

export type PoolOptionProps = {
  locale: 'ar' | 'fr'
  value: PoolChoice | null
  onChange: (next: PoolChoice | null) => void
  /** Tighter: no «included / what moves the price» lists (Maison Éco's side panel). */
  compact?: boolean
  /** The concrete structure only, at a fixed price per m² (Maison Éco, Saif 16/12): no finish, no options. */
  shell?: boolean
  className?: string
}

const CSS = `
.pool{--p-text:var(--text,currentColor);--p-muted:var(--muted,color-mix(in srgb,currentColor 62%,transparent));
--p-line:var(--line,color-mix(in srgb,currentColor 18%,transparent));--p-surface:var(--surface,color-mix(in srgb,currentColor 5%,transparent));
--p-accent:var(--accent,var(--yellow,#F6C324));--p-accent-ink:var(--accent-ink,#0B0B0D);
display:grid;gap:16px;font-size:16px;line-height:1.5;color:var(--p-text)}
.pool button{font:inherit;cursor:pointer}
.pool :focus-visible{outline:2px solid var(--p-accent);outline-offset:2px}
.pool-switch{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 16px;border:1px solid var(--p-line);
border-radius:14px;background:var(--p-surface);color:inherit;font-weight:700;font-size:17px;text-align:start;width:100%}
.pool-switch[aria-checked=true]{border-color:var(--p-accent)}
.pool-track{flex:none;position:relative;width:48px;height:28px;border-radius:999px;background:var(--p-line);transition:background-color .16s}
.pool-track::after{content:"";position:absolute;inset-block-start:3px;inset-inline-start:3px;width:22px;height:22px;border-radius:50%;
background:#fff;box-shadow:0 1px 2px rgb(0 0 0/.25);transition:inset-inline-start .16s cubic-bezier(.2,.7,.2,1)}
.pool-switch[aria-checked=true] .pool-track{background:var(--p-accent)}
.pool-switch[aria-checked=true] .pool-track::after{inset-inline-start:23px}
.pool-q{display:grid;gap:8px;border:0;margin:0;padding:0;min-width:0}
.pool-q>legend{padding:0;margin-bottom:8px;font-weight:600;font-size:16px}
.pool-chips{display:flex;flex-wrap:wrap;gap:8px}
.pool-chip{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:0;min-height:48px;min-width:88px;
padding:6px 16px;border:1px solid var(--p-line);border-radius:12px;background:var(--p-surface);color:inherit;font-weight:600;font-size:16px;line-height:1.25}
.pool-chip small{font-size:14px;font-weight:400;color:var(--p-muted)}
.pool-chip[aria-pressed=true]{background:var(--p-accent);border-color:var(--p-accent);color:var(--p-accent-ink)}
.pool-chip[aria-pressed=true] small{color:inherit;opacity:.8}
.pool-dims{display:flex;flex-wrap:wrap;gap:12px}
.pool-dims label{display:grid;gap:4px;font-size:14px;font-weight:600;color:var(--p-muted)}
.pool-dims span.in{display:flex;align-items:center;gap:8px}
.pool-dims input{width:112px;min-height:48px;padding:0 12px;border:1px solid var(--p-line);border-radius:12px;background:var(--p-surface);
color:var(--p-text);font:inherit;font-size:16px;font-variant-numeric:tabular-nums}
.pool-res{display:grid;gap:6px;padding:16px 18px;border-radius:14px;background:var(--p-surface);border:1px solid var(--p-line);border-inline-start:3px solid var(--p-accent)}
.pool-eyebrow{font-size:14px;font-weight:600;color:var(--p-muted)}
.pool-range{font-size:24px;font-weight:800;line-height:1.2;font-variant-numeric:tabular-nums}
.pool-src{font-size:14px;color:var(--p-muted)}
.pool-per{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;font-size:15px;color:var(--p-muted);font-variant-numeric:tabular-nums}
.pool-tag{display:inline-flex;align-items:center;min-height:28px;padding:0 10px;border:1px solid var(--p-line);border-radius:999px;font-size:14px;font-weight:600;color:var(--p-text)}
.pool-note{margin:4px 0 0;font-size:14px;color:var(--p-muted)}
.pool-lists{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}
.pool-lists h4{margin:0 0 6px;font-size:16px;font-weight:700}
.pool-lists ul{margin:0;padding:0;list-style:none;display:grid;gap:4px;font-size:15px}
.pool-lists li{display:flex;gap:8px;align-items:baseline}
.pool-lists li::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:var(--p-accent);transform:translateY(-2px)}
.pool-lists .pool-f li::before{background:var(--p-muted)}
`

const fmtSide = (n: number, fr: boolean) => (fr ? String(n).replace('.', ',') : String(n))

export function PoolOption({ locale, value, onChange, compact = false, shell = false, className }: PoolOptionProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const fr = locale === 'fr'
  const T = (k: keyof typeof POOL_TEXT) => POOL_TEXT[k][locale]
  const m = fr ? 'm' : 'م'
  const on = value !== null
  const c = value ?? DEFAULT_POOL
  const est = poolEstimate(c)
  const set = (patch: Partial<PoolChoice>) => onChange({ ...c, ...patch })
  const sides = poolSides(c)
  const dim = (key: 'l' | 'w', raw: string) => {
    const n = Number(raw.replace(',', '.'))
    set({ [key]: Number.isFinite(n) ? n : POOL_SIDE.min } as Partial<PoolChoice>)
  }
  const fixDim = (key: 'l' | 'w') => set({ [key]: poolSides(c)[key] } as Partial<PoolChoice>)

  return (
    <div className={['pool', className].filter(Boolean).join(' ')} data-on={on ? '' : undefined}>
      <style>{CSS}</style>
      <button type="button" role="switch" aria-checked={on} className="pool-switch" onClick={() => onChange(on ? null : DEFAULT_POOL)}>
        <span className="pool-track" aria-hidden="true" />
        <span>{T('want')}</span>
      </button>

      {on ? (
        <>
          <fieldset className="pool-q">
            <legend>{T('size')}</legend>
            <div className="pool-chips">
              {POOL_SIZES.map((p) => (
                <button key={p.id} type="button" className="pool-chip" aria-pressed={c.size === p.id} onClick={() => set({ size: p.id, l: p.l, w: p.w })}>
                  <span dir="ltr">{`${p.w} × ${p.l}`}</span>
                  <small>
                    {p.w * p.l} {m}²
                  </small>
                </button>
              ))}
              <button type="button" className="pool-chip" aria-pressed={c.size === 'custom'} onClick={() => set({ size: 'custom', l: sides.l, w: sides.w })}>
                {T('custom')}
              </button>
            </div>
            {c.size === 'custom' ? (
              <div className="pool-dims">
                {(['w', 'l'] as const).map((k) => (
                  <label key={k} htmlFor={`pool-${k}-${uid}`}>
                    {T(k === 'l' ? 'length' : 'width')}
                    <span className="in">
                      <input
                        id={`pool-${k}-${uid}`}
                        type="number"
                        inputMode="decimal"
                        min={POOL_SIDE.min}
                        max={POOL_SIDE.max}
                        step={0.5}
                        dir="ltr"
                        value={c[k]}
                        onChange={(e) => dim(k, e.target.value)}
                        onBlur={() => fixDim(k)}
                      />
                      {m}
                    </span>
                  </label>
                ))}
              </div>
            ) : null}
          </fieldset>

          {shell ? (
            <div className="pool-res" aria-live="polite">
              <span className="pool-eyebrow">
                {POOL_SHELL_TEXT.title[locale]} · <bdi dir="ltr">{`${fmtSide(sides.w, fr)} × ${fmtSide(sides.l, fr)}`}</bdi> {m}
              </span>
              <strong className="pool-range">{formatHT(poolShellCost(c), locale)}</strong>
              <span className="pool-per">
                <span>
                  {formatHT(POOL_SHELL_PER_M2, locale)} {T('perM2')}
                </span>
                <span className="pool-tag">{POOL_TAG[locale]}</span>
              </span>
              <div className="pool-lists">
                <div>
                  <h4>{POOL_SHELL_TEXT.included[locale]}</h4>
                  <ul>
                    {POOL_SHELL_INCLUDED.map((x) => (
                      <li key={x.fr}>{x[locale]}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="pool-note">{POOL_SHELL_TEXT.excluded[locale]}</p>
            </div>
          ) : (
            <>
            <fieldset className="pool-q">
              <legend>{T('finish')}</legend>
              <div className="pool-chips">
                {(['porcelain', 'mosaic'] as PoolFinish[]).map((f) => (
                  <button key={f} type="button" className="pool-chip" aria-pressed={c.finish === f} onClick={() => set({ finish: f })}>
                    {T(f)}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="pool-q">
              <legend>{T('options')}</legend>
              <div className="pool-chips">
                <button type="button" className="pool-chip" aria-pressed={c.heating} onClick={() => set({ heating: !c.heating })}>
                  {T('heating')}
                </button>
                <button type="button" className="pool-chip" aria-pressed={c.overflow} onClick={() => set({ overflow: !c.overflow })}>
                  {T('overflow')}
                </button>
              </div>
            </fieldset>

            <div className="pool-res" aria-live="polite">
              <span className="pool-eyebrow">
                {T('estimate')} · <bdi dir="ltr">{`${fmtSide(sides.w, fr)} × ${fmtSide(sides.l, fr)}`}</bdi> {m}
              </span>
              <strong className="pool-range">{poolRangeText(est, locale)}</strong>
              <span className="pool-src">{T('market')}</span>
              <span className="pool-per">
                <span>{poolPerM2Text(est, locale)}</span>
                <span className="pool-tag">{POOL_TAG[locale]}</span>
              </span>
              <p className="pool-note">
                {T('note')} {T('indicative')}
              </p>
            </div>
            </>
          )}

          {compact || shell ? null : (
            <div className="pool-lists">
              <div>
                <h4>{T('included')}</h4>
                <ul>
                  {POOL_INCLUDED.map((x) => (
                    <li key={x.fr}>{x[locale]}</li>
                  ))}
                </ul>
              </div>
              <div className="pool-f">
                <h4>{T('factors')}</h4>
                <ul>
                  {POOL_FACTORS.map((x) => (
                    <li key={x.fr}>{x[locale]}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}

export default PoolOption
