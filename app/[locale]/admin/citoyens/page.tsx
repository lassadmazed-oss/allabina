import Link from 'next/link'
import { Card, Empty, Field, Flash, PageHeader, btnGhost, btnPrimary, tdCls } from '@/components/ui'
import { saveCitizenAction } from '@/lib/actions/citizens'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates, safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).citizens.title }
}

type Row = {
  id: string
  ref: string
  full_name: string
  phone: string
  governorate_code: string | null
  created_at: string
  housing_requests: { id: string }[]
}

/** ملفّات المواطنين (§9) — من جهة الإدارة. المعطيات المالية ليست هنا: في بطاقة كلّ مواطن، بصلاحيتها. */
export default async function CitizensPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'citizens.read')
  const canManage = session.permissions.has('citizens.register')
  // «نسيت كلمة السرّ»: لمن يولّد الرموز (25/11/2026)
  const canAccess = session.permissions.has('citizens.access')
  const base = `/${locale}/admin/citoyens`
  const q = safeSearch(sp.q ?? '')

  // السلّة (29/11/2026): الحريف المحذوف ما يبانش هنا
  let query = sb().from('citizens').select('id, ref, full_name, phone, governorate_code, created_at, housing_requests(id)').is('deleted_at', null)
  if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q.replace(/\s/g, '')}%,ref.ilike.%${q}%`)

  const [{ data }, governorates, { data: resetData }] = await Promise.all([
    query.order('created_at', { ascending: false }).limit(200),
    getGovernorates(),
    // «نسيت كلمة السرّ»: من ينتظر اتّصال عون — لمن يعالج الملفّات وحده
    canAccess
      ? sb().from('password_reset_requests').select('id, created_at, channel, email, code_sent_at, citizens(id, full_name, phone)').eq('status', 'pending').not('citizen_id', 'is', null).order('created_at').limit(50)
      : Promise.resolve({ data: [] }),
  ])
  const rows = (data ?? []) as unknown as Row[]
  const resets = (resetData ?? []) as unknown as { id: string; created_at: string; channel: string; email: string | null; code_sent_at: string | null; citizens: { id: string; full_name: string; phone: string } | null }[]

  return (
    <>
      <PageHeader title={t.citizens.title} lede={t.citizens.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {resets.length > 0 && (
        <Card title={t.citizens.resetQueue} hint={t.citizens.resetQueueHint} className="mb-4 border-gold-light">
          <ul id="resets" className="grid scroll-mt-4 gap-2">
            {resets.map((r) =>
              r.citizens ? (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2 text-sm">
                  <Link href={`${base}/${r.citizens.id}#account`} className="font-semibold text-brand underline-offset-4 hover:underline">
                    {r.citizens.full_name}
                  </Link>
                  <span className="flex items-center gap-3">
                    <span className="num">{ltr(displayPhone(r.citizens.phone))}</span>
                    <span className="text-xs text-faint">{formatDate(r.created_at)}</span>
                    {/* كيفاش اختار (23/11/2026): وصلو رمز على إيميلو، كتب إيميل جديد، ولّا يستنّى اتّصال */}
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.code_sent_at ? 'bg-surface-2 text-muted' : 'bg-gold-soft text-gold'}`}>
                      {r.code_sent_at ? t.citizens.resetCodeSent : r.channel === 'email' ? t.citizens.resetChannelEmail : t.citizens.resetChannelAgent}
                    </span>
                  </span>
                </li>
              ) : null
            )}
          </ul>
        </Card>
      )}

      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <input id="f-q" name="q" defaultValue={q} placeholder={t.citizens.searchPlaceholder} className="ui-input" />
          <button type="submit" className={btnGhost}>
            {t.common.search}
          </button>
        </form>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <Empty>{t.citizens.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.citizens.ref}</th>
                  <th className="ui-th">{t.citizens.fullName}</th>
                  <th className="ui-th">{t.citizens.phone}</th>
                  <th className="ui-th">{t.citizens.governorate}</th>
                  <th className="ui-th">{t.citizens.requestsCount}</th>
                  <th className="ui-th">{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(c.ref)}</td>
                    <td className="ui-td">
                      <Link href={`${base}/${c.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {c.full_name}
                      </Link>
                    </td>
                    <td className={`${tdCls} num`}>{ltr(displayPhone(c.phone))}</td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, governorates.find((g) => g.code === c.governorate_code))}</td>
                    <td className={`${tdCls} num`}>{formatNumber(c.housing_requests.length)}</td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(c.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canManage && (
        <Card title={t.citizens.new} className="mt-5">
          <form action={saveCitizenAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <input type="hidden" name="locale" value={locale} />
            <Field label={t.citizens.fullName}>
              <input id="cit-name" name="full_name" required minLength={2} maxLength={120} className="ui-input" />
            </Field>
            <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
              <input id="cit-phone" name="phone" type="tel" dir="ltr" required inputMode="tel" placeholder="20 111 222" className="ui-input" />
            </Field>
            <Field label={t.citizens.governorate}>
              <select id="cit-gov" name="governorate_code" required defaultValue="" className="ui-input">
                <option value="" disabled>
                  —
                </option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.citizens.email} optional={t.common.optional}>
              <input id="cit-email" name="email" type="email" dir="ltr" className="ui-input" />
            </Field>
            <div>
              <button type="submit" className={btnPrimary}>
                {t.common.add}
              </button>
            </div>
          </form>
        </Card>
      )}
    </>
  )
}
