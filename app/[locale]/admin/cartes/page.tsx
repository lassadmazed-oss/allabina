import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Banner, Pill, btnDanger, btnGold } from '@/components/ui'
import { setCardPublicAction } from '@/lib/actions/carte'
import { Chips, Empty, Notice, PageHead, Stat, Stats, Table, Tabs, withParam, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import {
  CARD_PERIODS,
  CARD_STATE_TONE,
  CARD_STATUSES,
  CARD_TONE,
  cardDiscountLabel,
  cardFigures,
  cardPeriodStart,
  cardState,
  isCardPeriod,
  isCardStatus,
  partnerBoard,
  soonExpiring,
  useFigures,
} from '@/lib/carte'
import { cardsByIds, cardsForFigures, cardsOfRequests, getCardOpenFresh, renewalsForFigures, usesForFigures } from '@/lib/carte-queries'
import { displayPhone } from '@/lib/citizens'
import { fillText, formatDate, formatMoney, formatNumber, isolate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).figs.title }
}

type Row = {
  id: string
  full_name: string
  phone: string
  status: string
  created_at: string
  /** طلب تجديد: البطاقة اللي يجدّدها */
  card_id: string | null
}

// «مجّانية مع الباكات» (12/12/2026): البطاقات اللي عطاوها الشركاء من فضاءهم، باش الفريق يطبعها ويوصّلها
const LISTS = ['requests', 'partners', 'refused', 'soon', 'gifts'] as const
type List = (typeof LISTS)[number]
const isList = (v: unknown): v is List => typeof v === 'string' && (LISTS as readonly string[]).includes(v)

/**
 * «بطاقة اللّبنة» في الإدارة، للّي يتبعو المطالب (citizens.requests).
 *
 * القطعة الأولى (11/12/2026): الحرفاء اللي طلبو البطاقة، الجديد الأوّل، والفرز بالحالة. كلّ طلب شاشتو (الإشعار يحلّها
 * هي). حتّى طلب ما يتمحى.
 *
 * القطعة الرابعة (11/12/2026، «باهي ابدا بالقطعة الرابعة»): الأرقام الفوق — البطاقات (صالحة توّا، تباعت، طلبات
 * تستنّى، المقبوض بالأداء) والفلوس والشراءات (HT، الأداء، المشتريات المأكّدة، التوفير المأكّد) — في الفترة اللي
 * يختارها (الكلّ بالأساس، باش البرنامج الجديد ما يبانش فارغ). تحتهم أربعة أبواب: الطلبات (كيما كانت)، الشركاء اللي
 * خدمو أكثر، «موش أنا» باش الفريق يتبعها، واللي تنتهي في الـ30 يوم باش يكلّمهم. كلّ شي يتحسب من الجداول، بلا ترحيل.
 *
 * التجديد (11/12/2026): الفلوس تحسب التجديدات زادة (card_payments)، «تباعت» يقول قدّاش تجدّدت، وطلب التجديد يبان
 * بـ«طلب تجديد» جنب البطاقة اللي يجدّدها.
 */
export default async function CardRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; period?: string; list?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const text = carteText(locale)
  const c = text.admin
  const f = text.figs
  const base = `/${locale}/admin/cartes`
  const status = sp.status && isCardStatus(sp.status) ? sp.status : ''
  const period = isCardPeriod(sp.period) ? sp.period : 'all'
  const list: List = isList(sp.list) ? sp.list : 'requests'
  const today = tunisToday()
  const from = cardPeriodStart(period, today)

  // speed (11/12/2026): the figures and the list need no session: they start with the session check (a refused session
  // drops them); the list's cards as soon as the list is there (before: figures, then the list, then its cards)
  const figuresRead = started(
    Promise.all([
      cardsForFigures(),
      usesForFigures(from),
      renewalsForFigures(from),
      sb().from('card_requests').select('id', { count: 'exact', head: true }).neq('status', 'closed'),
      getCardOpenFresh(),
    ]),
  )
  const listRead = started(
    (async () => {
      let rows: Row[] = []
      if (list === 'requests') {
        let query = sb().from('card_requests').select('id, full_name, phone, status, created_at, card_id')
        if (status) query = query.eq('status', status)
        const { data } = await query.order('created_at', { ascending: false }).limit(300)
        rows = (data ?? []) as Row[]
      }
      // القطعة الثانية: رقم البطاقة اللي تفعّلت من كلّ طلب، بلون حالتها؛ طلب التجديد: البطاقة اللي يجدّدها
      const [cards, renewing] = await Promise.all([cardsOfRequests(rows.map((r) => r.id)), cardsByIds(rows.flatMap((r) => (r.card_id ? [r.card_id] : [])))])
      return { rows, cards, renewing }
    })(),
  )
  const session = await requireStaff(locale, 'citizens.requests')
  const canPublish = session.permissions.has('rates.publish')
  const [[allCards, uses, renewals, { count: openCount }, publicOpen], { rows, cards, renewing }] = await Promise.all([figuresRead, listRead])
  const fig = cardFigures(allCards, today, from, renewals)
  const uf = useFigures(uses)
  const open = openCount ?? 0

  const k = c.card

  const tab = (key: List) => withParam(base, sp, 'list', key === 'requests' ? '' : key)

  return (
    <>
      <PageHead title={f.title}>
        <Chips
          label={f.period}
          items={CARD_PERIODS.map((p) => ({
            href: withParam(base, sp, 'period', p === 'all' ? '' : p),
            label: f.periods[p],
            on: period === p,
          }))}
        />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {/* Saif 17/12/2026: البطاقة مخبّية على الزوّار والحرفاء حتّى يكثرو الشركاء — زرّ واحد يحلّها */}
      <div id="card-public" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <Banner tone={publicOpen ? 'ok' : 'warn'}>{publicOpen ? c.publicOn : c.publicOff}</Banner>
        </div>
        {canPublish && (
          <form action={setCardPublicAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="open" value={publicOpen ? '0' : '1'} />
            <button id="card-public-toggle" type="submit" className={publicOpen ? btnDanger : btnGold}>
              {publicOpen ? c.publicClose : c.publicOpen}
            </button>
          </form>
        )}
      </div>

      <div id="card-figures">
        <Stats label={f.cardsGroup}>
          <Stat tone="ink" ai="wallet" value={formatNumber(fig.active)} label={f.active} hint={fillText(f.soonHint, { n: formatNumber(fig.soon) })} href={tab('soon')} on={list === 'soon'} />
          <Stat value={formatNumber(fig.sold)} label={f.sold} hint={fillText(f.soldHint, { r: formatNumber(fig.renewed), n: formatNumber(fig.cancelled), g: formatNumber(fig.gifted) })} href={tab('gifts')} on={list === 'gifts'} />
          <Stat tone={open ? 'gold' : undefined} value={formatNumber(open)} label={f.openRequests} hint={f.openHint} href={tab('requests')} on={list === 'requests'} />
          <Stat tone="ink" ai="coins" value={formatMoney(fig.ttc, locale)} amount={fig.ttc} locale={locale} label={f.cash} />
        </Stats>
        <Stats label={f.moneyGroup}>
          <Stat value={formatMoney(fig.ht, locale)} amount={fig.ht} locale={locale} label={f.ht} />
          <Stat value={formatMoney(fig.vat, locale)} amount={fig.vat} locale={locale} label={f.vat} />
          <Stat
            value={formatMoney(uf.sales, locale)}
            amount={uf.sales}
            locale={locale}
            label={f.sales}
            hint={fillText(f.usesHint, { n: formatNumber(uf.confirmed), p: formatNumber(uf.pending), r: formatNumber(uf.refused) })}
            href={tab(uf.refused ? 'refused' : 'partners')}
            on={list === 'partners' || list === 'refused'}
          />
          <Stat value={formatMoney(uf.saved, locale)} amount={uf.saved} locale={locale} label={f.saved} />
        </Stats>
        <p className="mb-3 text-xs text-muted">{f.note}</p>
      </div>

      <Tabs
        label={f.title}
        items={LISTS.map((key) => ({
          id: `card-tab-${key}`,
          href: tab(key),
          label: f.tabs[key],
          on: list === key,
          count: key === 'requests' ? open : key === 'refused' ? uf.refused : key === 'soon' ? fig.soon : undefined,
        }))}
      />

      {list === 'requests' && (
        <section id="card-requests-list" className="mt-3">
          <Chips
            label={c.status}
            items={[
              { href: withParam(base, sp, 'status', ''), label: c.filterAll, on: !status },
              ...CARD_STATUSES.map((s) => ({ href: withParam(base, sp, 'status', s), label: c.statuses[s], on: status === s })),
            ]}
          />
          {rows.length === 0 ? (
            <Empty ai="key-gold" title={c.empty} />
          ) : (
            <Fit className="ak-fit--card ak-fit--duo" label={c.title}>
              <div id="card-requests">
                <Table
                  dense
                  caption={c.title}
                  cols={
                    [
                      { key: 'name', label: c.name, phone: 'title' },
                      { key: 'phone', label: c.phone, num: true, phone: 'sub' },
                      { key: 'status', label: c.status, phone: 'meta' },
                      { key: 'card', label: c.cardCol, phone: 'meta' },
                      { key: 'when', label: c.when, num: true, phone: 'hide' },
                    ] satisfies Col[]
                  }
                  rows={rows.map((r) => ({
                    key: r.id,
                    href: `${base}/${r.id}`,
                    cells: {
                      name: r.full_name,
                      phone: (
                        <span dir="ltr" className="whitespace-nowrap">
                          {displayPhone(r.phone)}
                        </span>
                      ),
                      status: isCardStatus(r.status) ? <Pill tone={CARD_TONE[r.status]}>{c.statuses[r.status]}</Pill> : null,
                      card: (() => {
                        const card = r.card_id ? renewing.get(r.card_id) : cards.get(r.id)
                        if (!card) return null
                        const state = cardState(card, today)
                        return (
                          <span className="inline-flex flex-wrap gap-1">
                            {r.card_id ? <Pill tone="gold">{text.renew.request}</Pill> : null}
                            <Pill tone={CARD_STATE_TONE[state]}>
                              {ltr(card.number)} · {k.states[state]}
                            </Pill>
                          </span>
                        )
                      })(),
                      when: <span className="text-xs">{formatDate(r.created_at)}</span>,
                    },
                  }))}
                />
              </div>
            </Fit>
          )}
        </section>
      )}

      {list === 'partners' && <PartnersList locale={locale} uses={uses} />}
      {list === 'refused' && <RefusedList locale={locale} uses={uses} />}
      {list === 'soon' && <SoonList locale={locale} cards={soonExpiring(allCards, today)} />}
      {list === 'gifts' && <GiftsList locale={locale} today={today} cards={allCards.filter((card) => card.source === 'pack')} />}
    </>
  )
}

type Uses = Awaited<ReturnType<typeof usesForFigures>>

/** الشركاء اللي خدمو أكثر بالبطاقة في الفترة: المأكّد برك، بالمبيعات */
function PartnersList({ locale, uses }: { locale: 'ar' | 'fr'; uses: Uses }) {
  const p = carteText(locale).figs.partners
  const board = partnerBoard(uses)
  return (
    <section id="card-partners" className="mt-3">
      <h2 className="text-base font-bold">{p.title}</h2>
      {board.length === 0 ? (
        <Empty ai="handshake" title={p.empty} />
      ) : (
        <Table
          dense
          caption={p.title}
          cols={
            [
              { key: 'name', label: p.name, phone: 'title' },
              { key: 'count', label: p.count, num: true, phone: 'meta' },
              { key: 'clients', label: p.clients, num: true, phone: 'meta' },
              { key: 'sales', label: p.sales, num: true, phone: 'sub' },
              { key: 'saved', label: p.saved, num: true, phone: 'sub' },
            ] satisfies Col[]
          }
          rows={board.map((b) => ({
            key: b.supplierId ?? b.name,
            href: b.supplierId ? `/${locale}/admin/fournisseurs/${b.supplierId}` : undefined,
            cells: {
              name: <span dir="auto">{b.name}</span>,
              count: formatNumber(b.count),
              clients: formatNumber(b.clients),
              sales: (
                <>
                  <span className="font-semibold">{formatMoney(b.sales, locale)}</span>
                  <AmountWords amount={b.sales} locale={locale} />
                </>
              ),
              saved: (
                <>
                  <span>{formatMoney(b.saved, locale)}</span>
                  <AmountWords amount={b.saved} locale={locale} />
                </>
              ),
            },
          }))}
        />
      )}
    </section>
  )
}

/** «موش أنا»: الشراءات اللي رفضها الحريف في الفترة، كلّ وحدة تحلّ صفحة بطاقتها */
function RefusedList({ locale, uses }: { locale: 'ar' | 'fr'; uses: Uses }) {
  const r = carteText(locale).figs.refused
  const refused = uses.filter((u) => u.status === 'refused')
  return (
    <section id="card-refused" className="mt-3">
      <h2 className="text-base font-bold">{r.title}</h2>
      <p className="mb-2 text-sm text-muted">{r.lead}</p>
      {refused.length === 0 ? (
        <Empty ai="shield" title={r.empty} />
      ) : (
        <Table
          dense
          caption={r.title}
          cols={
            [
              { key: 'partner', label: r.partner, phone: 'title' },
              { key: 'card', label: r.card, phone: 'sub' },
              { key: 'amount', label: r.amount, num: true, phone: 'meta' },
              { key: 'date', label: r.date, num: true, phone: 'meta' },
            ] satisfies Col[]
          }
          rows={refused.map((u) => ({
            key: u.id,
            href: u.request_id ? `/${locale}/admin/cartes/${u.request_id}#card-uses` : undefined,
            cells: {
              partner: <span dir="auto">{u.supplier_name}</span>,
              card: (
                <span>
                  {ltr(u.number)} · {isolate(u.holder_name)}
                </span>
              ),
              amount: (
                <>
                  <span className="font-semibold">{formatMoney(u.amount, locale)}</span>
                  <AmountWords amount={u.amount} locale={locale} />
                  <span className="text-xs text-muted">
                    {cardDiscountLabel(u.discount_percent)} · {formatMoney(u.saving, locale)}
                  </span>
                  <AmountWords amount={u.saving} locale={locale} />
                </>
              ),
              date: <span className="text-xs">{formatDate(u.created_at)}</span>,
            },
          }))}
        />
      )}
    </section>
  )
}

/** البطاقات اللي توفى في الـ30 يوم الجايين، الأقرب الأوّل، بالتليفون باش الفريق يكلّمهم */
function SoonList({ locale, cards }: { locale: 'ar' | 'fr'; cards: Awaited<ReturnType<typeof cardsForFigures>> }) {
  const s = carteText(locale).figs.soon
  return (
    <section id="card-soon" className="mt-3">
      <h2 className="text-base font-bold">{s.title}</h2>
      <p className="mb-2 text-sm text-muted">{s.lead}</p>
      {cards.length === 0 ? (
        <Empty ai="stopwatch" title={s.empty} />
      ) : (
        <Table
          dense
          caption={s.title}
          cols={
            [
              { key: 'name', label: s.name, phone: 'title' },
              { key: 'number', label: s.number, num: true, phone: 'sub' },
              { key: 'until', label: s.until, num: true, phone: 'meta' },
              { key: 'phone', label: s.phone, num: true, phone: 'meta' },
            ] satisfies Col[]
          }
          rows={cards.map((card) => ({
            key: card.id,
            href: card.request_id ? `/${locale}/admin/cartes/${card.request_id}` : undefined,
            cells: {
              name: <span dir="auto">{card.holder_name}</span>,
              number: ltr(card.number),
              until: <span className="text-xs">{formatDate(card.valid_until)}</span>,
              phone: card.phone ? (
                <Link href={`tel:${card.phone}`} dir="ltr" className="whitespace-nowrap">
                  {displayPhone(card.phone)}
                </Link>
              ) : null,
            },
          }))}
        />
      )}
    </section>
  )
}

/** «مجّانية مع الباكات» (12/12/2026): البطاقة، صاحبها، الشركة اللي عطاتها، وزرّ الطباعة؛ الأحدث قبل */
function GiftsList({ locale, today, cards }: { locale: 'ar' | 'fr'; today: string; cards: Awaited<ReturnType<typeof cardsForFigures>> }) {
  const text = carteText(locale)
  const s = text.figs.gifts
  const k = text.admin.card
  return (
    <section id="card-gifts-admin" className="mt-3">
      <h2 className="text-base font-bold">{s.title}</h2>
      <p className="mb-2 text-sm text-muted">{s.lead}</p>
      {cards.length === 0 ? (
        <Empty ai="wallet" title={s.empty} />
      ) : (
        <Table
          dense
          caption={s.title}
          cols={
            [
              { key: 'name', label: s.name, phone: 'title' },
              { key: 'company', label: s.company, phone: 'sub' },
              { key: 'number', label: s.number, num: true, phone: 'meta' },
              { key: 'until', label: s.until, num: true, phone: 'meta' },
              { key: 'phone', label: s.phone, num: true, phone: 'meta' },
              { key: 'print', label: s.print, phone: 'meta' },
            ] satisfies Col[]
          }
          rows={cards.map((card) => {
            const state = cardState(card, today)
            return {
              key: card.id,
              cells: {
                name: <span dir="auto">{card.holder_name}</span>,
                company: <span dir="auto">{card.company ?? '—'}</span>,
                number: (
                  <Pill tone={CARD_STATE_TONE[state]}>
                    {ltr(card.number)} · {k.states[state]}
                  </Pill>
                ),
                until: <span className="text-xs">{formatDate(card.valid_until)}</span>,
                phone: card.phone ? (
                  <Link href={`tel:${card.phone}`} dir="ltr" className="whitespace-nowrap">
                    {displayPhone(card.phone)}
                  </Link>
                ) : null,
                print:
                  state === 'cancelled' ? null : (
                    <Link href={`/${locale}/admin/cartes/${card.id}/imprimer`} className="text-sm underline">
                      {s.print}
                    </Link>
                  ),
              },
            }
          })}
        />
      )}
    </section>
  )
}
