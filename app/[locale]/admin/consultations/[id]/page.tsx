import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import FaciliteRecap from '@/components/FaciliteRecap'
import { Card, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { setConsultationStatusAction } from '@/lib/actions/consultation'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { CONSULT_STATUSES, CONSULT_TONE, consultSource, isConsultStage, isConsultStart, isConsultStatus, readEstimate, readFence } from '@/lib/consultation'
import { readFaciliteSnapshot } from '@/lib/facilite'
import { formatDate, formatMoney, formatQuantity } from '@/lib/format'
import { wilayaPlace } from '@/lib/hasiba'
import { describePool, describePoolShell, poolFromParam } from '@/lib/pool/estimate'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).consultAdmin.title }
}

/** «المنزل الاقتصادي السريع» (15/12/2026): الدار كيما تحسبت في الخادم (lib/actions/maison-eco.ts) */
type HouseRow = {
  design?: string
  design_ar?: string
  design_fr?: string
  size?: number
  plan_ar?: string
  plan_fr?: string
  /** «بالتقسيط» (22/12/2026): both prices, TTC (lib/facilite.ts) */
  facilite?: unknown
  pool?: string | null
  /** 'shell' since 16/12/2026: the pool's concrete structure only, at a fixed price */
  pool_kind?: 'shell' | null
  /** his catalogue picks for this house (16/12/2026), priced on its m², HT */
  choices?: { ref?: string; name?: string; company?: string; qty?: number; mode?: string; amount?: number }[]
  choices_total?: number
  total?: number
  query?: string
  /** 17/12/2026, the models by plot size: its plot («20x25») and its annex (Kerkennah's pool house) */
  plot?: string
  annex?: { ar?: string; fr?: string; m2?: number } | null
}

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/**
 * طلب استشارة واحد (05/12/2026): شكون، رقمو، وين وصل ووقتاش يبدا، والتقدير اللي حسبتو الحاسبة (من… إلى…، بحروفو)،
 * ورابط يحلّ نفس التقدير في الحاسبة. الحالة: «كلّمناه» · «سكّر الطلب» · «رجّعو جديد» — الجواب فوق. ما يتمحى.
 */
export default async function ConsultationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.consultAdmin
  await requireStaff(locale, 'citizens.requests')
  if (!isUuid(id)) notFound()

  const [{ data: row }, governorates] = await Promise.all([
    sb()
      .from('consultation_requests')
      .select('id, full_name, phone, project_stage, start_when, estimate, citizen_id, status, handled_at, created_at, source, house, ref, handler:users!consultation_requests_handled_by_fkey(full_name)')
      .eq('id', id)
      .maybeSingle(),
    getGovernorates(),
  ])
  if (!row) notFound()
  const r = row as unknown as {
    id: string
    full_name: string
    phone: string
    project_stage: string | null
    start_when: string | null
    estimate: unknown
    source: string
    house: HouseRow | null
    ref: string | null
    citizen_id: string | null
    status: string
    handled_at: string | null
    created_at: string
    handler: { full_name: string } | null
  }
  const estimate = readEstimate(r.estimate)
  const fence = readFence(r.estimate)
  const house = r.source === 'maison_eco' ? r.house : null
  const housePool = house ? poolFromParam(house.pool ?? null) : null
  const houseFacilite = house ? readFaciliteSnapshot(house.facilite) : null
  const status = isConsultStatus(r.status) ? r.status : 'new'
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  const typeName = estimate && estimate.type in t.requests.types ? t.requests.types[estimate.type as keyof typeof t.requests.types] : null
  const stageName = estimate && estimate.stage in t.sim.stages ? t.sim.stages[estimate.stage as keyof typeof t.sim.stages].name : null
  const wilaya = estimate?.wilaya ? wilayaPlace(governorates, estimate.wilaya) : null
  const next = CONSULT_STATUSES.filter((s) => s !== status)
  const label = { new: c.reopen, called: c.markCalled, closed: c.markClosed } as const

  return (
    <>
      {/* compact (owner 08/12/2026): no lede (the frame's arrow goes back) */}
      <PageHead kicker={c.title} title={r.full_name} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <dl id="consult-detail" className="grid gap-2 text-sm">
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.status}</dt>
              <dd>
                <Pill tone={CONSULT_TONE[status]}>{c.statuses[status]}</Pill>
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.phone}</dt>
              <dd>
                <a href={`tel:${r.phone}`} dir="ltr" className="num font-semibold text-brand underline-offset-4 hover:underline">
                  {displayPhone(r.phone)}
                </a>
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.source}</dt>
              <dd className="font-semibold">{r.source === 'simulator' ? c.sources.simulator : <Pill tone={r.source === 'call_me' ? 'green' : 'gold'}>{c.sources[consultSource(r.source)]}</Pill>}</dd>
            </div>
            {r.ref && (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{c.ref}</dt>
                <dd id="consult-ref" dir="ltr" className="num font-semibold">
                  {r.ref}
                </dd>
              </div>
            )}
            {/* «كلّموني»: اسم ورقم برك، بلا الأسئلة الزوز */}
            {r.source === 'simulator' && (
              <>
                <div className="flex flex-wrap justify-between gap-3">
                  <dt className="text-muted">{c.stage}</dt>
                  <dd className="font-semibold">{r.project_stage && isConsultStage(r.project_stage) ? t.consult.stages[r.project_stage] : '—'}</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-3">
                  <dt className="text-muted">{c.start}</dt>
                  <dd className="font-semibold">{r.start_when && isConsultStart(r.start_when) ? t.consult.starts[r.start_when] : '—'}</dd>
                </div>
              </>
            )}
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.when}</dt>
              <dd className="text-muted">{formatDate(r.created_at)}</dd>
            </div>
            {r.handled_at && (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{c.handled}</dt>
                <dd className="text-muted">
                  {formatDate(r.handled_at)}
                  {r.handler ? ` · ${r.handler.full_name}` : ''}
                </dd>
              </div>
            )}
            {r.citizen_id && (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{c.account}</dt>
                <dd>
                  <Link href={`/${locale}/admin/clients/${r.citizen_id}`} className="text-brand underline-offset-4 hover:underline">
                    {r.full_name}
                  </Link>
                </dd>
              </div>
            )}
          </dl>

          <div id="consult-actions" className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {next.map((s) => (
              <form key={s} action={setConsultationStatusAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={s} />
                <button type="submit" className={s === 'called' ? btnPrimary : btnGhost}>
                  {label[s]}
                </button>
              </form>
            ))}
          </div>
        </Card>

        {house ? (
          <Card title={c.house}>
            <div id="consult-house" className="grid gap-2 text-sm">
              <p className="font-semibold">
                {(locale === 'fr' ? house.design_fr : house.design_ar) ?? house.design ?? '—'}
                {house.size ? (
                  <>
                    {' · '}
                    <span className="num">{formatQuantity(house.size)}</span> {t.projects.squareMeters}
                  </>
                ) : null}
              </p>
              {house.plot && /^\d+x\d+$/.test(house.plot) && (
                <p>
                  <span className="text-muted">{locale === 'fr' ? 'Terrain' : 'قياس الأرض'}: </span>
                  <bdi dir="ltr" className="num">
                    {house.plot.replace('x', '×')} m
                  </bdi>
                </p>
              )}
              {house.annex && typeof house.annex.m2 === 'number' && (
                <p>
                  <span className="text-muted">{(locale === 'fr' ? house.annex.fr : house.annex.ar) ?? '—'}: </span>
                  <span className="num">{formatQuantity(house.annex.m2)}</span> {t.projects.squareMeters}
                </p>
              )}
              {(house.plan_ar || house.plan_fr) && (
                <p>
                  <span className="text-muted">{c.housePlan}: </span>
                  {locale === 'fr' ? house.plan_fr : house.plan_ar}
                </p>
              )}
              {housePool && (
                <p>
                  <span className="text-muted">{c.housePool}: </span>
                  {house?.pool_kind === 'shell' ? describePoolShell(housePool, locale) : describePool(housePool, locale)}
                </p>
              )}
              {Array.isArray(house.choices) && house.choices.length > 0 && (
                <div id="consult-house-choices" className="grid gap-1">
                  <p className="text-muted">{c.houseChoices}:</p>
                  <ul className="grid gap-1">
                    {house.choices.map((x, i) => (
                      <li key={`${x.ref ?? ''}-${i}`} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {x.name ?? x.ref ?? '—'}
                          {x.company ? <span className="text-muted"> · {x.company}</span> : null}
                          {typeof x.qty === 'number' && x.mode !== 'fixed' ? (
                            <span className="text-muted">
                              {' '}
                              · <span className="num">{formatQuantity(x.qty)}</span>
                              {x.mode === 'area' ? ` ${t.projects.squareMeters}` : ''}
                            </span>
                          ) : null}
                        </span>
                        {typeof x.amount === 'number' && (
                          <span className="text-end">
                            <span className="num font-semibold">{formatMoney(x.amount, locale)}</span>
                            <AmountWords amount={x.amount} locale={locale} className="text-xs font-normal" />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {typeof house.choices_total === 'number' && (
                    <p className="font-semibold">
                      {c.houseChoicesTotal}: <span className="num">{formatMoney(house.choices_total, locale)}</span>
                      <AmountWords amount={house.choices_total} locale={locale} className="text-xs font-normal" />
                    </p>
                  )}
                </div>
              )}
              {typeof house.total === 'number' && (
                <>
                  <p className="text-xs text-muted">
                    {c.houseTotal} · {c.houseTax}
                  </p>
                  <p className="display text-lg font-extrabold text-brand-deep">
                    <span className="num">{formatMoney(house.total, locale)}</span>
                    <AmountWords amount={house.total} locale={locale} className="text-xs font-normal" />
                  </p>
                </>
              )}
              {houseFacilite && <FaciliteRecap id="consult-house-facilite" plan={houseFacilite} locale={locale} />}
              {house.query && (
                <Link href={`/${locale}/maison-eco?${house.query}&step=plan`} className={`${btnGhost} mt-2 w-full sm:w-auto`}>
                  {c.openHouse}
                </Link>
              )}
            </div>
          </Card>
        ) : (
          <Card title={c.estimate}>
            {estimate ? (
              <div id="consult-estimate" className="grid gap-2 text-sm">
                <p className="font-semibold">
                  {typeName ?? '—'} · <span className="num">{formatQuantity(estimate.area)}</span> {t.projects.squareMeters} · <span className="num">{floorLabel(estimate.floors)}</span>
                  {stageName ? ` · ${stageName}` : ''}
                  {wilaya ? ` · ${nameOf(locale, wilaya)}` : ''}
                </p>
                <p className="text-xs text-muted">{estimate.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}</p>
                <p className="display text-lg font-extrabold text-brand-deep">
                  {t.sim.between} <span className="num">{formatMoney(estimate.low, locale)}</span>
                  <AmountWords amount={estimate.low} locale={locale} className="mb-1 text-xs font-normal" />
                  {t.sim.and} <span className="num">{formatMoney(estimate.high, locale)}</span>
                  <AmountWords amount={estimate.high} locale={locale} className="text-xs font-normal" />
                </p>
                {estimate.query && (
                  <Link href={`/${locale}/simulateur?${estimate.query}#sim-steps`} className={`${btnGhost} mt-2 w-full sm:w-auto`}>
                    {c.openSim}
                  </Link>
                )}
              </div>
            ) : fence ? (
              <p id="consult-fence" className="text-sm font-semibold">
                {t.works.kinds.cloture} · <span className="num">{formatQuantity(fence.ml)}</span> {t.works.mlUnit}
              </p>
            ) : (
              <p className="text-sm text-muted">{c.noEstimate}</p>
            )}
          </Card>
        )}
      </div>
    </>
  )
}
