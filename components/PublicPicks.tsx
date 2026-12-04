'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useFormStatus } from 'react-dom'
import { reloadHeaderAccount, useHeaderAccount } from '@/components/HeaderAccount'
import { Banner, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { readAccountHint } from '@/lib/account-hint'
import { pickArticleAction } from '@/lib/actions/basket'
import { chooseArchitectAction } from '@/lib/actions/board'
import { openBelow, withLocale, withoutFlash } from '@/lib/back'
import type { Locale } from '@/lib/i18n'
import { readTrail } from '@/lib/nav-trail'

/**
 * «زيد لمشروعي» واختيار المعماري في الصفحات العمومية المخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2).
 *
 * صفحة القطعة وصفحة الشريك تتحضّر مرّة وتتبعث جاهزة لكلّ زائر، فالخادم يرسمها كيف الزائر: «زيد لمشروعي» وتحتو
 * الملاحظة. المتصفّح يعرف البقيّة: الحساب من الرأس (components/HeaderAccount.tsx)، واللي اختارو من
 * /api/projet/mine — يتطلب كان كي تكون العلامة (lib/account-hint.ts)، وإلّا زائر بلا سلّة: ما اختار شيء.
 *
 * الحريف والزائر يختارو، الحساب الآخر (فريق، شركة) لا — كيف قبل.
 */

type Picks = { articles: string[]; architect: string | null }
const NONE: Picks = { articles: [], architect: null }

let picks: Picks | undefined
let loading: Promise<void> | null = null
let loadedAt = 0
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function setPicks(next: Picks): void {
  picks = next
  loadedAt = Date.now()
  for (const listener of listeners) listener()
}

/** طلب واحد للصفحة الكلّ (بطاقات الكاتالوج الكلّ تناديه مع بعضها) */
function loadPicks(force: boolean): void {
  if (loading) return
  if (!force && Date.now() - loadedAt < 2000) return
  if (!force && !readAccountHint()) {
    setPicks(NONE)
    return
  }
  loading = fetch('/api/projet/mine', { cache: 'no-store', credentials: 'same-origin' })
    .then((response) => (response.ok ? (response.json() as Promise<Picks>) : NONE))
    .catch(() => NONE)
    .then(setPicks)
    .finally(() => {
      loading = null
    })
}

/** اللي اختارو صاحب الصفحة؛ undefined: مازال ما وصلش (كيف الخادم: زائر ما اختار شيء) */
function usePicks(): Picks | undefined {
  const value = useSyncExternalStore(
    subscribe,
    () => picks,
    () => undefined,
  )
  useEffect(() => loadPicks(false), [])
  return value
}

/**
 * زرّ الاختيار: الفعل يرجّع لنفس الصفحة، فالصفحة ما تتعاودش تتركّب — كي يوفى، نعاودو نجيبو الاختيارات وعدد
 * السلّة (حتّى بلا العلامة: أوّل قطعة للزائر تجي قبلها).
 */
function PickButton({ locale, id, className, children }: { locale: Locale; id?: string; className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus()
  const was = useRef(false)
  useEffect(() => {
    if (was.current && !pending) {
      loadPicks(true)
      reloadHeaderAccount(locale)
    }
    was.current = pending
  }, [pending, locale])
  return (
    <button id={id} type="submit" disabled={pending} className={className}>
      {children}
    </button>
  )
}

type PickLabels = { add: string; inProject: string }

/** صفحة القطعة: «زيد لمشروعي» بملاحظتها، ولّا «في مشروعي»، ولّا ملاحظة الفريق */
export function ArticlePick({
  locale,
  articleId,
  back,
  gate,
  labels,
}: {
  locale: Locale
  articleId: string
  back: string
  /** الاسم والرقم قبل الاختيار (sms_settings.gate_estimate) */
  gate: boolean
  labels: PickLabels & { pendingPick: string; needAccountNote: string; noAccountNote: string; staffNote: string }
}) {
  const user = useHeaderAccount()?.user ?? null
  const mine = usePicks()
  const needAccount = !user && gate
  if (mine?.articles.includes(articleId)) {
    return (
      <Link id="article-in-project" href={`/${locale}/${user?.citizen ? 'citoyen/projet' : 'projet'}`} className={`${btnGhost} min-h-12 text-base`}>
        {needAccount ? labels.pendingPick : labels.inProject}
      </Link>
    )
  }
  if (user && !user.citizen) {
    return (
      <p id="article-staff-note" className="rounded-lg bg-surface-2 px-3 py-2 text-xs leading-6 text-ink-soft">
        {labels.staffNote}
      </p>
    )
  }
  return (
    <form action={pickArticleAction} className="grid gap-1.5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="article_id" value={articleId} />
      <input type="hidden" name="back" value={back} />
      <PickButton locale={locale} id="article-add" className={`${btnPrimary} min-h-12 w-full text-base`}>
        {labels.add}
      </PickButton>
      {!user && (
        <p id="article-add-note" className="text-xs leading-6 text-muted">
          {needAccount ? labels.needAccountNote : labels.noAccountNote}
        </p>
      )}
    </form>
  )
}

/** بطاقة في كاتالوج الشريك: إطارها ذهبي كي تكون في مشروعو */
export function PickedCard({ articleId, className, children }: { articleId: string; className: string; children: React.ReactNode }) {
  const picked = !!usePicks()?.articles.includes(articleId)
  return <li className={`${className} ${picked ? 'border-gold' : 'border-line'}`}>{children}</li>
}

/** زرّ البطاقة: «زيد لمشروعي»، ولّا «في مشروعي»، ولّا لا شيء للحساب اللي ما يختارش */
export function CardPick({ locale, articleId, back, labels }: { locale: Locale; articleId: string; back: string; labels: PickLabels }) {
  const user = useHeaderAccount()?.user ?? null
  const mine = usePicks()
  if (mine?.articles.includes(articleId)) {
    return (
      <Link href={`/${locale}/${user?.citizen ? 'citoyen/projet' : 'projet'}`} className={`${btnGhost} ${btnSmall} w-full`}>
        {labels.inProject}
      </Link>
    )
  }
  if (user && !user.citizen) return null
  return (
    <form action={pickArticleAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="article_id" value={articleId} />
      <input type="hidden" name="back" value={back} />
      <PickButton locale={locale} className={`${btnPrimary} ${btnSmall} w-full`}>
        {labels.add}
      </PickButton>
    </form>
  )
}

/** نموذج «ابعثلنا» (مطلب جديد) اللي ما تبعثش وجا منو لهنا في نفس التبويب */
const REQUEST_FORM = '/citoyen/demandes/nouvelle'

/**
 * «كي نحبّ نرجع … ما يرجّعنيش وين كنت» (05/12/2026): إن جا من مطلب ما تبعثش (ابعثلنا ← «شوف المعماريين
 * وخدمتهم» ← هذا المعماري)، عنوان المطلب بلغة الصفحة؛ وإلّا null. السجلّ في المتصفّح وحده (lib/nav-trail.ts).
 */
function useRequestForm(locale: Locale): string | null {
  const [form, setForm] = useState<string | null>(null)
  useEffect(() => {
    const trail = readTrail()
    if (!trail) return
    const at = openBelow(trail.urls, trail.index, true, REQUEST_FORM)
    const url = at === null ? null : trail.urls[at]
    if (url) setForm(withLocale(withoutFlash(url), locale))
  }, [locale])
  return form
}

/** صفحة المعماري: «اخترتو لمشروعك»، ولّا «اختارو» للحريف، ولّا «سجّل · ادخل» للزائر */
export function ArchitectChoice({
  locale,
  architectId,
  back,
  labels,
}: {
  locale: Locale
  architectId: string
  back: string
  labels: { chosen: string; choose: string; forRequest: string; loginToChoose: string; signup: string; login: string }
}) {
  const user = useHeaderAccount()?.user ?? null
  const mine = usePicks()
  const request = useRequestForm(locale)
  if (mine?.architect === architectId) return <Banner tone="ok">{labels.chosen}</Banner>
  if (user?.citizen) {
    return (
      <form action={chooseArchitectAction}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="architect_id" value={architectId} />
        {/* جا من مطلبو: يرجع للمطلب والمعماري مختار فيه؛ وإلّا يبقى هنا */}
        <input type="hidden" name="back" value={request ?? back} />
        <PickButton locale={locale} className={`${btnGold} min-h-12 w-full text-base`}>
          {labels.choose}
        </PickButton>
        {request && <span className="mt-2 block text-sm leading-6 text-ink-soft">{labels.forRequest}</span>}
      </form>
    )
  }
  if (user) return null
  return (
    <p className="text-sm leading-6 text-ink-soft">
      {labels.loginToChoose}{' '}
      <Link href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(back)}`} className="font-semibold text-brand underline underline-offset-4">
        {labels.signup}
      </Link>{' '}
      ·{' '}
      <Link href={`/${locale}/connexion?next=${encodeURIComponent(back)}`} className="font-semibold text-brand underline underline-offset-4">
        {labels.login}
      </Link>
    </p>
  )
}

/** خانة الاسم في «اطلب ديفي»: الحريف يلقاها معبّية باسمو (كيف قبل)، ما لم يكتب فيها */
export function CitizenNameInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const user = useHeaderAccount()?.user
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (user?.citizen && input.current && input.current.value === '') input.current.value = user.fullName
  }, [user])
  return <input ref={input} {...props} />
}
