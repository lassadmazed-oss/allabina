import { Pill } from '@/components/ui'
import { Chips, Empty, Notice, PageHead, Table, withParam, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { CARD_STATE_TONE, CARD_STATUSES, CARD_TONE, cardState, isCardStatus } from '@/lib/carte'
import { cardsOfRequests } from '@/lib/carte-queries'
import { displayPhone } from '@/lib/citizens'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).admin.title }
}

type Row = {
  id: string
  full_name: string
  phone: string
  status: string
  created_at: string
}

/**
 * «بطاقة اللّبنة» (القطعة الأولى، 11/12/2026): الحرفاء اللي طلبو البطاقة، الجديد الأوّل. للّي يتبعو المطالب
 * (citizens.requests). كلّ طلب شاشتو (الإشعار يحلّها هي)؛ هنا القائمة والفرز بالحالة برك. حتّى طلب ما يتمحى.
 */
export default async function CardRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = carteText(locale).admin
  await requireStaff(locale, 'citizens.requests')
  const base = `/${locale}/admin/cartes`
  const status = sp.status && isCardStatus(sp.status) ? sp.status : ''

  let query = sb().from('card_requests').select('id, full_name, phone, status, created_at')
  if (status) query = query.eq('status', status)
  const { data } = await query.order('created_at', { ascending: false }).limit(300)
  const rows = (data ?? []) as Row[]
  // القطعة الثانية: رقم البطاقة اللي تفعّلت من كلّ طلب، بلون حالتها
  const cards = await cardsOfRequests(rows.map((r) => r.id))
  const today = tunisToday()
  const k = carteText(locale).admin.card

  const cols: Col[] = [
    { key: 'name', label: c.name, phone: 'title' },
    { key: 'phone', label: c.phone, num: true, phone: 'sub' },
    { key: 'status', label: c.status, phone: 'meta' },
    { key: 'card', label: c.cardCol, phone: 'meta' },
    { key: 'when', label: c.when, num: true, phone: 'hide' },
  ]

  return (
    <>
      <PageHead title={c.title}>
        <Chips
          label={c.status}
          items={[
            {
              href: withParam(base, sp, 'status', ''),
              label: c.filterAll,
              on: !status,
            },
            ...CARD_STATUSES.map((s) => ({
              href: withParam(base, sp, 'status', s),
              label: c.statuses[s],
              on: status === s,
            })),
          ]}
        />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {rows.length === 0 ? (
        <Empty ai="key-gold" title={c.empty} />
      ) : (
        <Fit className="ak-fit--card ak-fit--duo" label={c.title}>
          <div id="card-requests">
            <Table
              dense
              caption={c.title}
              cols={cols}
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
                    const card = cards.get(r.id)
                    if (!card) return null
                    const state = cardState(card, today)
                    return (
                      <Pill tone={CARD_STATE_TONE[state]}>
                        {ltr(card.number)} · {k.states[state]}
                      </Pill>
                    )
                  })(),
                  when: <span className="text-xs">{formatDate(r.created_at)}</span>,
                },
              }))}
            />
          </div>
        </Fit>
      )}
    </>
  )
}
