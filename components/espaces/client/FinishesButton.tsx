import Link from 'next/link'
import { pickProjectAction } from '@/lib/actions/board'
import type { RequestChoices } from '@/lib/finishes'
import type { Dict, Locale } from '@/lib/i18n'
import { finishesAction } from './finishes-action'

/**
 * The one clear way to a request's finishes (owner 09/12/2026, point 2: «a clear اختار حاجاتك / بدّل اختياراتك
 * button on every request, and in the home popup»): «اختار حاجاتك» opens this request's cart, «بدّل اختياراتك» the
 * cart it already has (one open cart per request, 09/12/2026) — both through pickProjectAction, which makes it the cart
 * he works on and opens the catalogue over it — and «شوف اختياراتك» shows what he sent, read-only, with its own
 * «بدّل اختياراتك» (a new cart copied from it). Only for a request that takes finishes (`finishesOpen`).
 */
export default function FinishesButton({ locale, t, requestId, set, className, id }: { locale: Locale; t: Dict; requestId: string; set: RequestChoices | null; className: string; id: string }) {
  const label = finishesAction(set, t.v4espaces.cx.fin)
  if (set?.status === 'sent') {
    return (
      <Link href={`/${locale}/citoyen/projet?demande=${requestId}`} className={className} id={id}>
        {label}
      </Link>
    )
  }
  return (
    <form action={pickProjectAction} className="cx-rq-pick">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="request_id" value={requestId} />
      <button type="submit" className={className} id={id}>
        {label}
      </button>
    </form>
  )
}
