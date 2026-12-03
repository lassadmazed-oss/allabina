'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { linkCompanyAction, type CompanyLinkState } from '@/lib/actions/company-link'
import { Banner, Field, btnGhost, btnPrimary } from '@/components/ui'

export type WizardPack = {
  code: string
  featured: boolean
  periods: ('month' | 'year')[]
  /** بطاقة الباك لكلّ نشاط يصلحلو (اسم، ثمن، شنوّا يعطي) — من الخادم؛ النشاط اللي ما يصلحلوش ما عندوش بطاقة */
  cards: Record<string, ReactNode>
}

const STEP1_ERRORS = new Set(['company_required', 'name_required', 'email_invalid'])

const chip = (on: boolean) =>
  `inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold transition ${
    on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:bg-brand-soft'
  }`

/**
 * «افتح شركتك» في زوز خطوات كيما «Ouvrir mon agence» في مزاد (صاحب المشروع، 03/12/2026: «لي زيتاب هاكوما …
 * يظهروا له لي باك»): (1) الشركة — الاسم بزرّ «اسمي»، النشاط بأزرار، الصنف، الولاية، التليفون، الإيميل؛
 * (2) الباك — عرض الانطلاق، الباكات اللي تصلح لنشاطو، «ابعث مطلبي». ما يخلّص شيء هنا.
 * الخانات الكلّ في نفس النموذج (الخطوة الأولى تتخبّى برك)، والخادم يعاود يثبّت كلّ شيء.
 */
export default function CompanyWizard({
  locale,
  labels,
  errors,
  governorates,
  kinds,
  defaultKind = 'fournisseur',
  categories,
  defaultCategory = '',
  invitation,
  prefill,
  myName,
  packs,
  launch,
}: {
  locale: string
  labels: {
    stepCompany: string
    stepPack: string
    company: string
    myName: string
    kind: string
    category: string
    contact: string
    phone: string
    governorate: string
    email: string
    optional: string
    next: string
    back: string
    choosePack: string
    later: string
    laterHint: string
    byMonth: string
    byYear: string
    payLater: string
    send: string
    noPacks: string
  }
  errors: Record<string, string>
  governorates: { code: string; name: string }[]
  kinds: { code: string; name: string }[]
  defaultKind?: string
  categories: { code: string; name: string }[]
  defaultCategory?: string
  invitation?: string
  prefill: { company: string; contact: string; email: string; phone: string; governorate: string }
  myName: string
  packs: WizardPack[]
  launch: ReactNode
}) {
  const [state, action, pending] = useActionState<CompanyLinkState, FormData>(linkCompanyAction, {})
  const v = state.values ?? prefill
  const [step, setStep] = useState<1 | 2>(1)
  const [kind, setKind] = useState(state.values?.trade ?? defaultKind)
  const [company, setCompany] = useState(v.company ?? '')
  const first = useRef<HTMLFieldSetElement>(null)
  const top = useRef<HTMLDivElement>(null)

  const fitting = packs.filter((p) => p.cards[kind] !== undefined)
  const preferred = fitting.find((p) => p.featured) ?? fitting[0]
  const [pack, setPack] = useState<string>(preferred?.code ?? '')
  const chosen = fitting.find((p) => p.code === pack)
  const [period, setPeriod] = useState<'month' | 'year'>('month')

  // نشاط آخر: الباك المختار ما يصلحلوش؟ يرجع للّي يصلح
  useEffect(() => {
    if (pack !== '' && !fitting.some((p) => p.code === pack)) setPack(preferred?.code ?? '')
  }, [kind]) // eslint-disable-line react-hooks/exhaustive-deps

  // غلطة في معطيات الشركة: ترجع للخطوة الأولى باش يصلّحها
  useEffect(() => {
    if (state.error && STEP1_ERRORS.has(state.error)) setStep(1)
  }, [state])

  const go = (to: 1 | 2) => {
    if (to === 2) {
      const fields = [...(first.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select') ?? [])]
      const bad = fields.find((f) => !f.checkValidity())
      if (bad) {
        bad.reportValidity()
        return
      }
    }
    setStep(to)
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  const periods = chosen?.periods ?? []
  const shownPeriod = periods.includes(period) ? period : (periods[0] ?? 'month')

  return (
    <div ref={top} className="scroll-mt-24">
      <ol className="mb-5 grid grid-cols-2 gap-2" aria-label={`${labels.stepCompany} · ${labels.stepPack}`}>
        {[labels.stepCompany, labels.stepPack].map((label, i) => {
          const n = (i + 1) as 1 | 2
          const done = step > n
          const on = step === n
          return (
            <li key={label}>
              <button
                type="button"
                id={`wiz-step-${n}`}
                aria-current={on ? 'step' : undefined}
                onClick={() => (n === 1 || step === 2 ? go(n) : go(2))}
                className={`flex min-h-12 w-full items-center gap-2.5 rounded-full border px-3 text-sm font-semibold ${on ? 'border-line-strong bg-surface-2 text-ink' : 'border-line bg-surface text-muted'}`}
              >
                <span className={`num grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done || on ? 'bg-brand text-white' : 'bg-canvas text-muted'}`}>{done ? '✓' : n}</span>
                {label}
              </button>
            </li>
          )
        })}
      </ol>

      <form id="company-wizard" action={action} className="grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="trade" value={kind} />
        {invitation && <input type="hidden" name="invitation" value={invitation} />}
        <div aria-hidden="true" className="hidden">
          <label>
            Company URL
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}

        <fieldset ref={first} className={step === 1 ? 'grid gap-4' : 'hidden'}>
          <Field label={labels.company}>
            <input id="cw-company" name="company" required minLength={2} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className="ui-input" />
          </Field>
          {myName && company.trim() === '' && (
            <div className="-mt-2">
              <button type="button" id="cw-myname" onClick={() => setCompany(myName)} className={`${btnGhost} min-h-9 rounded-full px-3 text-xs`}>
                {labels.myName}: <bdi className="font-semibold">{myName}</bdi>
              </button>
            </div>
          )}
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">{labels.kind}</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={labels.kind}>
              {kinds.map((k) => (
                <button key={k.code} type="button" role="radio" aria-checked={kind === k.code} id={`cw-kind-${k.code}`} onClick={() => setKind(k.code)} className={chip(kind === k.code)}>
                  {k.name}
                </button>
              ))}
            </div>
          </div>
          {kind === 'fournisseur' && (
            <Field label={labels.category}>
              <select id="cw-category" name="category" required defaultValue={state.values?.category ?? defaultCategory} className="ui-input">
                <option value="">—</option>
                {categories.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={labels.contact}>
            <input id="cw-contact" name="contact" required minLength={2} autoComplete="name" defaultValue={v.contact ?? ''} className="ui-input" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={labels.governorate} optional={labels.optional}>
              <select id="cw-gov" name="governorate" defaultValue={v.governorate ?? ''} className="ui-input">
                <option value="">—</option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={labels.phone} optional={labels.optional}>
              <input id="cw-phone" name="phone" type="tel" dir="ltr" autoComplete="tel" defaultValue={v.phone ?? ''} className="ui-input" />
            </Field>
          </div>
          <Field label={labels.email} optional={labels.optional}>
            <input id="cw-email" name="email" type="email" dir="ltr" autoComplete="email" defaultValue={v.email ?? ''} className="ui-input" />
          </Field>
          <div>
            <button type="button" id="cw-next" onClick={() => go(2)} className={`${btnPrimary} w-full sm:w-auto`}>
              {labels.next}
            </button>
          </div>
        </fieldset>

        <div className={step === 2 ? 'grid gap-4' : 'hidden'}>
          {launch}
          <p className="text-sm font-bold text-ink">{labels.choosePack}</p>
          {fitting.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3 text-sm text-ink-soft">{labels.noPacks}</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {fitting.map((p) => (
                <li key={p.code}>
                  <label className={`flex h-full cursor-pointer flex-col rounded-2xl border-2 bg-surface p-4 transition ${pack === p.code ? 'border-brand' : 'border-line hover:border-line-strong'}`}>
                    <input type="radio" name="pack_code" value={p.code} checked={pack === p.code} onChange={() => setPack(p.code)} className="sr-only" />
                    {p.cards[kind]}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 ${pack === '' ? 'border-brand bg-brand-soft' : 'border-line bg-surface'}`}>
            <input type="radio" name="pack_code" value="" checked={pack === ''} onChange={() => setPack('')} className="mt-1 size-4 accent-[#12313c]" />
            <span>
              <span className="block text-sm font-semibold text-ink">{labels.later}</span>
              <span className="block text-xs text-muted">{labels.laterHint}</span>
            </span>
          </label>
          {chosen && periods.length > 1 && (
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {periods.map((x) => (
                <button key={x} type="button" role="radio" aria-checked={shownPeriod === x} onClick={() => setPeriod(x)} className={chip(shownPeriod === x)}>
                  {x === 'month' ? labels.byMonth : labels.byYear}
                </button>
              ))}
            </div>
          )}
          {chosen && <input type="hidden" name="period" value={shownPeriod} />}
          <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm leading-7 text-ink-soft">{labels.payLater}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" id="cw-back" onClick={() => go(1)} className={btnGhost}>
              {labels.back}
            </button>
            <button type="submit" id="cw-send" disabled={pending} className={btnPrimary}>
              ✓ {labels.send}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
