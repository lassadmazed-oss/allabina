import Link from 'next/link'
import { PriceStatePill, PriceTag } from '@/components/price'
import { PRICE_STATES, isPriceState } from '@/lib/prices'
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
  /** حالة السوم من القاعدة (26/11/2026) */
  price_state: string
}

export default async function MaterialsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; cat?: string; status?: string; ref?: string; etat?: string; p?: string; ok?: string; err?: string }>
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
  // حالة السوم (المرحلة 2): ناقص، استرشادي، عرض مزوّد، معتمد، منتهي
  const priceState = canSeePrices && isPriceState(sp.etat) ? sp.etat : ''
  const page = Math.max(1, Number.parseInt(sp.p ?? '1', 10) || 1)

  // السرعة (25/11/2026): القائمة ما تستنّاش الأصناف كان ما فمّاش تصفية بصنف؛ والصور كيف توصل القائمة
  const categoriesRead = getCategories()
  const listRead = (async () => {
    let query = sb()
      .from('material_overview')
      .select(
        // الأسوام ما تتقراش لمن ما عندوش «prices.read» (26/11/2026)
        canSeePrices
          ? 'id, ref, name_ar, name_fr, category_id, unit_code, status, updated_at, reference_amount, reference_unit, reference_tax, indicative_amount, indicative_unit, indicative_tax, price_state'
          : 'id, ref, name_ar, name_fr, category_id, unit_code, status, updated_at',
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
    if (priceState) query = query.eq('price_state', priceState)
    const { data, count } = await query.order('updated_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1)
    const found = (data ?? []) as unknown as Row[]
    const ids = found.map((r) => r.id)
    // الصورة الرئيسية لكلّ مادّة في هذه الصفحة، وعائلتها ومراجعها (26/11/2026)
    const [{ data: photos }, { data: kinship }, { data: children }] = found.length
      ? await Promise.all([
          sb().from('material_images').select('id, material_id').eq('is_primary', true).in('material_id', ids),
          sb().from('materials').select('id, is_family, parent_id').in('id', ids),
          sb().from('materials').select('parent_id').in('parent_id', ids).neq('status', 'refused'),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }]
    // رمز العائلة لكلّ مرجع في الصفحة
    const parentIds = [...new Set(((kinship ?? []) as { parent_id: string | null }[]).map((k) => k.parent_id).filter((p): p is string => !!p))]
    const { data: parents } = parentIds.length ? await sb().from('materials').select('id, ref').in('id', parentIds) : { data: [] }
    const parentRef = new Map(((parents ?? []) as { id: string; ref: string }[]).map((p) => [p.id, p.ref]))
    const kinshipData = ((kinship ?? []) as { id: string; is_family: boolean; parent_id: string | null }[]).map((k) => ({
      ...k,
      parent: k.parent_id ? { ref: parentRef.get(k.parent_id) ?? '' } : null,
    }))
    return { rows: found, total: count ?? 0, photoData: photos, kinshipData, childData: children }
  })()
  const [categories, units, { rows, total, photoData, kinshipData, childData }] = await Promise.all([categoriesRead, getUnits(), listRead])
  // العائلة وعدد مراجعها؛ المرجع وعائلته
  const kin = new Map(kinshipData.map((k) => [k.id, k]))
  const childCount = new Map<string, number>()
  for (const c of (childData ?? []) as { parent_id: string }[]) childCount.set(c.parent_id, (childCount.get(c.parent_id) ?? 0) + 1)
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
    if (priceState) u.set('etat', priceState)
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
        <form className="grid gap-3 @2xl:grid-cols-[1fr_14rem_12rem_12rem_auto]">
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
          {canSeePrices && (
            <select id="f-etat" name="etat" defaultValue={priceState} aria-label={t.prices.stateLabel} className="ui-input">
              <option value="">{t.materials.anyPriceState}</option>
              {PRICE_STATES.map((s) => (
                <option key={s} value={s}>
                  {t.prices.state[s]}
                </option>
              ))}
            </select>
          )}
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
                  {canSeePrices && <th className="ui-th">{t.prices.stateLabel}</th>}
                  <th className="ui-th">{t.common.status}</th>
                  <th className="ui-th">{t.materials.updated}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className={`${tdCls} text-xs text-muted`}>
                      {ltr(m.ref)}
                      {kin.get(m.id)?.is_family && (
                        <span className="mt-1 block">
                          <Pill tone="gray">
                            {t.materials.family}
                            {childCount.get(m.id) ? ` · ${childCount.get(m.id)} ${t.materials.references}` : ''}
                          </Pill>
                        </span>
                      )}
                      {kin.get(m.id)?.parent && <span className="mt-1 block text-faint">{t.materials.ofFamily} {ltr(kin.get(m.id)?.parent?.ref ?? '')}</span>}
                    </td>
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
                          <>
                            <PriceTag amount={m.indicative_amount} unit={m.indicative_unit} tax={m.indicative_tax} locale={locale} units={units} />
                            {/* سوم يجمع برشا منتوجات: ما يدخلش الديفي وحدو */}
                            {kin.get(m.id)?.is_family && <span className="mt-1 block text-xs text-muted">{t.materials.familyPrice}</span>}
                          </>
                        ) : (
                          <span className="text-faint">—</span>
                        )}
                      </td>
                    )}
                    {canSeePrices && (
                      <td className="ui-td">
                        <PriceStatePill state={m.price_state} t={t} />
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
