'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { linkCompanyAction, type CompanyLinkState } from '@/lib/actions/company-link'
import { MAX_BATCH_BYTES, shrink } from '@/lib/photo-shrink'
import { Banner, Field, btnGhost, btnPrimary } from '@/components/ui'
import BranchFields, { type BranchWords } from '@/components/BranchFields'
import type { BranchDraft } from '@/lib/branch-drafts'
import { tradeHasBranches } from '@/lib/partners'
import { OWN_SIZE_ATTRIBUTE } from '@/components/UploadLimit'
import Icon from '@/components/Icon'

export type WizardPack = {
  code: string
  featured: boolean
  periods: ('month' | 'year')[]
  /** بطاقة الباك لكلّ نشاط يصلحلو (اسم، ثمن، شنوّا يعطي) — من الخادم؛ النشاط اللي ما يصلحلوش ما عندوش بطاقة */
  cards: Record<string, ReactNode>
}

const STEP1_ERRORS = new Set(['company_required', 'name_required', 'email_invalid', 'file_type', 'file_too_big', 'branch_label'])

type Photo = { file: File; url: string }
const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'
/** الشعار يتبعث كيف ما هو كان صغير (PNG بخلفية شفّافة تقعد شفّافة)؛ وإلّا يتصغّر كيما الغلاف */
const LOGO_AS_IS_BYTES = 1_000_000

const chip = (on: boolean) =>
  `inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold transition ${
    on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:bg-brand-soft'
  }`

/**
 * «افتح شركتك» في زوز خطوات كيما «Ouvrir mon agence» في مزاد (صاحب المشروع، 03/12/2026: «لي زيتاب هاكوما …
 * يظهروا له لي باك»): (1) الشركة — الاسم بزرّ «اسمي»، النشاط بأزرار، الصنف، الولاية، التليفون، الإيميل؛
 * (2) الباك — عرض الانطلاق، الباكات اللي تصلح لنشاطو، «ابعث مطلبي». ما يخلّص شيء هنا.
 * الخانات الكلّ في نفس النموذج (الخطوة الأولى تتخبّى برك)، والخادم يعاود يثبّت كلّ شيء.
 *
 * الجزء السادس (03/12/2026): الخطوة الأولى تبدا بالغلاف والشعار كيما مزاد — اختياريين. الصورة تتصغّر في
 * الهاتف وتقعد في الذاكرة (ترجع غلطة؟ ما يعاودش يختارها)، وتتزاد للنموذج وقت البعث برك.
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
  coverAllowed = true,
  branchWords,
}: {
  locale: string
  labels: {
    logo: string
    cover: string
    mediaHint: string
    removePhoto: string
    preparing: string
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
  prefill: { company: string; contact: string; email: string; phone: string; governorate: string; branches?: BranchDraft[] }
  myName: string
  packs: WizardPack[]
  launch: ReactNode
  /** الغلاف صورة من أعمالو: يتخبّى كان صور «بلا باك» صفر */
  coverAllowed?: boolean
  /** «عندك شي مقرّ آخر؟» (04/12/2026) */
  branchWords: BranchWords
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

  // الغلاف والشعار: يتصغّرو هنا، ويقعدو في الذاكرة حتّى البعث
  const [logo, setLogo] = useState<Photo | null>(null)
  const [cover, setCover] = useState<Photo | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const pickPhoto = async (which: 'logo' | 'cover', input: HTMLInputElement) => {
    const raw = input.files?.[0]
    input.value = ''
    if (!raw) return
    setPhotoError('')
    setPreparing(true)
    const file = which === 'logo' && raw.size <= LOGO_AS_IS_BYTES ? raw : await shrink(raw, which === 'logo' ? 800 : 1600, 0.8)
    setPreparing(false)
    const other = which === 'logo' ? cover : logo
    // الزوز في نفس الطلب، تحت سقف الاستضافة
    if (file.size + (other?.file.size ?? 0) > MAX_BATCH_BYTES) {
      setPhotoError(errors.file_too_big ?? errors.generic)
      return
    }
    const url = URL.createObjectURL(file)
    urls.current.push(url)
    ;(which === 'logo' ? setLogo : setCover)({ file, url })
  }

  // البعث: الصور تتزاد للنموذج (الخانات نفسها بلا اسم، باش ما يتبعثش الأصل الكبير)
  const submit = (form: FormData) => {
    if (logo) form.set('logo', logo.file)
    if (cover && coverAllowed) form.set('cover', cover.file)
    action(form)
  }
  const ownSize = { [OWN_SIZE_ATTRIBUTE]: '' }
  const removeBtn = (onClick: () => void, id: string) => (
    <button type="button" id={id} onClick={onClick} className="rounded-full bg-ink/70 px-2.5 py-1 text-xs font-semibold text-white hover:bg-ink">
      {labels.removePhoto}
    </button>
  )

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
                <span className={`num grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done || on ? 'bg-brand text-white' : 'bg-canvas text-muted'}`}>{done ? <Icon name="check" className="size-4" /> : n}</span>
                {label}
              </button>
            </li>
          )
        })}
      </ol>

      <form id="company-wizard" action={submit} className="grid gap-4">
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
          {/* الغلاف والشعار كيما «Ouvrir mon agence»: الغلاف عريض، والشعار فوقو في الركن */}
          <div id="cw-media" className="overflow-hidden rounded-2xl border border-line bg-surface">
            {coverAllowed && (
              <div className="relative">
                <label className="group block aspect-[3/1] cursor-pointer bg-surface-2 focus-within:ring-2 focus-within:ring-brand focus-within:ring-inset">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- معاينة محلّية (blob:) قبل البعث
                    <img id="cw-cover-preview" src={cover.url} alt={labels.cover} className="size-full object-cover" />
                  ) : (
                    <span className="grid size-full place-items-center text-sm font-semibold text-muted group-hover:text-ink">+ {labels.cover}</span>
                  )}
                  <input id="cw-cover" type="file" accept={PHOTO_ACCEPT} aria-label={labels.cover} onChange={(e) => pickPhoto('cover', e.currentTarget)} className="sr-only" {...ownSize} />
                </label>
                {cover && <span className="absolute end-2 top-2">{removeBtn(() => setCover(null), 'cw-cover-remove')}</span>}
              </div>
            )}
            <div className={`flex items-start gap-3 px-4 pb-4 ${coverAllowed ? '' : 'pt-4'}`}>
              <div className={`relative shrink-0 ${coverAllowed ? '-mt-9' : ''}`}>
                <label className="group grid size-20 cursor-pointer place-items-center overflow-hidden rounded-2xl border-4 border-surface bg-canvas shadow-sm focus-within:ring-2 focus-within:ring-brand">
                  {logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- معاينة محلّية (blob:) قبل البعث
                    <img id="cw-logo-preview" src={logo.url} alt={labels.logo} className="size-full bg-white object-contain p-1" />
                  ) : (
                    <span className="px-1 text-center text-xs font-semibold text-muted group-hover:text-ink">+ {labels.logo}</span>
                  )}
                  <input id="cw-logo" type="file" accept={PHOTO_ACCEPT} aria-label={labels.logo} onChange={(e) => pickPhoto('logo', e.currentTarget)} className="sr-only" {...ownSize} />
                </label>
                {logo && <span className="absolute -end-2 -top-2">{removeBtn(() => setLogo(null), 'cw-logo-remove')}</span>}
              </div>
              <p id="cw-media-hint" aria-live="polite" className={`min-w-0 text-xs leading-5 text-muted ${coverAllowed ? 'pt-2' : ''}`}>
                {preparing ? labels.preparing : labels.mediaHint}
              </p>
            </div>
            {photoError && (
              <p role="alert" className="border-t border-line bg-bad-soft px-4 py-2 text-xs text-bad">
                {photoError}
              </p>
            )}
          </div>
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
          {/* الفروع للشركات والبنوك برك (04/12/2026) */}
          {tradeHasBranches(kind) && <BranchFields key={JSON.stringify(v.branches ?? [])} governorates={governorates} initial={v.branches ?? []} w={branchWords} />}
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
            <button type="submit" id="cw-send" disabled={pending || preparing} className={btnPrimary}>
              <Icon name="check" className="size-4" /> {labels.send}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
