'use client'

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useFormStatus } from 'react-dom'
import type { StayResult } from '@/lib/partner-page'

/**
 * «صفحتي للعموم» كيما بعثها صاحب المشروع (05/12/2026، ملفّو al_labina (2).html) — القطع الحيّة في الشاشة:
 *
 *   · `StayForm` و`StayToast`: الفعل يقعد في الشاشة برسالتو — ما يتمحى حتى شيء مكتوب وما تحفظش.
 *   · `AutoFile`: خانة ملفّ تبعث نموذجها كي يختار (شعار، صورة) — نقرة وحدة كيما في ملفّو.
 *   · `TagChips`: كلمات تعرّف بيه، بنقرة على كلمة مقترحة ولّا بكتابة كلمتو.
 *   · `LivePreview`: بطاقتو في «شركاء اللّبنة» تتبدّل وهو يكتب.
 *   · `PackStudio`: اختيار الباك — الإطار في آخر التعمير، والنافذة وقت النشر ووقت يوفى حدّ التصاور.
 *
 * كلّ النصوص والأثمان تجي محضّرة من الخادم (props): هنا لا قاموس، لا تنسيق أرقام، ولا قراءة قاعدة.
 * الحفظ والنشر استمارة بأكسيون خادم: بلا جافاسكريبت المعاينة تقف، والحفظ يخدم (برجوع عادي للصفحة).
 */

/** أحداث الشاشة: الكلمات والباك المختار يوصلو للمعاينة بلا حالة مشتركة */
const TAGS_EVENT = 'safhati:tags'
const PACK_EVENT = 'safhati:pack'
const FLASH_EVENT = 'safhati:flash'

// ───────────────────────────────────────────────── الفعل يقعد في الشاشة

type Stay = (form: FormData) => Promise<StayResult>

/** الرسالة تمشي لـ`StayToast`، والخانة الغالطة (ولّا وصل الطلب) تتورّى */
function announce(result: StayResult) {
  window.dispatchEvent(new CustomEvent(FLASH_EVENT, { detail: result }))
  const id = result.tone === 'bad' ? result.field : result.goto
  if (!id) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // الصفحة تتجدّد بعد الجواب (بطاقة جديدة، النافذة تتسكّر): نستنّاو الرسم
  let tries = 0
  const show = () => {
    const el = document.getElementById(id)
    if (!el) {
      if (++tries < 20) window.setTimeout(show, 100)
      return
    }
    // a field inside a closed fold (the company space, 09/12/2026: the pin and the maps link): open it first
    const fold = el.closest('details')
    if (fold && !fold.open) fold.open = true
    el.scrollIntoView({ block: result.tone === 'bad' ? 'center' : 'start', behavior: calm ? 'auto' : 'smooth' })
    if (result.tone === 'bad' && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) el.focus({ preventScroll: true })
  }
  window.setTimeout(show, 120)
}

/**
 * نموذج يبعث وما يخرجش من الشاشة. `redirect` بعد أكسيون يعاود يركّب الصفحة (lib/partner-page.ts،
 * `StayResult`): يرفع تصويرة ← اللي كتبو في الاسم والتليفون وما حفظوش يتمحى، ويرجع لراس الصفحة.
 * هنا نبعثو بيدينا لـ`stay`، والرسالة ترجع في بلاصتها.
 *
 * `action` يقعد: قبل ما تتحمّل الجافاسكريبت (ولّا بلاها) النموذج يبعث كيف العادة.
 * زرّ عليه `data-do` يبدّل الفعل (الحفظ ← «أكّد الباك وانشر»).
 */
export function StayForm({
  id,
  name,
  stay,
  action,
  className,
  reset = false,
  children,
}: {
  id?: string
  /** اسم الفعل في `stayPartnerPageAction` */
  name: string
  stay: Stay
  action: (form: FormData) => Promise<void>
  className?: string
  /** بعد النجاح النموذج يفرغ (قطعة جديدة، تصويرة أخرى) */
  reset?: boolean
  children: ReactNode
}) {
  const [, start] = useTransition()
  const busy = useRef(false)
  const router = useRouter()
  return (
    <form
      id={id}
      action={action}
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        if (busy.current) return
        const form = event.currentTarget
        const submitter = (event.nativeEvent as SubmitEvent).submitter
        const data = new FormData(form)
        data.set('do', (submitter instanceof HTMLElement && submitter.dataset.do) || name)
        busy.current = true
        // داخل الحدث: `useFormStatus` يشوف النموذج «يبعث» حتى يجي الجواب
        start(async () => {
          try {
            const result = await stay(data)
            // شاشة جديدة بالنتيجة فوق (فضاء الشريك، 07/12/2026): اللي تكتب يتفرّغ، ونمشيو
            if (result.go) {
              form.reset()
              router.push(result.go)
              return
            }
            if (result.tone === 'ok' && reset) form.reset()
            announce(result)
          } finally {
            busy.current = false
          }
        })
      }}
    >
      {children}
    </form>
  )
}

/** رسالة الفعل، لاصقة في أسفل الشاشة: «تمّ» تمشي وحدها، والغلطة تقعد حتى يسكّرها ولّا يعاود */
export function StayToast({ close }: { close: string }) {
  const [flash, setFlash] = useState<StayResult | null>(null)

  useEffect(() => {
    const on = (event: Event) => {
      const result = (event as CustomEvent<StayResult>).detail
      // نسخة جديدة في كلّ مرّة: نفس الرسالة مرّتين تعاود تعدّ وقتها
      setFlash(result.text ? { ...result } : null)
    }
    window.addEventListener(FLASH_EVENT, on)
    return () => window.removeEventListener(FLASH_EVENT, on)
  }, [])

  useEffect(() => {
    if (!flash || flash.tone === 'bad') return
    const timer = window.setTimeout(() => setFlash(null), 5000)
    return () => window.clearTimeout(timer)
  }, [flash])

  return (
    <div id="page-toast" aria-live="polite" className="safhati-toast-zone">
      {flash && (
        <div role={flash.tone === 'bad' ? 'alert' : 'status'} className={`safhati-toast ${flash.tone === 'bad' ? 'is-bad' : ''}`}>
          <span className="min-w-0">{flash.text}</span>
          <button type="button" onClick={() => setFlash(null)} aria-label={close} className="safhati-toast-x">
            <span aria-hidden="true" className="safhati-chip-x" />
          </button>
        </div>
      )}
    </div>
  )
}

// ───────────────────────────────────────────────── ملفّ يتبعث وحدو

function Busy({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return pending ? (
    <span role="status" className="safhati-busy">
      {label}
    </span>
  ) : null
}

/**
 * الخانة مخبّية داخل `label`: النقرة على المربّع تحلّ اختيار الملفّ، والاختيار يبعث.
 * حارس الحجم (`UploadLimit`) يسبق: ملفّ أكبر من الحدّ يتعلّم غالط، وما يتبعثش.
 */
export function AutoFile({ id, name, accept, className, busy, children }: { id: string; name: string; accept: string; className: string; busy: string; children: ReactNode }) {
  return (
    <label htmlFor={id} className={className}>
      {children}
      <input
        id={id}
        name={name}
        type="file"
        required
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const input = e.currentTarget
          if (input.files?.length && input.validity.valid) input.form?.requestSubmit()
        }}
      />
      <Busy label={busy} />
    </label>
  )
}

// ───────────────────────────────────────────────── الكلمات

const clean = (v: string): string => v.replace(/\s+/g, ' ').trim()

export function TagChips({
  formId,
  initial,
  suggestions,
  max,
  minLength,
  maxLength,
  labels,
}: {
  formId: string
  initial: string[]
  suggestions: string[]
  max: number
  minLength: number
  maxLength: number
  labels: { add: string; input: string; remove: string }
}) {
  const [tags, setTags] = useState(initial)
  const [draft, setDraft] = useState('')
  const full = tags.length >= max

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(TAGS_EVENT, { detail: tags }))
  }, [tags])

  const add = (raw: string) => {
    const tag = clean(raw).slice(0, maxLength)
    if (tag.length < minLength || full) return
    setTags((list) => (list.some((x) => x.toLowerCase() === tag.toLowerCase()) ? list : [...list, tag]))
  }
  const commit = () => {
    add(draft)
    setDraft('')
  }

  return (
    <div className="grid gap-2">
      {/* نفس الخانة اللي يقراها الحفظ (`cleanTags`): كلمات مفصولة بفاصلة */}
      <input type="hidden" form={formId} name="tags" value={tags.join('، ')} />
      {tags.length > 0 && (
        <ul id="v-tags" className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li key={tag}>
              <button type="button" onClick={() => setTags((list) => list.filter((x) => x !== tag))} aria-label={`${labels.remove}: ${tag}`} className="safhati-chip is-on">
                <bdi>{tag}</bdi>
                <span aria-hidden="true" className="safhati-chip-x" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1.5">
        {suggestions
          .filter((x) => !tags.includes(x))
          .map((x) => (
            <button key={x} type="button" disabled={full} onClick={() => add(x)} className="safhati-chip">
              <span aria-hidden="true" className="safhati-chip-plus" />
              {x}
            </button>
          ))}
      </div>
      <div className="flex items-center gap-1.5">
        <input
          id="v-tag-new"
          value={draft}
          disabled={full}
          maxLength={maxLength}
          aria-label={labels.input}
          placeholder={labels.input}
          onChange={(e) => setDraft(e.currentTarget.value)}
          onKeyDown={(e) => {
            // «Entrée» تزيد الكلمة: ما تبعثش النموذج بنصّ التعمير
            if (e.key !== 'Enter') return
            e.preventDefault()
            commit()
          }}
          className="ui-input min-w-0 flex-1"
        />
        <button type="button" disabled={full || clean(draft).length < minLength} onClick={commit} className="safhati-mini">
          {labels.add}
        </button>
      </div>
    </div>
  )
}

// ───────────────────────────────────────────────── المعاينة الحيّة

type Live = { name: string; tagline: string; address: string; where: string; kind: string; kindLabel: string; category: string }

/**
 * نفس بطاقة «شركاء اللّبنة» (app/[locale]/partenaires/partenaires-view.tsx): الصورة ولّا الشعار، الصنف، الاسم،
 * السطر، العنوان، والولاية. الخانات اللي عليها `data-live` تكتب فيها مباشرة.
 */
export function LivePreview({
  initial,
  tags: firstTags,
  featured: firstFeatured,
  cover,
  count,
  icons,
  labels,
}: {
  initial: Live
  tags: string[]
  /** الباك الجاري «مميّز»؛ بلا باك: يتبع الباك اللي يختارو في الشاشة */
  featured: boolean
  cover: ReactNode
  count: ReactNode
  icons: { pin: ReactNode; chevron: ReactNode }
  labels: { name: string; tagline: string; featured: string; address: string; see: string; tags: string }
}) {
  const [live, setLive] = useState(initial)
  const [tags, setTags] = useState(firstTags)
  const [featured, setFeatured] = useState(firstFeatured)

  useEffect(() => {
    const read = (event: Event) => {
      const el = event.target
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return
      const key = el.dataset.live
      if (!key) return
      if (key === 'governorate' && el instanceof HTMLSelectElement) {
        const where = el.value ? (el.selectedOptions[0]?.textContent ?? '') : ''
        setLive((v) => ({ ...v, where }))
      } else if (key === 'kind' && el instanceof HTMLSelectElement) {
        const kindLabel = el.selectedOptions[0]?.textContent ?? ''
        setLive((v) => ({ ...v, kind: el.value, kindLabel }))
      } else if (key === 'category') {
        const category = el.dataset.liveLabel ?? ''
        setLive((v) => ({ ...v, category }))
      } else if (key === 'name' || key === 'tagline' || key === 'address') {
        const value = el.value
        setLive((v) => ({ ...v, [key]: value }))
      }
    }
    const onTags = (event: Event) => setTags((event as CustomEvent<string[]>).detail)
    const onPack = (event: Event) => setFeatured((event as CustomEvent<{ featured: boolean }>).detail.featured)
    document.addEventListener('input', read)
    document.addEventListener('change', read)
    window.addEventListener(TAGS_EVENT, onTags)
    window.addEventListener(PACK_EVENT, onPack)
    return () => {
      document.removeEventListener('input', read)
      document.removeEventListener('change', read)
      window.removeEventListener(TAGS_EVENT, onTags)
      window.removeEventListener(PACK_EVENT, onPack)
    }
  }, [])

  const name = clean(live.name)
  const tagline = clean(live.tagline)
  const address = clean(live.address)
  // المزوّد يبان بصنفو؛ المعماري والبنك بنوعهم
  const trade = live.kind === 'fournisseur' && live.category ? live.category : live.kindLabel

  return (
    <>
      <div id="preview-card" className={`relative flex flex-col rounded-2xl border bg-surface p-5 ${featured ? 'border-gold-light' : 'border-line-strong'}`}>
        <div className="flex items-start gap-3.5">
          <span className="relative block shrink-0">{cover}</span>
          <div className="min-w-0 flex-1">
            <p className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span id="preview-trade" className="rounded-md bg-surface-2 px-2.5 py-0.5 text-[11px] font-bold text-ink-soft">
                {trade}
              </span>
              {featured && <span className="rounded-md bg-gold-soft px-2 py-0.5 text-[11px] font-extrabold text-gold">{labels.featured}</span>}
            </p>
            <p id="preview-name" dir="auto" className={`display text-base leading-snug font-extrabold break-words sm:text-lg ${name ? 'text-brand' : 'text-faint'}`}>
              {name || labels.name}
            </p>
          </div>
        </div>
        <p id="preview-tagline" dir="auto" className={`mt-3.5 line-clamp-2 text-xs leading-relaxed ${tagline ? 'text-ink-soft' : 'text-faint'}`}>
          {tagline || labels.tagline}
        </p>
        {count}
        {address && (
          <p className="mt-3 truncate text-[11px] text-muted">
            {labels.address} <bdi>{address}</bdi>
          </p>
        )}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
          <span className="inline-flex min-w-0 items-center gap-1 font-bold text-muted">
            {live.where && (
              <>
                {icons.pin}
                <span id="preview-where" className="truncate">
                  {live.where}
                </span>
              </>
            )}
          </span>
          <span aria-hidden="true" className="display inline-flex shrink-0 items-center gap-1 font-extrabold text-brand">
            {labels.see}
            {icons.chevron}
          </span>
        </div>
      </div>
      {tags.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-bold text-muted">{labels.tags}</p>
          <ul id="preview-tags" className="mt-1.5 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <li key={tag} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-soft">
                <bdi>{tag}</bdi>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

// ───────────────────────────────────────────────── اختيار الباك

export type PackOption = {
  code: string
  name: string
  /** «أنسب باك ليك» للّي يليق بيه، «أوّل الدليل» للباك المميّز */
  badge: 'fit' | 'top' | null
  featured: boolean
  /** الثمن محضَّر من الخادم (الرقم، كلماتو، وما يربحو بالعام)؛ null = ما يتباعش بهذي الطريقة */
  month: ReactNode | null
  year: ReactNode | null
  perks: ReactNode
  /** the same on the yearly plan (10/12/2026) */
  perksYear?: ReactNode
}
type Period = 'month' | 'year'
type Payment = 'transfer' | 'cheque' | 'invoice'
type Reason = 'publish' | 'photos'

const PAYMENTS: Payment[] = ['transfer', 'cheque', 'invoice']

/** «{pack}» و«{cycle}» في نصّ الزرّ: الاسم معزول، ما يتقلبش وسط الجملة */
function fillLabel(template: string, vars: Record<string, string>): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1]
    return key && key in vars ? (
      <span key={i} dir="auto">
        {vars[key]}
      </span>
    ) : (
      part
    )
  })
}

export function PackStudio({
  formId,
  action,
  packs,
  initial,
  inline,
  head,
  note,
  labels,
}: {
  /** النموذج اللي فيه معطيات الشركة: التأكيد يبعثو هو، بالباك والمدّة وطريقة الخلاص */
  formId: string
  action: (form: FormData) => Promise<void>
  packs: PackOption[]
  initial: { pack: string; period: Period; payment: Payment }
  /** الإطار في آخر التعمير (بلا باك جاري). النافذة ديما موجودة */
  inline: boolean
  head: Record<Reason | 'inline', { title: ReactNode; lede: ReactNode }>
  /** سطر تحت الأثمان (عرض الانطلاق مثلاً)، محضَّر من الخادم */
  note: ReactNode
  labels: {
    badge: string
    byMonth: string
    byYear: string
    cycle: string
    fit: string
    top: string
    selected: string
    payTitle: string
    pay: Record<Payment, string>
    payNote: string
    confirm: string
    sending: string
    later: string
    close: string
  }
}) {
  const [pack, setPack] = useState(initial.pack)
  const [period, setPeriod] = useState<Period>(initial.period)
  const [payment, setPayment] = useState<Payment>(initial.payment)
  const [reason, setReason] = useState<Reason | null>(null)
  const [sending, setSending] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  const chosen = packs.find((x) => x.code === pack) ?? packs[0]
  // باك ما يتباعش بالطريقة المختارة: ناخذو اللي يتباع بيها
  const cycle: Period = chosen && chosen[period] === null ? (period === 'year' ? 'month' : 'year') : period
  const both = packs.some((x) => x.month !== null) && packs.some((x) => x.year !== null)

  useEffect(() => {
    const open = (event: MouseEvent) => {
      const trigger = event.target instanceof Element ? event.target.closest('[data-open-packs]') : null
      if (!trigger) return
      event.preventDefault()
      setReason(trigger.getAttribute('data-open-packs') === 'photos' ? 'photos' : 'publish')
    }
    // جا جواب (نجاح ولّا غلطة): النافذة تتسكّر — الخانة الغالطة ما تتركّزش وراءها
    const shut = () => {
      setReason(null)
      setSending(false)
    }
    document.addEventListener('click', open)
    window.addEventListener(FLASH_EVENT, shut)
    return () => {
      document.removeEventListener('click', open)
      window.removeEventListener(FLASH_EVENT, shut)
    }
  }, [])

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (reason && !el.open) el.showModal()
    if (!reason && el.open) el.close()
  }, [reason])

  useEffect(() => {
    if (chosen) window.dispatchEvent(new CustomEvent(PACK_EVENT, { detail: { featured: chosen.featured } }))
  }, [chosen])

  if (!chosen) return null

  /** خانة إجبارية ناقصة: نسكّرو النافذة ونورّيوها — المتصفّح ما ينجّمش يركّز على خانة وراء النافذة */
  const guard = (event: React.MouseEvent<HTMLButtonElement>) => {
    const form = document.getElementById(formId)
    if (form instanceof HTMLFormElement && !form.checkValidity()) {
      event.preventDefault()
      setReason(null)
      window.setTimeout(() => form.reportValidity(), 60)
      return
    }
    // الطلب مشى: الزرّ يقول، والنافذة تتسكّر كي يجي الجواب (`shut`)
    setSending(true)
  }

  const body = (prefix: string) => (
    <>
      {both && (
        <div role="group" aria-label={labels.cycle} className="safhati-cycle">
          {(['month', 'year'] as const).map((x) => (
            <button key={x} type="button" id={`${prefix}-cycle-${x}`} aria-pressed={cycle === x} onClick={() => setPeriod(x)} className={cycle === x ? 'is-on' : ''}>
              {x === 'month' ? labels.byMonth : labels.byYear}
            </button>
          ))}
        </div>
      )}
      <div role="radiogroup" aria-label={labels.badge} className="safhati-packs">
        {packs.map((x) => {
          const on = x.code === chosen.code
          const price = x[cycle] ?? x.month ?? x.year
          return (
            <div
              key={x.code}
              id={`${prefix}-pack-${x.code}`}
              role="radio"
              tabIndex={0}
              aria-checked={on}
              onClick={() => setPack(x.code)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                setPack(x.code)
              }}
              className={`safhati-pack ${on ? 'is-on' : ''} ${x.badge === 'top' ? 'is-top' : ''}`}
            >
              {x.badge && <span className={`safhati-pack-badge ${x.badge === 'top' ? 'is-top' : ''}`}>{x.badge === 'fit' ? labels.fit : labels.top}</span>}
              <span className="flex items-start justify-between gap-2">
                <span className="display text-base font-extrabold text-brand">
                  <bdi>{x.name}</bdi>
                </span>
                <span aria-hidden="true" className="safhati-pack-dot" />
              </span>
              <div className="mt-1">{price}</div>
              <div className="mt-3 border-t border-line pt-3">{(x[cycle] !== null ? cycle : x.month !== null ? 'month' : 'year') === 'year' && x.perksYear ? x.perksYear : x.perks}</div>
              {on && <span className="sr-only">{labels.selected}</span>}
            </div>
          )
        })}
      </div>
      {note}
      <fieldset className="safhati-pay">
        <legend>{labels.payTitle}</legend>
        <div role="radiogroup" aria-label={labels.payTitle} className="flex flex-wrap gap-2">
          {PAYMENTS.map((x) => (
            <button key={x} type="button" role="radio" id={`${prefix}-pay-${x}`} aria-checked={payment === x} onClick={() => setPayment(x)} className={`safhati-chip ${payment === x ? 'is-on' : ''}`}>
              {labels.pay[x]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-6 text-muted">{labels.payNote}</p>
      </fieldset>
      <button type="submit" form={formId} formAction={action} data-do="publish" id={`${prefix}-confirm`} onClick={guard} className="safhati-confirm">
        {sending && (
          <span role="status" className="safhati-busy">
            {labels.sending}
          </span>
        )}
        {fillLabel(labels.confirm, { pack: chosen.name, cycle: cycle === 'year' ? labels.byYear : labels.byMonth })}
      </button>
    </>
  )

  return (
    <>
      {/* اختيار واحد للإطار وللنافذة: هذي الخانات هي اللي تمشي مع معطيات الشركة */}
      <input type="hidden" form={formId} name="pack_code" value={chosen.code} />
      <input type="hidden" form={formId} name="period" value={cycle} />
      <input type="hidden" form={formId} name="payment" value={payment} />

      {inline && (
        <section id="packs" aria-labelledby="packs-title" className="safhati-frame scroll-mt-28">
          <p className="safhati-frame-badge">{labels.badge}</p>
          <h2 id="packs-title" className="display mt-3 text-xl font-extrabold text-brand sm:text-2xl">
            {head.inline.title}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-7 text-ink-soft">{head.inline.lede}</p>
          <div className="mt-5 grid gap-4">{body('in')}</div>
        </section>
      )}

      <dialog ref={dialog} id="packs-dialog" aria-labelledby="packs-dialog-title" onClose={() => setReason(null)} className="safhati-dialog">
        {reason && (
          <div className="p-5 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="packs-dialog-title" className="display text-lg font-extrabold text-brand sm:text-xl">
                  {head[reason].title}
                </h2>
                <p className="mt-1 text-sm leading-7 text-ink-soft">{head[reason].lede}</p>
              </div>
              <button type="button" onClick={() => setReason(null)} aria-label={labels.close} className="safhati-x">
                <span aria-hidden="true" className="safhati-chip-x" />
              </button>
            </div>
            <div className="mt-5 grid gap-4">{body('dl')}</div>
            <button type="button" onClick={() => setReason(null)} className="mt-3 w-full text-center text-sm font-semibold text-muted underline underline-offset-4">
              {labels.later}
            </button>
          </div>
        )}
      </dialog>
    </>
  )
}
