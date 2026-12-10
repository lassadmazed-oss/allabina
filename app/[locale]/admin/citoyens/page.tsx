import Link from 'next/link'
import { Field, btnPrimary } from '@/components/ui'
import { Btn, Chips, Empty, Notice, PageHead, Search, Sheet, Table, withParam, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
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
  searchParams: Promise<{ q?: string; ok?: string; err?: string; email?: string }>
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
  // owner 10/12/2026 («make the email necessary»): the clients without an e-mail, for the team to call
  const noMail = sp.email === 'sans'
  const NO_MAIL = 'email.is.null,email.eq.'

  // السلّة (29/11/2026): الحريف المحذوف ما يبانش هنا
  let query = sb().from('citizens').select('id, ref, full_name, phone, governorate_code, created_at, housing_requests(id)').is('deleted_at', null)
  if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q.replace(/\s/g, '')}%,ref.ilike.%${q}%`)
  if (noMail) query = query.or(NO_MAIL)

  const [{ data }, governorates, { data: resetData }, { count: allCount }, { count: noMailCount }] = await Promise.all([
    query.order('created_at', { ascending: false }).limit(200),
    getGovernorates(),
    // «نسيت كلمة السرّ»: من ينتظر اتّصال عون — لمن يعالج الملفّات وحده
    canAccess
      ? sb().from('password_reset_requests').select('id, created_at, channel, email, code_sent_at, citizens(id, full_name, phone)').eq('status', 'pending').not('citizen_id', 'is', null).order('created_at').limit(50)
      : Promise.resolve({ data: [] }),
    sb().from('citizens').select('id', { count: 'exact', head: true }).is('deleted_at', null),
    sb().from('citizens').select('id', { count: 'exact', head: true }).is('deleted_at', null).or(NO_MAIL),
  ])
  const rows = (data ?? []) as unknown as Row[]
  const resets = (resetData ?? []) as unknown as { id: string; created_at: string; channel: string; email: string | null; code_sent_at: string | null; citizens: { id: string; full_name: string; phone: string } | null }[]

  const v = t.v4admin
  const NEW_SHEET = 'citizen-new'
  const cols: Col[] = [
    { key: 'name', label: t.citizens.fullName, phone: 'title' },
    { key: 'ref', label: t.citizens.ref, width: '7rem', num: true, phone: 'meta' },
    { key: 'phone', label: t.citizens.phone, num: true, phone: 'sub' },
    { key: 'gov', label: t.citizens.governorate, phone: 'meta' },
    { key: 'n', label: t.citizens.requestsCount, num: true, align: 'center', phone: 'hide' },
    { key: 'date', label: t.common.date, num: true, phone: 'hide' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026): no lede; the search under the title, «new client» in a sheet, the list scrolls in its own box */}
      <PageHead
        title={t.citizens.title}
        action={
          canManage ? (
            <Btn sheet={NEW_SHEET} kind="line" size="sm">
              {t.citizens.new}
            </Btn>
          ) : undefined
        }
      >
        <Search action={base} q={q} placeholder={t.citizens.searchPlaceholder} label={t.common.search} />
        <Chips
          label={t.citizens.title}
          items={[
            { href: withParam(base, { q: sp.q }, 'email', null), label: t.common.all, count: allCount ?? 0, on: !noMail },
            { href: withParam(base, { q: sp.q }, 'email', 'sans'), label: t.v4adminAreas.board.todo.noemail, count: noMailCount ?? 0, on: noMail },
          ]}
        />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {resets.length > 0 && (
        // «نسيت كلمة السرّ»: مطويّة بعددها؛ الرابط #resets (من «توّا») يحلّها وحدو
        <details className="ak-fold mb-2.5">
          <summary>
            {t.citizens.resetQueue} (<span className="num">{formatNumber(resets.length)}</span>)
          </summary>
          <div>
            <p className="text-xs leading-5 text-muted">{t.citizens.resetQueueHint}</p>
            <ul id="resets" className="mt-2 grid scroll-mt-4 gap-1.5">
              {resets.map((r) =>
                r.citizens ? (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-1.5 text-sm last:border-b-0">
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
          </div>
        </details>
      )}

      {rows.length === 0 ? (
        <Empty ai="addressbook" title={t.citizens.empty} />
      ) : (
        <Fit className="ak-fit--card ak-fit--duo" label={t.citizens.title}>
          <Table
            dense
            caption={t.citizens.title}
            cols={cols}
            rows={rows.map((c) => ({
              key: c.id,
              href: `${base}/${c.id}`,
              cells: {
                name: c.full_name,
                ref: <span className="text-xs">{ltr(c.ref)}</span>,
                phone: ltr(displayPhone(c.phone)),
                gov: nameOf(locale, governorates.find((g) => g.code === c.governorate_code)),
                n: formatNumber(c.housing_requests.length),
                date: <span className="text-xs">{formatDate(c.created_at)}</span>,
              },
            }))}
          />
        </Fit>
      )}

      {canManage && (
        <Sheet id={NEW_SHEET} title={t.citizens.new} closeLabel={v.close}>
          <form action={saveCitizenAction} className="grid gap-3">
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
        </Sheet>
      )}
    </>
  )
}
