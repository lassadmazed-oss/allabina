import { requireStaff } from '@/lib/auth'
import { loadBordereau } from '@/lib/bordereau-data'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { loadMetre } from '@/lib/metre-queries'
import { xlsxFromRows } from '@/lib/xlsx-write'

/**
 * «نزّل الجدول» (29/11/2026، صاحب المشروع: «اعطيني باج نهبطوا فيها الكونتيتي»): بنود «حضّر الديفي» في ملفّ Excel —
 * الكود، البند، الوحدة، والكمّية (المعمّرة توّا ولّا فارغة). التقني يعمّر الكمّيات ويهبّط الملفّ في «استورد الكمّيات».
 * لمن عندو الميتري (`estimates.metre`): بلا جلسة يرجع للدخول، وبلا صلاحية «ممنوع».
 */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; id: string }> }): Promise<Response> {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  await requireStaff(locale, 'estimates.metre')
  if (!isUuid(id)) return new Response('Not found', { status: 404 })
  const loaded = await loadMetre(id)
  if (!loaded) return new Response('Not found', { status: 404 })

  const data = await loadBordereau(loaded.metre)
  const b = getDict(locale).metres.table
  const units = b.unitsShort as Record<string, string>
  const rows = [
    [b.code, b.item, b.unit, b.quantity],
    ...data.rows.map((r) => [r.item.code, nameOf(locale, r.item), units[r.item.unit] ?? r.item.unit, r.quantity]),
  ]
  const file = xlsxFromRows(rows, { sheet: b.title, rtl: locale === 'ar', widths: [10, 60, 10, 14] })
  const name = `metre-${loaded.metre.ref}.xlsx`.replace(/[^\w.-]/g, '_')
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
