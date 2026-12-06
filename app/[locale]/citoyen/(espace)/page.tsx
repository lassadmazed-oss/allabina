import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import IqtirahiCard from '@/components/IqtirahiCard'
import { HousingStatusPill } from '@/components/status'
import Icon, { type IconName } from '@/components/Icon'
import { Card, Empty, Flash, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { logoutAction } from '@/lib/actions/auth'
import { markNotificationsReadAction } from '@/lib/actions/citizen-portal'
import { displayPhone } from '@/lib/citizens'
import { requireCitizen } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { notificationLine, type NotificationRow as BellRow } from '@/lib/notifications'
import { getFinishingLevels } from '@/lib/project-queries'
import { getCitizenFeedback } from '@/lib/iqtirahi-queries'
import { getGovernorates } from '@/lib/queries'
import { isStage } from '@/lib/simulator'
import { emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'
import NotificationLink from '@/components/NotificationLink'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.myDossier }
}

type RequestRow = { id: string; ref: string; housing_type: string; governorate_code: string; status: string; created_at: string }
type NotificationRow = { id: number; kind: string; request_id: string | null; payload: { ref?: string; status?: string }; link: string | null; read_at: string | null; created_at: string }
type SimulationRow = {
  id: string
  housing_type: string
  area_m2: number
  floors: number
  finishing_level_code: string | null
  /** المحاكاة منذ 18/11/2026 تحمل مرحلة الإنجاز؛ ما قبلها مستوى التشطيب */
  completion_stage: string | null
  result: { low?: number; high?: number }
  created_at: string
}

/**
 * ملفّي: مطالبي، إشعاراتي ومحاكاتي. كلّ قراءة هنا مقيَّدة بمعرّف الملفّ
 * القادم من الجلسة — لا شيء يُقرأ بمعرّف من العنوان.
 */
/** إشعارات المطلب القديمة: جملتها «مطلبك DEM-…: …» */
const REQUEST_KINDS = new Set(['request_status', 'details_request', 'client_offer'])

export default async function CitizenHome({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const [{ data: me }, { data: requestData }, { data: notificationData }, { data: simulationData }, governorates, levels, feedback] = await Promise.all([
    sb().from('citizens').select('email, phone').eq('id', session.citizenId).maybeSingle(),
    sb().from('housing_requests').select('id, ref, housing_type, work_kind, linear_meters, space_kind, governorate_code, status, created_at').eq('citizen_id', session.citizenId).order('created_at', { ascending: false }),
    // إشعارات الحريف برك (04/12/2026، صاحب المشروع على إشعارات الإدارة اللي طلعت هنا: «اعملها»): متاع الشركة
    // والإدارة في فضاءاتهم (الخانة space، 20270318140000_notifs_espace.sql)
    sb().from('notifications').select('id, kind, request_id, payload, link, read_at, created_at').eq('user_id', session.userId).eq('space', 'client').order('created_at', { ascending: false }).limit(12),
    sb()
      .from('housing_simulations')
      .select('id, housing_type, area_m2, floors, finishing_level_code, completion_stage, result, created_at')
      .eq('citizen_id', session.citizenId)
      .order('created_at', { ascending: false })
      .limit(10),
    getGovernorates(),
    getFinishingLevels(),
    getCitizenFeedback(session.citizenId),
  ])
  const requests = (requestData ?? []) as RequestRow[]
  const notifications = (notificationData ?? []) as NotificationRow[]
  const simulations = (simulationData ?? []) as SimulationRow[]
  const unread = notifications.filter((n) => !n.read_at).length
  const statusLabel = (status: string | undefined) => (status ? ((t.requests.status as Record<string, string>)[status] ?? status) : '')

  // «فضائي» على طريقة «Mon espace» في مزاد (صاحب المشروع، 03/12/2026): بطاقة الحساب فوق، ثمّ بطاقة لكلّ باب —
  // أيقونة، عنوان، جملة، و↗. «افتح شركتك» للحريف، و«فضاء شركتي» للّي عندو شركة. المطالب والإشعارات والمحاكاة
  // يقعدو تحت كيما هوما ("آخر الحركة")، والبطاقات توصل ليهم.
  const c = t.spaceCards
  const cards: { id: string; href: string; icon: IconName; title: string; body: string; badge?: number }[] = [
    { id: 'requests', href: '#requests', icon: 'file', ...c.requests },
    { id: 'new', href: `${base}/demandes/nouvelle`, icon: 'plus', ...c.newRequest },
    { id: 'start', href: `/${locale}/commencer`, icon: 'helmet', ...c.start },
    { id: 'project', href: `${base}/projet`, icon: 'home', ...c.project },
    { id: 'simulations', href: '#simulations', icon: 'calc', ...c.simulations },
    { id: 'notifications', href: '#notifications', icon: 'bell', ...c.notifications, badge: unread || undefined },
    { id: 'profile', href: `${base}/profil`, icon: 'user', ...c.profile },
    session.supplierId ? { id: 'company', href: `/${locale}/fournisseur`, icon: 'store', ...c.myCompany } : { id: 'company', href: `/${locale}/pro`, icon: 'store', ...c.openCompany },
  ]
  const phone = (me?.phone as string | null | undefined) ?? null

  return (
    <>
      <section id="space-account" className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden className="display grid size-14 shrink-0 place-items-center rounded-full bg-brand text-2xl font-extrabold text-white">
            {session.fullName.trim().charAt(0) || '·'}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="display truncate text-2xl font-extrabold text-ink">{session.fullName}</span>
              <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-white">{c.role}</span>
            </p>
            {phone && <p className="num mt-0.5 text-sm text-muted">{ltr(`+216 ${displayPhone(phone)}`)}</p>}
          </div>
        </div>
        <form action={logoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <button id="space-logout" type="submit" className={`${btnGhost} ${btnSmall}`}>
            <Icon name="logout" className="size-4" />
            {t.common.logout}
          </button>
        </form>
      </section>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {/* من ما كتبش إيميله نذكّروه: الديفي والمعاملة الكلّ بالإيميل (28/11/2026)، وبيه يرجّع حسابو وحدو (23/11/2026) */}
      {me && !me.email && (
        <div id="add-email" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-light bg-gold-soft px-4 py-3">
          <p className="min-w-0 text-sm leading-6 text-ink">
            <span className="display font-bold text-brand-deep">{t.space.addEmailTitle}:</span> {t.space.addEmailBody}
          </p>
          <Link id="add-email-open" href={emailStep(locale, base)} className={`${btnPrimary} ${btnSmall}`}>
            {t.space.addEmailCta}
          </Link>
        </div>
      )}

      <p className="mb-3 text-xs font-bold tracking-[0.18em] text-muted uppercase">{c.eyebrow}</p>
      <ul id="space-cards" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {cards.map((card) => (
          <li key={card.id}>
            <Link id={`space-card-${card.id}`} href={card.href} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-4 transition hover:border-brand hover:shadow-sm sm:p-5">
              <span className="flex items-start justify-between gap-3">
                <span className="relative grid size-11 place-items-center rounded-full bg-brand text-white">
                  <Icon name={card.icon} className="size-5" />
                  {card.badge !== undefined && <span className="num absolute -end-1 -top-1 grid min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-white">{card.badge}</span>}
                </span>
                <span aria-hidden className="text-muted transition group-hover:text-brand"><Icon name="external" className="size-5" /></span>
              </span>
              <span className="display mt-3 block text-sm font-extrabold text-ink sm:mt-4 sm:text-base">{card.title}</span>
              <span className="mt-1 block text-xs leading-5 text-muted sm:text-sm sm:leading-6">{card.body}</span>
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 mb-3 text-xs font-bold tracking-[0.18em] text-muted uppercase">{c.recent}</h2>
      <IqtirahiCard locale={locale} t={t} history={feedback} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div id="requests" className="scroll-mt-24">
        <Card title={t.space.myRequests}>
          {requests.length === 0 ? (
            <Empty>{t.space.noRequests}</Empty>
          ) : (
            <ul className="grid gap-2">
              {requests.map((r) => (
                <li key={r.id}>
                  <Link href={`${base}/demandes/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 transition hover:border-brand">
                    <span className="min-w-0">
                      <span className="num font-bold text-brand">{ltr(r.ref)}</span>
                      <span className="ms-2 text-sm text-ink-soft">
                        {workLabel(r, t)} · {nameOf(locale, governorates.find((g) => g.code === r.governorate_code))}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <HousingStatusPill status={r.status} t={t} />
                      <span className="text-xs text-faint">{formatDate(r.created_at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        </div>

        <div id="notifications" className="scroll-mt-24">
        <Card title={t.space.notifications}>
          {notifications.length === 0 ? (
            <Empty>{t.space.noNotifications}</Empty>
          ) : (
            <>
              <ul className="grid gap-2">
                {notifications.map((n) => {
                  // الحالة، التكملة والعرض: «مطلبك DEM-…: …» كيف ما كانت. والباقي (وثيقة، «حضيرتك»…) نفس جملة الجرس —
                  // قبل (29/11/2026) كلّ إشعار عندو مطلب كان يتقرا حالة، و«تقرير جديد في حضيرتك» يطلع «مطلبك DEM-…:» فارغ
                  const line = notificationLine(n as unknown as BellRow, t, locale)
                  const label = REQUEST_KINDS.has(n.kind) ? (
                    <>
                      {t.space.notifRequest} <span className="num">{ltr(n.payload.ref ?? '')}</span>: {n.kind === 'details_request' ? t.space.notifDetails : n.kind === 'client_offer' ? t.clientOffer.notif : statusLabel(n.payload.status)}
                    </>
                  ) : (
                    <>
                      {line.text}
                      {line.ref && <span className="num ms-1">{ltr(line.ref)}</span>}
                    </>
                  )
                  return (
                    <li key={n.id} className={`rounded-lg border px-3 py-2 text-sm ${n.read_at ? 'border-line text-ink-soft' : 'border-gold-light bg-gold-soft font-semibold text-ink'}`}>
                      {/* الصفحة بعينها، والإشعار يتعلّم مقروء في نفس الوقت (03/12/2026، components/NotificationLink.tsx) */}
                      {line.href ? (
                        <NotificationLink id={n.id} href={line.href} locale={locale} read={line.read} className="underline-offset-4 hover:underline">
                          {label}
                        </NotificationLink>
                      ) : (
                        label
                      )}
                      <span className="ms-2 text-xs font-normal text-faint">{formatDate(n.created_at)}</span>
                    </li>
                  )
                })}
              </ul>
              {unread > 0 && (
                <form action={markNotificationsReadAction} className="mt-3">
                  <input type="hidden" name="locale" value={locale} />
                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                    {t.space.markRead}
                  </button>
                </form>
              )}
            </>
          )}
        </Card>
        </div>
      </div>

      <div id="simulations" className="scroll-mt-24">
      <Card title={t.space.mySimulations} className="mt-5">
        {simulations.length === 0 ? (
          <Empty>{t.space.noSimulations}</Empty>
        ) : (
          <ul className="grid gap-2">
            {simulations.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                <span className="min-w-0 text-sm">
                  <span className="font-semibold text-ink">{(t.requests.types as Record<string, string>)[s.housing_type] ?? s.housing_type}</span>
                  <span className="ms-2 text-ink-soft">
                    <span className="num">{formatQuantity(Number(s.area_m2))}</span> {t.projects.squareMeters} ·{' '}
                    {s.completion_stage && isStage(s.completion_stage) ? t.sim.stages[s.completion_stage].name : nameOf(locale, levels.find((l) => l.code === s.finishing_level_code))}
                  </span>
                  <span className="mt-0.5 block text-ink-soft">
                    {t.sim.between} <span className="num font-semibold text-brand">{formatMoney(Number(s.result.low ?? 0), locale)}</span>
                    <AmountWords amount={Number(s.result.low ?? 0)} locale={locale} className="mb-1" />
                    {t.sim.and} <span className="num font-semibold text-brand">{formatMoney(Number(s.result.high ?? 0), locale)}</span>
                    <AmountWords amount={Number(s.result.high ?? 0)} locale={locale} />
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-faint">{formatDate(s.created_at)}</span>
                  <Link href={`${base}/demandes/nouvelle?simulation=${s.id}`} className={`${btnGhost} ${btnSmall}`}>
                    {t.space.useForRequest}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <Link href={`/${locale}/commencer`} className={btnGhost}>
            {t.space.newSimulation}
          </Link>
        </div>
      </Card>
      </div>
    </>
  )
}
