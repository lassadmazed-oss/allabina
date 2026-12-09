import Link from 'next/link'
import { houseImage } from '@/components/espaces/homes'
import { pickProjectAction } from '@/lib/actions/board'
import type { FinishRequest } from '@/lib/client-space'
import type { RequestChoices } from '@/lib/finishes'
import { formatDate, formatMoney, formatNumber, formatQuantity } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { workLabel } from '@/lib/work-kinds'

type Gov = { code: string; name_ar: string; name_fr: string }

/** the state chip, in the colours of «وثائقي»: yellow = at the team, green = going on */
const TONE: Record<string, string> = { missing_documents: 'is-open', accepted_conditional: 'is-accepted', in_progress: 'is-accepted' }

/** where: the city he typed, else the governorate */
export const placeOf = (r: Pick<FinishRequest, 'city' | 'governorate_code'>, governorates: readonly Gov[], locale: Locale): string | null => {
  const gov = governorates.find((g) => g.code === r.governorate_code)
  return r.city ?? (gov ? nameOf(locale, gov) : null)
}

/** «DEM-00002 · فيلا · المنستير»: the project in one line (the place may be typed in the other language: isolated) */
export function ProjectLine({ r, place, t }: { r: FinishRequest; place: string | null; t: Dict }) {
  return (
    <>
      <span className="num" dir="ltr">
        {r.ref}
      </span>
      {' · '}
      {workLabel(r, t)}
      {place ? (
        <>
          {' · '}
          <bdi>{place}</bdi>
        </>
      ) : null}
    </>
  )
}

/**
 * «لأيّا مشروع؟» (owner, 08/12/2026, finishes per project): his requests that take finishes, one row each — its photo,
 * DEM · type · m² · city · date, the state chip, and its finishes («N قطعة · X د.ت», sent or in the cart) or «اختار
 * التشطيبات». A row with finishes opens them; another one ties the cart to that request (pickProjectAction, which asks
 * first when the cart already holds pieces).
 */
export default function ProjectPicker({
  locale,
  t,
  requests,
  choices,
  governorates,
  current,
  states,
}: {
  locale: Locale
  t: Dict
  requests: readonly FinishRequest[]
  choices: ReadonlyMap<string, RequestChoices>
  governorates: readonly Gov[]
  /** the request to mark (the cart's, or the one just sent) */
  current?: string | null
  /** each request's word and tone from the client's journey (journey.ts): the same as «مشروعي» */
  states?: ReadonlyMap<string, { word: string; tone: string }>
}) {
  const fin = t.v4espaces.cx.fin
  const statusLabels = t.requests.status as Record<string, string>
  const base = `/${locale}/citoyen/projet`
  return (
    <ul className="cx-pp" id="cx-pick-list">
      {requests.map((r) => {
        const set = choices.get(r.id) ?? null
        const kind = r.work_kind && r.work_kind !== 'construction' ? r.work_kind : r.housing_type
        const area = r.desired_area_m2 ? `${formatQuantity(Number(r.desired_area_m2))} ${t.projects.squareMeters}` : null
        const body = (
          <>
            <span className="cx-pp-img">
              {/* eslint-disable-next-line @next/next/no-img-element -- the project's photo by its kind, decorative */}
              <img src={houseImage(kind).replace('-800.webp', '-480.webp')} alt="" loading="lazy" decoding="async" />
            </span>
            <span className="cx-pp-txt">
              <b>
                <ProjectLine r={r} place={placeOf(r, governorates, locale)} t={t} />
              </b>
              <small>
                {area ? <>{area} · </> : null}
                <span className="num">{formatDate(r.created_at.slice(0, 10))}</span>
              </small>
            </span>
            <span className="cx-pp-end">
              <em className={`cx-state ${states?.get(r.id)?.tone ?? TONE[r.status] ?? 'is-sent'}`}>{states?.get(r.id)?.word ?? statusLabels[r.status] ?? r.status}</em>
              {set && set.pieces > 0 ? (
                <small className={`cx-pp-set${set.status === 'sent' ? ' is-sent' : ''}`}>
                  {fill(fin.line, { n: formatNumber(set.pieces), total: formatMoney(set.amount, locale) })} · {set.status === 'sent' ? fin.sent : fin.cart}
                </small>
              ) : (
                <small className="cx-pp-go">{fin.pick}</small>
              )}
            </span>
          </>
        )
        const on = r.id === current ? ' is-on' : ''
        return (
          <li key={r.id}>
            {set?.status === 'sent' ? (
              <Link href={`${base}?demande=${r.id}`} className={`cx-pp-row${on}`} id={`cx-pick-${r.ref}`}>
                {body}
              </Link>
            ) : set ? (
              <Link href={base} className={`cx-pp-row${on}`} id={`cx-pick-${r.ref}`}>
                {body}
              </Link>
            ) : (
              <form action={pickProjectAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={r.id} />
                <button type="submit" className={`cx-pp-row${on}`} id={`cx-pick-${r.ref}`}>
                  {body}
                </button>
              </form>
            )}
          </li>
        )
      })}
    </ul>
  )
}
