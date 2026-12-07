'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useSyncExternalStore } from 'react'
import { useFormStatus } from 'react-dom'
import AmountWords from '@/components/AmountWords'
import { reloadHeaderAccount, useHeaderAccount } from '@/components/HeaderAccount'
import { Ic3d, Ico } from '@/components/ds/packs/bits'
import { readAccountHint } from '@/lib/account-hint'
import { pickArticleAction } from '@/lib/actions/basket'
import type { Locale } from '@/lib/i18n'

/**
 * «زيد لسلّتي» في صفحة الشريك = زرّ «+» و«سلّتي» متاع partenaire.html (07/12/2026)، على السلّة الحقيقية: الفعل
 * pickArticleAction (الحريف في لوحتو، الزائر في سلّتو بالكعكة) كيف CardPick القديم، واللي اختارو يتقرا من /api/projet/mine
 * (نفس قاعدة components/PublicPicks.tsx: الزائر بلا علامة ما يطلب شيء). الصفحة مخبّية: هذا الكلّ في المتصفّح.
 *
 * التبديلات على التصميم: «+» يزيد برك (النحّي من «سلّتي» نفسها، كيف قبل)، والقطعة اللي في السلّة تولّي رابط لـ«سلّتي»؛
 * الحساب اللي ما يختارش (فريق، شركة) ما يشوفش الزرّ؛ و«فرّغ» ولّات «سلّتي» (السلّة تتفرّغ من غادي).
 */

type Picks = { articles: string[]; architect: string | null }
const NONE: Picks = { articles: [], architect: null }
let picks: Picks | undefined
let loading = false
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
const set = (next: Picks) => {
  picks = next
  for (const fn of listeners) fn()
}
function load(force: boolean): void {
  if (loading) return
  if (!force && picks) return
  if (!force && !readAccountHint()) {
    set(NONE)
    return
  }
  loading = true
  fetch('/api/projet/mine', { cache: 'no-store', credentials: 'same-origin' })
    .then((r) => (r.ok ? (r.json() as Promise<Picks>) : NONE))
    .catch(() => NONE)
    .then(set)
    .finally(() => {
      loading = false
    })
}
function usePicked(): Picks | undefined {
  const value = useSyncExternalStore(
    subscribe,
    () => picks,
    () => undefined,
  )
  useEffect(() => load(false), [])
  return value
}

const basketHref = (locale: Locale, citizen: boolean) => `/${locale}/${citizen ? 'citoyen/projet' : 'projet'}`

/**
 * الزرّ «+»: يستنّى الفعل، وكي يوفى يعاود يجيب اللي اختارو وعدد السلّة في الرأس. الفعل يرجّع لـ«?ok=choice_saved»، والصفحة
 * تتعاود تتركّب (الزرّ اللي تنقر يتبدّل بزرّ جديد) وتطلع لفوق: `awaiting` في الموديل باش أيّ زرّ (القديم ولّا الجديد) يكمّل
 * الخدمة، ويرجّع الصفحة لبلاصتها (التصميم: «+» ما يبدّلش الصفحة). redirect متاع الفعل ما يهزّش «#…».
 */
let awaiting: number | null = null
function AddButton({ locale, label }: { locale: Locale; label: string }) {
  const { pending } = useFormStatus()
  useEffect(() => {
    if (pending) awaiting ??= window.scrollY
    else if (awaiting !== null) {
      const y = awaiting
      awaiting = null
      window.scrollTo({ top: y, behavior: 'instant' })
      load(true)
      reloadHeaderAccount(locale)
    }
  }, [pending, locale])
  return (
    <button className={`pv-add${pending ? ' is-busy' : ''}`} type="submit" disabled={pending} aria-pressed="false" aria-label={label} title={label}>
      <Ico id="plus" />
      <Ico id="check" />
    </button>
  )
}

export function PvAdd({ locale, articleId, back, name }: { locale: Locale; articleId: string; back: string; name: string }) {
  const user = useHeaderAccount()?.user ?? null
  const mine = usePicked()
  const fr = locale === 'fr'
  if (mine?.articles.includes(articleId)) {
    return (
      <Link className="pv-add is-in" href={basketHref(locale, !!user?.citizen)} aria-label={fr ? `« ${name} » est dans mon panier` : `«${name}» في سلّتي`} title={fr ? 'Mon panier' : 'سلّتي'}>
        <Ico id="plus" />
        <Ico id="check" />
      </Link>
    )
  }
  if (user && !user.citizen) return null
  return (
    <form action={pickArticleAction} className="ds-pv-addf">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="article_id" value={articleId} />
      <input type="hidden" name="back" value={back} />
      <AddButton locale={locale} label={fr ? `Ajouter « ${name} » à mon panier` : `زيد «${name}» لسلّتي`} />
    </form>
  )
}

type BasketProps = { locale: Locale; name: string; items: { id: string; price: number }[]; flash: { ok: Record<string, string>; err: Record<string, string>; generic: string } }

function BasketIn({ locale, name, items, flash, params }: BasketProps & { params: URLSearchParams | null }) {
  const user = useHeaderAccount()?.user ?? null
  const mine = usePicked()
  const fr = locale === 'fr'
  const picked = items.filter((x) => mine?.articles.includes(x.id))
  const sum = Math.round(picked.reduce((s, x) => s + x.price, 0) * 1000) / 1000
  const ok = params?.get('ok') ?? ''
  const err = params?.get('err') ?? ''
  const okText = ok === 'choice_saved' ? flash.ok[ok] : ''
  const errText = err && flash.err[err] && ['choice_client_only', 'not_found', 'article_gone', 'basket_full'].includes(err) ? flash.err[err] : ''
  const money = sum.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).replace(/ |\u00a0/g, '\u00a0') // U+00A0 موش فراغ عادي: الفراغ العادي يقلب الرقم في السطر العربي («800 13»)
  return (
    <>
      {(okText || errText) && (
        <p className={`ds-pv-flash${errText ? ' is-err' : ''}`} role={errText ? 'alert' : 'status'}>
          {errText || okText}
        </p>
      )}
      <p className="pv-basket" data-basket hidden={picked.length === 0} role="status">
        <span className="pv-basket-ic">
          <Ic3d name="toolbox" size={64} />
        </span>
        <span className="pv-basket-t" data-basket-t>
          {fr ? <>Dans votre panier, de {name} : </> : <>في سلّتك من {name}: </>}
          <b>{picked.length}</b> · <bdi>{money}</bdi> {fr ? 'DT' : 'د.ت'}
          {sum > 0 && <AmountWords amount={sum} locale={locale} className="ds-words" />}
        </span>
        <Link className="pv-basket-x" href={basketHref(locale, !!user?.citizen)}>
          {fr ? 'Mon panier' : 'سلّتي'}
        </Link>
        <Link className="pv-basket-go" href={`/${locale}/choix`} data-basket-go>
          {fr ? 'Continuer au catalogue' : 'كمّل في الكتالوج'} <Ico id="arrow" />
        </Link>
      </p>
    </>
  )
}

function BasketWithParams(p: BasketProps) {
  return <BasketIn {...p} params={useSearchParams()} />
}

/** شريط «في سلّتك من …: N · المجموع» فوق القطع، و`?ok=choice_saved` / `?err=…` متاع «+» */
export function PvBasket(p: BasketProps) {
  return (
    <Suspense fallback={<BasketIn {...p} params={null} />}>
      <BasketWithParams {...p} />
    </Suspense>
  )
}
