import Link from 'next/link'
import SupplierFields from '@/components/SupplierFields'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, inputCls, tdCls, thCls, type Tone } from '@/components/ui'
import { saveSupplierAction } from '@/lib/actions/suppliers'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getCategories, getGovernorates, safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).suppliers.title }
}

const STATUS_TONE: Record<string, Tone> = { pending: 'amber', active: 'green', suspended: 'red' }
const STATUSES = ['pending', 'active', 'suspended']

type Row = {
  id: string
  ref: string
  company_name: string
  contact_name: string | null
  phone: string | null
  governorate_code: string | null
  status: string
  user_id: string | null
  coordinates_verified_at: string | null
  email_confirmed_at: string | null
}

export default async function SuppliersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; status?: string; cat?: string; zone?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.manage')
  const base = `/${locale}/admin/fournisseurs`

  const q = safeSearch(sp.q ?? '')
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : ''

  let query = sb()
    .from('suppliers')
    .select('id, ref, company_name, contact_name, phone, governorate_code, status, user_id, coordinates_verified_at, email_confirmed_at')
  if (q) query = query.or(`company_name.ilike.%${q}%,ref.ilike.%${q}%,contact_name.ilike.%${q}%`)
  if (status) query = query.eq('status', status)

  // «من يزوّد في هذا الصنف؟» و«من يسلّم في هذه الولاية؟» (§4.1، §4.3)
  const cat = sp.cat && isUuid(sp.cat) ? sp.cat : ''
  const zone = sp.zone && /^\d{2}$/.test(sp.zone) ? sp.zone : ''
  if (cat) {
    const { data: links } = await sb().from('supplier_categories').select('supplier_id').eq('category_id', cat)
    query = query.in('id', (links ?? []).map((l) => l.supplier_id as string))
  }
  if (zone) {
    const { data: links } = await sb().from('supplier_zones').select('supplier_id').eq('governorate_code', zone)
    query = query.in('id', (links ?? []).map((l) => l.supplier_id as string))
  }

  const [{ data }, governorates, categories] = await Promise.all([
    query.order('created_at', { ascending: false }).limit(200),
    getGovernorates(),
    getCategories(),
  ])
  const rows = (data ?? []) as Row[]
  const families = categories.filter((c) => !c.parent_id && c.is_active)

  return (
    <>
      <PageHeader title={t.suppliers.title} lede={t.suppliers.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-[1fr_12rem_12rem_12rem_auto]">
          <input id="f-q" name="q" defaultValue={q} placeholder={t.common.search} className={inputCls} />
          <select id="f-status" name="status" defaultValue={status} className={inputCls}>
            <option value="">{t.common.all}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {(t.suppliers.status as Record<string, string>)[s]}
              </option>
            ))}
          </select>
          <select id="f-cat" name="cat" defaultValue={cat} aria-label={t.suppliers.categories} className={inputCls}>
            <option value="">{t.suppliers.anyCategory}</option>
            {families.map((c) => (
              <option key={c.id} value={c.id}>
                {nameOf(locale, c)}
              </option>
            ))}
          </select>
          <select id="f-zone" name="zone" defaultValue={zone} aria-label={t.suppliers.zones} className={inputCls}>
            <option value="">{t.suppliers.zones}</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {nameOf(locale, g)}
              </option>
            ))}
          </select>
          <button type="submit" className={btnGhost}>
            {t.common.filter}
          </button>
        </form>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <Empty>{t.suppliers.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.suppliers.ref}</th>
                  <th className={thCls}>{t.suppliers.company}</th>
                  <th className={thCls}>{t.suppliers.contact}</th>
                  <th className={thCls}>{t.suppliers.governorate}</th>
                  <th className={thCls}>{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(s.ref)}</td>
                    <td className={tdCls}>
                      <Link href={`${base}/${s.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {s.company_name}
                      </Link>
                    </td>
                    <td className={`${tdCls} text-muted`}>
                      {s.contact_name ?? '—'}
                      {s.phone && <span className="block text-xs">{ltr(s.phone)}</span>}
                    </td>
                    <td className={`${tdCls} text-muted`}>
                      {s.governorate_code ? nameOf(locale, governorates.find((g) => g.code === s.governorate_code)) : '—'}
                    </td>
                    <td className={tdCls}>
                      <span className="flex flex-wrap gap-1.5">
                        <Pill tone={STATUS_TONE[s.status] ?? 'gray'}>{(t.suppliers.status as Record<string, string>)[s.status] ?? s.status}</Pill>
                        {s.coordinates_verified_at && <Pill tone="blue">{t.suppliers.verified}</Pill>}
                        {/* تسجيل ما تأكّدش إيميلو (24/11/2026): ما تكلّمش قبل ما تتثبّت */}
                        {s.user_id && !s.email_confirmed_at && <Pill tone="amber">{t.suppliers.emailUnconfirmed}</Pill>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canManage && (
        <Card title={t.suppliers.new} className="mt-5">
          <form action={saveSupplierAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <SupplierFields locale={locale} t={t} governorates={governorates} compact />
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
