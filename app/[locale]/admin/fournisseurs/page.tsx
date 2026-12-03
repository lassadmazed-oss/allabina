import Link from 'next/link'
import SupplierFields from '@/components/SupplierFields'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, tdCls, type Tone } from '@/components/ui'
import { saveSupplierAction } from '@/lib/actions/suppliers'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPacks } from '@/lib/partner-queries'
import { getCategories, getGovernorates, safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).suppliers.title }
}

const STATUS_TONE: Record<string, Tone> = { pending: 'amber', active: 'green', suspended: 'red', rejected: 'gray' }
const STATUSES = ['pending', 'active', 'suspended', 'rejected']
/** التبويبات كيما «Agences» في مزاد (03/12/2026): للمراجعة أوّلاً، والكلّ في الآخر */
const TABS = ['pending', 'active', 'suspended', 'rejected', 'all'] as const

type Row = {
  id: string
  ref: string
  company_name: string
  contact_name: string | null
  phone: string | null
  governorate_code: string | null
  status: string
  requested_pack: string | null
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
  const canManage = session.permissions.has('suppliers.file')
  const base = `/${locale}/admin/fournisseurs`

  const q = safeSearch(sp.q ?? '')
  // «للمراجعة» هو الباب الأوّل؛ «الكلّ» بالاسم (?status=all)
  const tab: (typeof TABS)[number] = sp.status === 'all' ? 'all' : sp.status && STATUSES.includes(sp.status) ? (sp.status as (typeof TABS)[number]) : 'pending'
  const status = tab === 'all' ? '' : tab

  let query = sb()
    .from('suppliers')
    .select('id, ref, company_name, contact_name, phone, governorate_code, status, requested_pack, user_id, coordinates_verified_at, email_confirmed_at')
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

  const [{ data }, governorates, categories, { data: statusRows }, packs] = await Promise.all([
    query.order('created_at', { ascending: false }).limit(200),
    getGovernorates(),
    getCategories(),
    // العدد في كلّ تبويب، بلا فلاتر (كيما مزاد)
    sb().from('suppliers').select('status'),
    getPacks(false),
  ])
  const counts: Record<string, number> = { all: 0 }
  for (const r of (statusRows ?? []) as { status: string }[]) {
    counts[r.status] = (counts[r.status] ?? 0) + 1
    counts.all++
  }
  const packName = (code: string | null) => (code ? nameOf(locale, packs.find((x) => x.code === code)) || code : '')
  const pq = t.partnerQueue
  const tabHref = (x: string) => {
    const qs = new URLSearchParams()
    qs.set('status', x)
    if (q) qs.set('q', q)
    if (cat) qs.set('cat', cat)
    if (zone) qs.set('zone', zone)
    return `${base}?${qs.toString()}`
  }
  const rows = (data ?? []) as Row[]
  const families = categories.filter((c) => !c.parent_id && c.is_active)

  return (
    <>
      <PageHeader title={t.suppliers.title} lede={t.suppliers.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <nav id="partner-tabs" aria-label={t.common.status} className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((x) => (
          <Link
            key={x}
            id={`tab-${x}`}
            href={tabHref(x)}
            aria-current={tab === x ? 'page' : undefined}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm ${tab === x ? 'border-ink font-bold text-ink' : 'border-transparent font-medium text-muted hover:text-ink'}`}
          >
            {pq.tabs[x]}
            {(counts[x] ?? 0) > 0 && <span className="num text-xs font-normal text-faint">{counts[x]}</span>}
          </Link>
        ))}
      </nav>

      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-[1fr_12rem_12rem_auto]">
          <input type="hidden" name="status" value={tab} />
          <input id="f-q" name="q" defaultValue={q} placeholder={t.common.search} className="ui-input" />
          <select id="f-cat" name="cat" defaultValue={cat} aria-label={t.suppliers.categories} className="ui-input">
            <option value="">{t.suppliers.anyCategory}</option>
            {families.map((c) => (
              <option key={c.id} value={c.id}>
                {nameOf(locale, c)}
              </option>
            ))}
          </select>
          <select id="f-zone" name="zone" defaultValue={zone} aria-label={t.suppliers.zones} className="ui-input">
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
          <Empty>{tab === 'all' ? t.suppliers.empty : pq.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.suppliers.ref}</th>
                  <th className="ui-th">{t.suppliers.company}</th>
                  <th className="ui-th">{t.suppliers.contact}</th>
                  <th className="ui-th">{t.suppliers.governorate}</th>
                  <th className="ui-th">{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(s.ref)}</td>
                    <td className="ui-td">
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
                    <td className="ui-td">
                      <span className="flex flex-wrap gap-1.5">
                        <Pill tone={STATUS_TONE[s.status] ?? 'gray'}>{(t.suppliers.status as Record<string, string>)[s.status] ?? s.status}</Pill>
                        {s.coordinates_verified_at && <Pill tone="blue">{t.suppliers.verified}</Pill>}
                        {/* الطلب والباك اللي اختارو في «افتح شركتك» (على طريقة مزاد، 03/12/2026) */}
                        {s.status === 'pending' && s.requested_pack && (
                          <Pill tone="gold">
                            {pq.requestedPack}: {packName(s.requested_pack)}
                          </Pill>
                        )}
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
