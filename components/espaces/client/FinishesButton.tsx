import Link from 'next/link'
import { pickProjectAction } from '@/lib/actions/board'
import type { RequestChoices } from '@/lib/finishes'
import type { Dict, Locale } from '@/lib/i18n'
import { finishesAction } from './finishes-action'

/**
 * The one clear way to a request's finishes (owner 09/12/2026, point 2: «a clear اختار حاجاتك / بدّل اختياراتك
 * button on every request, and in the home popup»): «اختار حاجاتك» ties his cart to this request and opens it,
 * «بدّل اختياراتك» opens the cart that is already this request's, «شوف اختياراتك» shows what he sent (read-only:
 * the team handles a change, lib/finishes.ts). Only for a request that takes finishes (`finishesOpen`).
 */
export default function FinishesButton({ locale, t, requestId, set, className, id }: { locale: Locale; t: Dict; requestId: string; set: RequestChoices | null; className: string; id: string }) {
  const label = finishesAction(set, t.v4espaces.cx.fin)
  const base = `/${locale}/citoyen`
  if (set) {
    return (
      // a cart: «اختياراتي» with the catalogue open over it — on his cart when it holds pieces (owner 09/12/2026, point 4)
      <Link href={set.status === 'sent' ? `${base}/projet?demande=${requestId}` : `${base}/projet?catalogue=${set.pieces > 0 ? 'panier' : '1'}`} className={className} id={id}>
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
