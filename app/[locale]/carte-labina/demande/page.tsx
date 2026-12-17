import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import PublicHeader from '@/components/PublicHeader'
import { Ic3d, Ico } from '@/components/ds/parts'
import { requestCardAction } from '@/lib/actions/carte'
import { getSession } from '@/lib/auth'
import { CARD_MONTHS, CARD_PRICE_TTC, cardRenewable, isCardStatus } from '@/lib/carte'
import { activeCardOf, getCardOpenFresh, latestCardOf } from '@/lib/carte-queries'
import { displayPhone } from '@/lib/citizens'
import { currencyLabel, fillText, formatDate, formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { NOINDEX } from '@/lib/seo'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import '@/styles/ds/legal.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-carte.css'

// طلب شخصي: ما يتعدّش لـGoogle
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  return { ...NOINDEX, title: carteText(locale).ask.title }
}

/**
 * «نحبّ البطاقة» ← هذي الشاشة (القطعة الأولى، 11/12/2026؛ «كلّ زرّ شاشة جديدة، والنتيجة فوق»).
 * الزائر يدخل (ولّا يسجّل) ويرجع لهنا؛ حساب بلا فضاء حريف يفتحو بنفس الحساب ويرجع. الحريف يشوف شنوّة باش يطلب
 * (السوم، المدّة، الخلاص كاش، الرقم اللي باش يكلّموه عليه) ويبعث. عندو طلب مفتوح = يشوف حالتو، موش فورم ثاني.
 * ما يتبعثلو حتّى SMS ولا إيميل: الفريق يكلّمو.
 */
export default async function CardRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const here = `/${locale}/carte-labina/demande`
  // Saif 17/12/2026: البطاقة مخبّية — طلب جديد من هنا ما يتحلّش (اللي عندو بطاقة يجدّد من «بطاقتي»)
  if (!(await getCardOpenFresh())) notFound()
  const session = await getSession()
  if (!session) redirect(`/${locale}/citoyen/entrer?next=${encodeURIComponent(here)}`)
  if (!session.citizenId) redirect(`/${locale}/citoyen/inscription?next=${encodeURIComponent(here)}`)
  // القطعة الثانية: عندو بطاقة صالحة = يشوفها في «بطاقتي»، ما يطلبش وحدة أخرى
  if (await activeCardOf(session.citizenId, tunisToday())) redirect(`/${locale}/citoyen/carte`)
  // التجديد (11/12/2026): بطاقتو وفات (موش ملغاة) = يجدّدها من «بطاقتي» بنفس الرقم، موش بطاقة جديدة
  const last = await latestCardOf(session.citizenId, tunisToday())
  if (last && cardRenewable(last, tunisToday())) redirect(`/${locale}/citoyen/carte#bq-renew`)

  const t = getDict(locale)
  const c = carteText(locale)
  const [{ data: me }, { data: open }] = await Promise.all([
    sb().from('citizens').select('full_name, phone').eq('id', session.citizenId).maybeSingle(),
    sb()
      .from('card_requests')
      .select('status, created_at')
      .eq('citizen_id', session.citizenId)
      .neq('status', 'closed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  const sent = sp.ok === 'card_requested'
  const status = open && isCardStatus(open.status) && open.status !== 'closed' ? open.status : null
  const err = typeof sp.err === 'string' ? ((t.err as Record<string, string>)[sp.err] ?? t.err.generic) : null

  const rows = (
    <dl className="bq-rows">
      <div>
        <dt>{c.ask.card}</dt>
        <dd>{c.name}</dd>
      </div>
      <div>
        <dt>{c.ask.price}</dt>
        <dd>
          <span className="num">
            {formatNumber(CARD_PRICE_TTC)} {currencyLabel(locale)}
          </span>{' '}
          {c.pub.ttc}
          <AmountWords amount={CARD_PRICE_TTC} locale={locale} />
        </dd>
      </div>
      <div>
        <dt>{c.ask.valid}</dt>
        <dd>{fillText(c.ask.validValue, { n: CARD_MONTHS })}</dd>
      </div>
      <div>
        <dt>{c.ask.pay}</dt>
        <dd>{c.ask.payValue}</dd>
      </div>
      {me?.phone && (
        <div>
          <dt>{c.ask.callOn}</dt>
          <dd className="num" dir="ltr">
            {displayPhone(me.phone)}
          </dd>
        </div>
      )}
    </dl>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/carte-labina/demande" overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg">
          <section className="lg-hero" aria-labelledby="bq-ask-t">
            <span className="pt-sun" aria-hidden="true"></span>
            <div className="container bq-ask">
              {status || sent ? (
                <div id="bq-ask-done" className="b6-form-card bq-ask-done">
                  <Ic3d name={sent ? 'medal' : 'stopwatch'} size={84} eager />
                  <h1 id="bq-ask-t">{sent ? c.ask.doneTitle : c.ask.openTitle}</h1>
                  <p>
                    {sent ? c.ask.doneText : status ? c.ask.statuses[status] : ''}
                    {!sent && open?.created_at ? ` ${fillText(c.ask.openSince, { date: formatDate(open.created_at) })}` : ''}
                  </p>
                  {rows}
                  <Link href={`/${locale}/carte-labina#bq-partners`} className="btn btn-outline-dark btn-lg">
                    {c.pub.seePartners}
                  </Link>
                </div>
              ) : (
                <form id="bq-ask-form" action={requestCardAction} className="b6-form-card">
                  <input type="hidden" name="locale" value={locale} />
                  {err && (
                    <p className="b6-flash b6-flash--bad" role="alert">
                      {err}
                    </p>
                  )}
                  <div className="b6-form-head">
                    <Ic3d name="key-gold" size={60} eager className="ic3d b6-form-ic" />
                    <div>
                      <h1 id="bq-ask-t">{c.ask.title}</h1>
                      <p>{c.ask.lead}</p>
                    </div>
                  </div>
                  {rows}
                  <p className="bq-hint">
                    {c.ask.wrongPhone} <Link href={`/${locale}/citoyen/profil`}>{c.ask.settings}</Link>
                  </p>
                  <button id="bq-ask-send" type="submit" className="btn btn-primary btn-lg">
                    {c.ask.send}
                    <Ico id="arrow" className="i i-move b6-flip" />
                  </button>
                </form>
              )}
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
