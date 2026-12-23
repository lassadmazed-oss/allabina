import { adminNavItems } from '@/lib/admin-nav'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { tunisToday } from '@/lib/sites'
import { cleanSearch, PEOPLE_SORTS, PEOPLE_TYPES, type PeopleSort, type PeopleType } from '@/lib/stats'
import { governorateNames, loadPeople } from '@/lib/stats-data'
import { dayOf, pageName, when } from '@/lib/stats-labels'
import { xlsxFromRows, type XlsxCell } from '@/lib/xlsx-write'

/** قائمة الناس (بالبحث والنوع اللي على الشاشة) في ملفّ Excel. التنزيل يتسجّل في سجلّ التدقيق. */
export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const locale = toLocale((await params).locale)
  const session = await requireStaff(locale, 'stats.read')
  const x = statsTexts(locale)
  const t = getDict(locale)
  const sp = new URL(request.url).searchParams
  const type = (PEOPLE_TYPES as readonly string[]).includes(sp.get('type') ?? '') ? (sp.get('type') as PeopleType) : 'all'
  const sort = (PEOPLE_SORTS as readonly string[]).includes(sp.get('sort') ?? '') ? (sp.get('sort') as PeopleSort) : 'active'
  const [{ people }, places, nav] = await Promise.all([loadPeople(cleanSearch(sp.get('q') ?? ''), type, sort, 5000, 0), governorateNames(locale), adminNavItems(session, t, `/${locale}/admin`)])
  const actions = { ...(t.journal.actions as Record<string, string>), ...espAdmin(locale).journal } as Record<string, string>
  const plain = (s: string) => s.replace(/[\u2066-\u2069]/g, '')

  const rows: XlsxCell[][] = [
    [x.cols.name, x.cols.phone, x.xl.email, x.xl.company, x.cols.type, x.xl.governorate, x.cols.since, x.cols.login, x.f.seen, x.cols.seen, x.cols.did, x.xl.visitsN],
    ...people.map((p): XlsxCell[] => [
      p.name,
      p.phone,
      p.email,
      p.company,
      [p.is_client && x.type.client, p.is_company && x.type.company, p.is_staff && x.type.team, !p.has_account && x.type.none].filter(Boolean).join(' + '),
      p.governorate ? (places.get(p.governorate) ?? p.governorate) : null,
      plain(dayOf(p.created_at)),
      p.last_login ? plain(when(p.last_login)) : null,
      p.last_seen ? plain(when(p.last_seen)) : null,
      p.last_page ? pageName(p.last_page, locale, nav) : null,
      p.last_action ? (actions[p.last_action] ?? p.last_action) : null,
      p.visits,
    ]),
  ]
  await audit(session, 'stats.export_people', 'stats', null, { note: String(people.length) })
  const file = xlsxFromRows(rows, { sheet: x.sheets.people, rtl: locale === 'ar', widths: [28, 18, 30, 28, 18, 16, 14, 18, 18, 30, 34, 10] })
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="utilisateurs-al-labina-${tunisToday()}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
