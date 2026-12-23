import { notFound } from 'next/navigation'
import { Btn, Facts, PageHead, Pill } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { adminNavItems } from '@/lib/admin-nav'
import { requireStaff } from '@/lib/auth'
import { fillText, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { KEEP_DAYS, personKey } from '@/lib/stats'
import { governorateNames, itemNames, loadPerson, type PersonVisit } from '@/lib/stats-data'
import { dayOf, duration, eventName, hourOf, pageName, placeName, sourceName, when } from '@/lib/stats-labels'
import '@/styles/v4/statistiques.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  // الاسم ما يدخلش في عنوان النافذة
  return { title: statsTexts(toLocale((await params).locale)).tabs.people }
}

/** ملفّ واحد (23/12/2026): معلوماتو الكلّ، مطالبو، كلّ دخلة بالصفحات اللي شافها ووقتها، وشنوّة عمل خطوة بخطوة */
export default async function StatisticsPersonPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const session = await requireStaff(locale, 'stats.read')
  const key = personKey(id)
  if (!key) notFound()
  const x = statsTexts(locale)
  const t = getDict(locale)
  const base = `/${locale}/admin`
  const [p, places, nav] = await Promise.all([loadPerson(key.kind, key.id), governorateNames(locale), adminNavItems(session, t, base)])
  if (!p) notFound()
  const { user, citizen, supplier } = p
  const names = await itemNames(p.visits.flatMap((v) => v.site_views.flatMap((w) => (w.item ? [`${w.page} ${w.item}`] : []))), locale)
  const actions = { ...(t.journal.actions as Record<string, string>), ...espAdmin(locale).journal } as Record<string, string>
  const types = t.requests.types as Record<string, string>
  const has = (right: string) => session.permissions.has(right)

  const name = user?.full_name ?? citizen?.full_name ?? supplier?.contact_name ?? supplier?.company_name ?? ''
  const phone = user?.phone ?? citizen?.phone ?? supplier?.phone
  const email = user?.email ?? citizen?.email ?? supplier?.email
  const gov = citizen?.governorate_code ?? supplier?.governorate_code
  const address = citizen?.address ?? supplier?.address
  const since = user?.created_at ?? citizen?.created_at ?? supplier?.created_at ?? null
  const isStaff = user?.kind === 'staff'

  const facts: { label: string; value: React.ReactNode }[] = []
  const add = (label: string, value: React.ReactNode) => {
    if (value !== null && value !== undefined && value !== '') facts.push({ label, value })
  }
  add(x.f.phone, phone ? <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{ltr(phone)}</a> : x.nothing)
  if (supplier?.whatsapp && supplier.whatsapp !== phone) add(x.f.whatsapp, ltr(supplier.whatsapp))
  add(x.f.email, email ? <span dir="ltr">{email}</span> : x.nothing)
  if (supplier) {
    add(x.f.company, <bdi>{supplier.company_name}</bdi>)
    if (supplier.contact_name && supplier.contact_name !== name) add(x.f.contact, <bdi>{supplier.contact_name}</bdi>)
    if (supplier.website) add(x.f.website, <span dir="ltr">{supplier.website}</span>)
  }
  add(x.f.governorate, gov ? (places.get(gov) ?? gov) : null)
  add(x.f.address, address ? <bdi>{address}</bdi> : null)
  // الدور للفريق برك: الحريف والشركة نوعهم مكتوب الفوق
  if (isStaff && p.roles.length > 0) add(x.f.roles, p.roles.map((r) => (locale === 'fr' ? r.name_fr : r.name_ar)).join(' · '))
  add(x.f.since, since ? <span className="num">{when(since)}</span> : null)
  add(x.f.login, user ? p.lastLogin ? <span className="num">{when(p.lastLogin)}</span> : x.never : null)
  add(x.f.seen, p.visits[0] ? <span className="num">{when(p.visits[0].last_at)}</span> : null)
  if (user) add(x.f.visits, fillText(x.times, { n: formatNumber(p.visitsTotal) }))
  if (citizen?.phone_verified_at) add(x.f.verified, <span className="num">{dayOf(citizen.phone_verified_at)}</span>)
  if (user?.locale) add(x.f.lang, x.langs[user.locale] ?? user.locale)
  if (p.consultations > 0) add(x.f.consultations, formatNumber(p.consultations))
  if (p.leads > 0) add(x.f.leads, formatNumber(p.leads))
  if (p.articles > 0) add(x.f.articles, formatNumber(p.articles))

  const place = (v: PersonVisit) => (v.country ? placeName(`${v.country}${v.region ? `:${v.region}` : ''}`, locale, places) : null)
  /** الصفحات والأفعال متاع دخلة، بالوقت */
  const trail = (v: PersonVisit) =>
    [
      ...v.site_views.map((w) => ({ at: w.at, view: w, event: null })),
      ...v.site_events.map((e) => ({ at: e.at, view: null, event: e })),
    ].sort((a, b) => a.at.localeCompare(b.at) || (a.view ? -1 : 1))

  return (
    <>
      <PageHead
        back={{ href: `${base}/statistiques/gens`, label: x.back }}
        title={<bdi>{name}</bdi>}
        sub={
          <span className="st-types">
            {(citizen || user?.kind === 'citizen') && <Pill>{x.type.client}</Pill>}
            {(supplier || user?.kind === 'supplier') && <Pill tone="gold">{x.type.company}</Pill>}
            {isStaff && <Pill tone="info">{x.type.team}</Pill>}
            <Pill tone={!user ? 'warn' : user.status === 'active' ? 'ok' : 'bad'}>{!user ? x.noAccount : user.status === 'active' ? x.active : x.stoppedAccount}</Pill>
          </span>
        }
        action={
          <span className="st-open">
            {citizen && has('citizens.read') && (
              <Btn kind="line" size="sm" href={`${base}/clients/${citizen.id}`}>
                {fillText(x.openClient, { ref: ltr(citizen.ref) })}
              </Btn>
            )}
            {supplier && has('suppliers.read') && (
              <Btn kind="line" size="sm" href={`${base}/fournisseurs/${supplier.id}`}>
                {fillText(x.openCompany, { ref: ltr(supplier.ref) })}
              </Btn>
            )}
            {isStaff && user && has('users.manage') && (
              <Btn kind="line" size="sm" href={`${base}/utilisateurs/${user.id}`}>
                {x.openTeam}
              </Btn>
            )}
          </span>
        }
      />
      <Fit className="st-box" label={name}>
        <div className="st-grid st-grid--person">
          <section id="person-info" className="st-panel">
            <h2 className="st-h">{x.info}</h2>
            <Facts items={facts} />
          </section>

          <section id="person-visits" className="st-panel st-panel--tall">
            <h2 className="st-h">
              {x.entries} <small>{fillText(x.entriesHint, { n: KEEP_DAYS })}</small>
            </h2>
            {p.visits.length === 0 ? (
              <p className="st-none">{x.entriesNone}</p>
            ) : (
              <ol className="st-visits">
                {p.visits.map((v, i) => (
                  <li key={v.id}>
                    <details open={i === 0}>
                      <summary>
                        <b className="num">{when(v.started_at)}</b>
                        <span>
                          {fillText(x.viewsN, { n: formatNumber(v.site_views.length) })} · {duration(v.site_views.reduce((n, w) => n + w.seconds, 0), locale)}
                        </span>
                        <small>{[x.device[v.device] ?? v.device, place(v), sourceName(v.source, locale)].filter(Boolean).join(' · ')}</small>
                      </summary>
                      <ol className="st-trail">
                        {trail(v).map((s, n) =>
                          s.view ? (
                            <li key={n}>
                              <span className="num">{hourOf(s.at)}</span>
                              <span>
                                {pageName(s.view.page, locale, nav)}
                                {s.view.item && (
                                  <>
                                    {' '}
                                    <bdi>{names.get(`${s.view.page} ${s.view.item}`) ?? s.view.item}</bdi>
                                  </>
                                )}
                              </span>
                              <small>{s.view.seconds > 0 ? duration(s.view.seconds, locale) : ''}</small>
                            </li>
                          ) : (
                            <li key={n} className="is-act">
                              <span className="num">{hourOf(s.at)}</span>
                              <span>{eventName(s.event?.name ?? '', s.event?.step ?? null, locale)}</span>
                              <small />
                            </li>
                          ),
                        )}
                      </ol>
                    </details>
                  </li>
                ))}
              </ol>
            )}
            {p.visitsTotal > p.visits.length && <p className="st-none">{fillText(x.entriesMore, { n: formatNumber(p.visits.length), t: formatNumber(p.visitsTotal) })}</p>}
          </section>

          <section id="person-actions" className="st-panel st-panel--tall">
            <h2 className="st-h">{x.actions}</h2>
            {p.actions.length === 0 ? (
              <p className="st-none">{x.actionsNone}</p>
            ) : (
              <ol className="st-acts">
                {p.actions.map((a) => (
                  <li key={a.id}>
                    <small className="num">{when(a.created_at)}</small>
                    <span>
                      <b>{actions[a.action] ?? ltr(a.action)}</b>
                      {a.note && <bdi>{a.note.slice(0, 160)}</bdi>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {p.actions.length >= 150 && <p className="st-none">{fillText(x.actionsMore, { n: formatNumber(p.actions.length) })}</p>}
          </section>

          {citizen && (
            <section id="person-requests" className="st-panel">
              <h2 className="st-h">{x.requests}</h2>
              {p.requests.length + p.simulations.length === 0 ? (
                <p className="st-none">{x.requestsNone}</p>
              ) : (
                <ul className="st-acts">
                  {p.requests.map((r) => (
                    <li key={r.id}>
                      <small className="num">{dayOf(r.created_at)}</small>
                      <span>
                        <b>
                          {has('citizens.read') ? <a href={`${base}/demandes/${r.id}`}>{ltr(r.ref)}</a> : ltr(r.ref)} · {types[r.housing_type] ?? r.housing_type}
                          {r.desired_area_m2 ? ` · ${formatQuantity(r.desired_area_m2)} ${t.projects.squareMeters}` : ''}
                        </b>
                        <span>
                          {(t.requests.status as Record<string, string>)[r.status] ?? r.status}
                          {r.project ? ` · ${fillText(x.project, { ref: ltr(r.project.ref) })}` : ''}
                        </span>
                      </span>
                    </li>
                  ))}
                  {p.simulations.map((s) => (
                    <li key={s.id}>
                      <small className="num">{dayOf(s.created_at)}</small>
                      <span>
                        <b>{x.estimate}</b>
                        <span>
                          {types[s.housing_type] ?? s.housing_type} · {formatQuantity(s.area_m2)} {t.projects.squareMeters}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </Fit>
    </>
  )
}
