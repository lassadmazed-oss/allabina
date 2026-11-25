import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Card, Empty, Field, Flash, PageHeader, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { decideArticleAction, saveChoiceCategoryAction } from '@/lib/actions/articles'
import { requireStaff } from '@/lib/auth'
import { coversOf, getArticlesToDecide, getChoiceCategories } from '@/lib/choice-queries'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.adminTitle }
}

const decimal = (n: number) => String(n).replace('.', ',')

/**
 * كاتالوج الاختيارات عند الإدارة (المرحلة 2): قطع الشركاء التي تنتظر القرار — الحريف
 * لا يرى ثمناً لم يمرّ على أحد — وأصناف الاختيارات ومعاملات كمّياتها.
 */
export default async function ChoicesAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const session = await requireStaff(locale, 'suppliers.read')
  // قبول ما ينشره الشريك علامة، وأصناف كاتالوج الاختيارات علامة (25/11/2026)
  const canDecide = session.permissions.has('suppliers.content')
  const canManage = session.permissions.has('suppliers.choices')

  const [pending, categories] = await Promise.all([getArticlesToDecide(), getChoiceCategories(false)])
  const covers = await coversOf(pending.map((a) => a.id))
  const category = (code: string) => categories.find((x) => x.code === code)

  return (
    <>
      <PageHeader
        title={c.adminTitle}
        lede={c.adminLede}
        action={
          <Link href={`/${locale}/choix`} className={btnGhost}>
            {c.title}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={c.toDecide}>
        {pending.length === 0 ? (
          <Empty>{c.nothingToDecide}</Empty>
        ) : (
          <ul id="articles-to-decide" className="grid gap-3">
            {pending.map((a) => {
              const cat = category(a.category_code)
              return (
                <li key={a.id} className="grid gap-3 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:items-start">
                  <span className="block h-20 w-20 overflow-hidden rounded-lg bg-surface-2">
                    {covers.get(a.id) && (
                      // eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص صلاحية الموظّف
                      <img {...fileImage(`/api/files/partner/${covers.get(a.id)}`, 'small')} alt="" loading="lazy" className="h-full w-full object-cover" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {a.name} <span className="num text-xs font-normal text-muted">{ltr(a.ref)}</span>
                    </p>
                    <p className="text-sm text-ink-soft">
                      {nameOf(locale, cat)} · <span className="num font-bold text-brand">{formatMoney(a.price, locale)}</span> {cat ? c.unit[cat.quantity_mode] : ''}
                      <AmountWords amount={a.price} locale={locale} />
                    </p>
                    <p className="text-xs text-muted">
                      <Link href={`/${locale}/admin/fournisseurs/${a.supplier_id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {a.suppliers?.company_name ?? '—'}
                      </Link>{' '}
                      · {formatDate(a.created_at)}
                    </p>
                    {a.description && <p className="mt-1 text-sm leading-6 whitespace-pre-line text-ink-soft">{a.description}</p>}
                  </div>
                  {canDecide && (
                    <div className="grid gap-2">
                      <form action={decideArticleAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="to" value="published" />
                        <button type="submit" className={`${btnGold} ${btnSmall} w-full`}>
                          {c.publish}
                        </button>
                      </form>
                      <form action={decideArticleAction} className="flex items-center gap-1.5">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="to" value="refused" />
                        <input name="reason" required minLength={3} maxLength={300} aria-label={c.refuseReason} placeholder={c.refuseReason} className={`${inputCls} w-40`} />
                        <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                          {c.refuse}
                        </button>
                      </form>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <div id="categories" className="mt-5 scroll-mt-4">
        <Card title={c.categoriesTitle} hint={c.categoriesHint}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.categories.nameAr}</th>
                  <th className={thCls}>{t.categories.nameFr}</th>
                  <th className={thCls}>{c.mode}</th>
                  <th className={thCls}>{c.areaFactor}</th>
                  <th className={thCls}>{c.perHundred}</th>
                  <th className={thCls}>{t.common.active}</th>
                  <th className={thCls}></th>
                </tr>
              </thead>
              <tbody>
                {categories.map((x) => {
                  const form = `cat-${x.code}`
                  return (
                    <tr key={x.code}>
                      <td className={tdCls}>
                        <form id={form} action={saveChoiceCategoryAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="code" value={x.code} />
                        </form>
                        <input form={form} name="name_ar" required defaultValue={x.name_ar} aria-label={t.categories.nameAr} disabled={!canManage} className={`${inputCls} min-w-28`} />
                      </td>
                      <td className={tdCls}>
                        <input form={form} name="name_fr" dir="ltr" required defaultValue={x.name_fr} aria-label={t.categories.nameFr} disabled={!canManage} className={`${inputCls} min-w-28`} />
                      </td>
                      <td className={`${tdCls} text-muted`}>{c.unit[x.quantity_mode]}</td>
                      <td className={tdCls}>
                        {x.quantity_mode === 'area' ? (
                          <input form={form} name="area_factor" inputMode="decimal" dir="ltr" defaultValue={decimal(x.area_factor)} aria-label={c.areaFactor} disabled={!canManage} className={`${inputCls} w-24`} />
                        ) : (
                          <input form={form} type="hidden" name="area_factor" value={decimal(x.area_factor)} />
                        )}
                      </td>
                      <td className={tdCls}>
                        {x.quantity_mode === 'count' ? (
                          <input form={form} name="count_per_100m2" inputMode="decimal" dir="ltr" defaultValue={decimal(x.count_per_100m2)} aria-label={c.perHundred} disabled={!canManage} className={`${inputCls} w-24`} />
                        ) : (
                          <input form={form} type="hidden" name="count_per_100m2" value={decimal(x.count_per_100m2)} />
                        )}
                      </td>
                      <td className={tdCls}>
                        <input form={form} type="checkbox" name="is_active" defaultChecked={x.is_active} aria-label={t.common.active} disabled={!canManage} className="accent-brand" />
                      </td>
                      <td className={tdCls}>
                        {canManage && (
                          <button form={form} type="submit" className={`${btnPrimary} ${btnSmall}`}>
                            {t.common.save}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  )
}
