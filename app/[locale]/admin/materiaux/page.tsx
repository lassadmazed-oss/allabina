import Link from 'next/link'
import { PriceTag } from '@/components/price'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, tdCls, type Tone } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { asTree, getCategories, getUnits, safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).materials.title }
}

const STATUS_TONE: Record<string, Tone> = { pending: 'amber', validated: 'green', refused: 'red', archived: 'gray' }
const STATUSES = ['validated', 'pending', 'refused', 'archived']
const PAGE = 50

type Row = {
  id: string
  ref: string
  name_ar: string
  name_fr: string
  category_id: string
  unit_code: string
  status: string
  updated_at: string
  reference_amount: number | null
  reference_unit: string | null
  reference_tax: string | null
  indicative_amount: number | null
  indicative_unit: string | null
  indicative_tax: string | null
}

export default async function MaterialsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; cat?: string; status?: string; ref?: string; p?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'catalog.read')
  const canManage = session.permissions.has('catalog.materials')
  const canSeePrices = session.permissions.has('prices.read')
  const base = `/${locale}/admin/materiaux`

  const q = safeSearch(sp.q ?? '')
  const cat = sp.cat && isUuid(sp.cat) ? sp.cat : ''
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : ''
  const page = Math.max(1, Number.parseInt(sp.p ?? '1', 10) || 1)

  // السرعة (25/11/2026): القائمة ما تستنّاش الأصناف كان ما فمّاش تصفية بصنف؛ والصور كيف توصل القائمة
  const categoriesRead = getCategories()
  const listRead = (async () => {
    let query = sb()
      .from('material_overview')
      .select(
        'id, ref, name_ar, name_fr, category_id, unit_code, status, updated_at, reference_amount, reference_unit, reference_tax, indicative_amount, indicative_unit, indicative_tax',
        { count: 'exact' }
      )
    if (q) query = query.or(`name_ar.ilike.%${q}%,name_fr.ilike.%${q}%,ref.ilike.%${q}%`)
    if (cat) {
      // صنف رئيسي يشمل فروعه
      const all = await categoriesRead
      const ids = [cat, ...all.filter((c) => c.parent_id === cat).map((c) => c.id)]
      query = query.in('category_id', ids)
    }
    if (status) query = query.eq('status', status)
    else query = query.neq('status', 'refused')
    if (sp.ref === 'none') query = query.is('reference_amount', null).eq('status', 'validated')
    const { data, count } = await query.order('updated_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1)
    const found = (data ?? []) as Row[]
    // الصورة الرئيسية لكلّ مادّة في هذه الصفحة
    const { data: photos } = found.length
      ? await sb()
          .from('material_images')
          .select('id, material_id')
          .eq('is_primary', true)
          .in(
            'material_id',
            found.map((r) => r.id)
          )
      : { data: [] }
    return { rows: found, total: count ?? 0, photoData: photos }
  })()
  const [categories, units, { rows, total, photoData }] = await Promise.all([categoriesRead, getUnits(), listRead])
  const tree = asTree(categories)
  const byId = new Map(categories.map((c) => [c.id, c]))
  const photoOf = new Map(((photoData ?? []) as { id: number; material_id: string }[]).map((p) => [p.material_id, p.id]))
  const pages = Math.max(1, Math.ceil(total / PAGE))

  const pageHref = (n: number) => {
    const u = new URLSearchParams()
    if (q) u.set('q', q)
    if (cat) u.set('cat', cat)
    if (status) u.set('status', status)
    if (sp.ref === 'none') u.set('ref', 'none')
    if (n > 1) u.set('p', String(n))
    const s = u.toString()
    return s ? `${base}?${s}` : base
  }

  return (
    <>
      <PageHeader
        title={t.materials.title}
        lede={t.materials.lede}
        action={
          canManage ? (
            <Link href={`${base}/nouveau`} className={btnPrimary}>
              {t.materials.new}
            </Link>
          ) : undefined
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card className="mb-4">
        <form className="grid gap-3 @2xl:grid-cols-[1fr_14rem_12rem_auto]">
          <input id="f-q" name="q" defaultValue={q} placeholder={t.materials.searchPlaceholder} className="ui-input" />
          <select id="f-cat" name="cat" defaultValue={cat} className="ui-input">
            <option value="">{t.materials.anyCategory}</option>
            {tree.map(({ parent, children }) => (
              <optgroup key={parent.id} label={nameOf(locale, parent)}>
                <option value={parent.id}>{nameOf(locale, parent)}</option>
                {children.map((c) => (
                  <option key={c.id} value={c.id}>
                    {nameOf(locale, c)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <select id="f-status" name="status" defaultValue={status} className="ui-input">
            <option value="">{t.materials.anyStatus}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {(t.materials.status as Record<string, string>)[s]}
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
          <Empty>{t.materials.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.materials.ref}</th>
                  <th className="ui-th">{t.materials.title}</th>
                  <th className="ui-th">{t.materials.category}</th>
                  {canSeePrices && <th className="ui-th">{t.materials.referencePrice}</th>}
                  {canSeePrices && <th className="ui-th">{t.materials.indicativePrice}</th>}
                  <th className="ui-th">{t.common.status}</th>
                  <th className="ui-th">{t.materials.updated}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(m.ref)}</td>
                    <td className="ui-td">
                      <span className="flex items-center gap-2.5">
                        {photoOf.has(m.id) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            {...fileImage(`/api/files/photo/${photoOf.get(m.id)}`, 'thumb')}
                            alt=""
                            loading="lazy"
                            className="size-9 shrink-0 rounded-md border border-line object-cover"
                          />
                        ) : (
                          <span className="size-9 shrink-0 rounded-md border border-dashed border-line bg-canvas" aria-hidden="true" />
                        )}
                        <Link href={`${base}/${m.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                          {nameOf(locale, m)}
                        </Link>
                      </span>
                    </td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, byId.get(m.category_id))}</td>
                    {canSeePrices && (
                      <td className="ui-td">
                        {m.reference_amount !== null && m.reference_unit && m.reference_tax ? (
                          <PriceTag amount={m.reference_amount} unit={m.reference_unit} tax={m.reference_tax} locale={locale} units={units} strong />
                        ) : (
                          <Pill tone="amber">{t.materials.noReference}</Pill>
                        )}
                      </td>
                    )}
                    {canSeePrices && (
                      <td className="ui-td">
                        {m.indicative_amount !== null && m.indicative_unit && m.indicative_tax ? (
                          <PriceTag amount={m.indicative_amount} unit={m.indicative_unit} tax={m.indicative_tax} locale={locale} units={units} />
                        ) : (
                          <span className="text-faint">—</span>
                        )}
                      </td>
                    )}
                    <td className="ui-td">
                      <Pill tone={STATUS_TONE[m.status] ?? 'gray'}>{(t.materials.status as Record<string, string>)[m.status] ?? m.status}</Pill>
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(m.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className={btnGhost}>
                ‹
              </Link>
            ) : (
              <span />
            )}
            <span className="num text-muted">{ltr(`${page} / ${pages}`)}</span>
            {page < pages ? (
              <Link href={pageHref(page + 1)} className={btnGhost}>
                ›
              </Link>
            ) : (
              <span />
            )}
          </div>
        )}
      </Card>
    </>
  )
}
