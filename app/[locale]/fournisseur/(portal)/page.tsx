import Link from 'next/link'
import Icon from '@/components/Icon'
import NotificationLink from '@/components/NotificationLink'
import RenewalNotice from '@/components/RenewalNotice'
import CopyLink from '@/components/partenaire/CopyLink'
import { CompletionBar, Kpi } from '@/components/partenaire/PartnerParts'
import { Card, Flash, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import { requireSupplier } from '@/lib/auth'
import { hintOf, whatsappShare } from '@/lib/esp-partenaire'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { ep } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'
import { getMyNotifications } from '@/lib/notification-queries'
import { pageStateOf } from '@/lib/partner-page'
import { getRenewalState } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { SITE_URL } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).dash.title }
}

/**
 * P1 «لوحة الانطلاق» (07/12/2026، «استوديو التصميم»): أوّل ما يدخل صاحب الشركة ولّا المعماري يلقى كلّ شي بسيط
 * ومشجّع — شريط الاكتمال بتلميح الخطوة الجاية وزرّ ذهبي واحد، ثلاثة أرقام (القطع، الطلبات الجديدة، ظهور الصفحة)،
 * والرابط العمومي النظيف للواتساب. الإشعارات في الجرس، وآخرها تحت.
 *
 * كلّ قراءة بمعرّف شركة الجلسة.
 */
export default async function PartnerDashboard({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  // «إيميلك تأكّد» بعد الرابط (تأكيد الإيميل، 24/11/2026)، وكلّ رسالة توصل لهنا
  const sp = await searchParams
  const t = getDict(locale)
  const e = ep(locale)
  const d = e.dash
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [st, renewal, notifications] = await Promise.all([getPartnerState(session.supplierId, base), getRenewalState(session.supplierId), getMyNotifications(session.userId, t, locale, 'company', 5)])
  const { completion, space } = st
  const architect = space === 'architect'
  const models = architect && st.trade === 'architecte'
  const next = completion.next
  const unread = notifications.filter((n) => !n.read).length

  // الزرّ الذهبي الواحد: قطعة جديدة (المزوّد)، نموذج (المعماري)، مشروع لملفّ الأعمال (المعماري الداخلي)
  const add = space === 'supplier' ? { href: `${base}/articles#quick`, page: `${base}/articles`, label: d.addItem } : models ? { href: `${base}/modeles#quick`, page: `${base}/modeles`, label: d.addModel } : architect ? { href: `${base}/portfolio`, page: `${base}/portfolio`, label: d.addProject } : null
  const state = pageStateOf({ visible: st.visible, requested: !!st.requestedPack })
  const slug = partnerSlug(st.ref)
  const publicUrl = `${SITE_URL}/${locale}/partenaires/${slug}`
  const itemsLabel = space === 'supplier' ? d.kpiItems : models ? d.kpiModels : d.kpiPortfolio
  const itemsValue = st.itemsMax === null ? formatNumber(st.items) : `${formatNumber(st.items)} / ${formatNumber(st.itemsMax)}`
  const requests = space === 'supplier' ? st.newPriceRequests : st.newRequests
  const showsPhone = !!st.packRow?.shows_phone

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RenewalNotice state={renewal} locale={locale} t={t} />

      {/* شريط الاكتمال: «صفحتك جاهزة بنسبة 85%» + التلميح + الزرّ الذهبي */}
      <section id="dash-banner" className="mb-4 grid gap-3 rounded-[20px] border-[1.5px] border-[#f2d77e] bg-gold-soft p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="display text-lg leading-8 font-extrabold text-ink sm:text-xl">{next ? fill(d.welcome, { pct: ltr(`${completion.pct}%`) }) : d.complete}</h1>
            <p id="dash-hint" className="mt-0.5 text-sm leading-6 text-ink-soft">
              {next ? hintOf(next, { space, trade: st.trade, items: st.items }, d.hints) : d.completeHint}
              {next && next.href !== add?.page && (
                <>
                  {' '}
                  <Link id="dash-next" href={next.href} className="font-semibold text-ink underline underline-offset-4">
                    {d.go}
                  </Link>
                </>
              )}
            </p>
          </div>
          {add && (
            <Link id="dash-add" href={add.href} className={btnGold}>
              {add.label}
              <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
            </Link>
          )}
        </div>
        <CompletionBar pct={completion.pct} label={e.page.ready} id="dash-completion" />
      </section>

      {/* ثلاثة أرقام واضحة */}
      <div id="dash-kpis" className="grid gap-3 sm:grid-cols-3">
        {add && (
          <Kpi
            id="kpi-items"
            label={itemsLabel}
            value={itemsValue}
            pill={fill(d.kpiPublished, { n: formatNumber(st.published) })}
            tone={st.published > 0 ? 'green' : 'gray'}
            href={add.page}
            icon={space === 'supplier' ? 'choices' : 'plan'}
          />
        )}
        <Kpi
          id="kpi-requests"
          label={space === 'supplier' ? d.kpiRequests : d.kpiRequestsArchitect}
          value={formatNumber(requests)}
          pill={requests > 0 ? d.kpiReal : d.kpiNone}
          tone={requests > 0 ? 'gold' : 'gray'}
          href={space === 'supplier' ? `${base}/demandes` : `${base}/contacts`}
          icon="users"
        />
        <Kpi
          id="kpi-page"
          label={d.kpiPage}
          value={d.pageState[state]}
          pill={st.visible ? (showsPhone ? d.phoneShown : d.phoneHidden) : e.pack.choose}
          tone={st.visible ? 'green' : state === 'waiting' ? 'amber' : 'gray'}
          href={st.visible ? `${base}/vitrine` : `${base}/abonnement`}
          icon="store"
        />
      </div>

      {/* عاين صفحتك كما يراها الحريف: رابط نظيف للواتساب */}
      <section id="dash-preview" className="mt-4 grid gap-3 rounded-[22px] border border-line bg-surface p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="display text-base font-bold text-ink">{d.previewTitle}</h2>
            <p className="text-sm leading-6 text-muted">{st.visible ? d.previewText : d.previewOff}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link id="dash-open-page" href={`/${locale}/partenaires/${slug}`} target="_blank" rel="noopener" className={`${btnPrimary} ${btnSmall}`}>
              {d.openPage} <span aria-hidden="true">↗</span>
            </Link>
            {st.visible && (
              <a id="dash-share" href={whatsappShare(fill(d.shareText, { company: st.company, url: publicUrl }))} target="_blank" rel="noopener noreferrer nofollow" className={`${btnGhost} ${btnSmall}`}>
                <Icon name="chat" className="size-4" />
                {d.sharePage}
              </a>
            )}
          </div>
        </div>
        <CopyLink id="dash-link" url={publicUrl} label={d.copy} done={d.copied} />
      </section>

      {/* آخر الإشعارات (الجرس فيه الكلّ): «الكلّ» في الجرس يوصل لهنا */}
      {notifications.length > 0 && (
        <Card title={d.notifications} className="mt-6">
          <ul id="dash-notifications" className="grid gap-2">
            {notifications.map((n) => (
              <li key={n.id} className={`rounded-[14px] border px-3 py-2 text-sm ${n.read ? 'border-line text-ink-soft' : 'border-gold-light bg-gold-soft font-semibold text-ink'}`}>
                <NotificationLink id={n.id} href={n.href ?? base} locale={locale} read={n.read} className="underline-offset-4 hover:underline">
                  {n.text} {n.ref && <span className="num">{ltr(n.ref)}</span>}
                </NotificationLink>
                <span className="ms-2 text-xs font-normal text-faint">{formatDate(n.at)}</span>
              </li>
            ))}
          </ul>
          {unread > 0 && (
            <form action={markMyNotificationsReadAction} className="mt-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="back" value={base} />
              <input type="hidden" name="space" value="company" />
              <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                {t.space.markRead}
              </button>
            </form>
          )}
        </Card>
      )}
    </>
  )
}
