import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Empty, MoreItem, Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { btnDanger, btnGold, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import ArticlesBulk from '@/components/admin/ArticlesBulk'
import { decideArticleAction, publishArticlesAction, saveChoiceCategoryAction } from '@/lib/actions/articles'
import { requirePartnersOffice } from '@/lib/partner-office-guard'
import { coversOf, getArticlesToDecide, getChoiceCategories } from '@/lib/choice-queries'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { pick } from '@/components/ds/parts'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { fileImage } from '@/lib/file-image'
import { sb } from '@/lib/supabase'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.adminTitle }
}

const decimal = (n: number) => String(n).replace('.', ',')

/**
 * كاتالوج الاختيارات عند الإدارة (المرحلة 2): قطع الشركاء التي تنتظر القرار — الحريف
 * لا يرى ثمناً لم يمرّ على أحد — وأصناف الاختيارات ومعاملات كمّياتها.
 * Admin compact (owner 08/12/2026, part B): no lede; what waits for a decision first, short rows in a box that scrolls;
 * the categories table folded behind one line with its count; the public catalogue behind «more».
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
  const v = t.v4admin
  const session = await requirePartnersOffice(locale)
  // قبول ما ينشره الشريك علامة، وأصناف كاتالوج الاختيارات علامة (25/11/2026)
  const canDecide = session.permissions.has('suppliers.content')
  const canManage = session.permissions.has('suppliers.choices')

  const [pending, categories, { data: itemData }] = await Promise.all([
    getArticlesToDecide(),
    getChoiceCategories(false),
    // بنود المكتبة (26/11/2026): البند اللي يعطي التركيب لكلّ صنف
    sb().from('work_items').select('code, name_ar, name_fr').eq('is_active', true).order('sort'),
  ])
  const workItems = (itemData ?? []) as { code: string; name_ar: string; name_fr: string }[]
  const covers = await coversOf(pending.map((a) => a.id))
  const category = (code: string) => categories.find((x) => x.code === code)

  return (
    <>
      <PageHead
        title={c.adminTitle}
        sub={`${c.toDecide}: ${formatQuantity(pending.length)}`}
        more={
          <>
            <MoreItem href={`/${locale}/choix`} ai="shop" label={c.title} />
            {session.permissions.has('users.manage') && <MoreItem href={`/${locale}/admin/choix/comptes`} ai="key" label={pick(locale)('كونتوات المنتوجات', 'Comptes produits')} />}
          </>
        }
        moreLabel={v.more}
        closeLabel={v.close}
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {canDecide && pending.length > 1 && (
        <ArticlesBulk
          action={publishArticlesAction}
          locale={locale}
          list={pending.map((a) => a.id).join()}
          words={{ all: pick(locale)('علّم الكلّ', 'Tout sélectionner'), picked: pick(locale)('{n} مختارين', '{n} sélectionnés'), publish: pick(locale)('صادق على المختارين', 'Valider la sélection') }}
        />
      )}
      {pending.length === 0 ? (
        <Empty ai="shop" title={c.nothingToDecide} />
      ) : (
        <Fit className="mb-2.5" label={c.toDecide} min={260}>
          <ul id="articles-to-decide" className="grid gap-2">
            {pending.map((a) => {
              const cat = category(a.category_code)
              return (
                <li key={a.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-xl border border-line bg-surface p-2.5 [&>:nth-child(3)]:col-span-2 @3xl:grid-cols-[auto_minmax(0,1fr)_auto] @3xl:items-center @3xl:[&>:nth-child(3)]:col-span-1">
                  <label className="flex items-center gap-2.5">
                    {canDecide && pending.length > 1 && <input type="checkbox" form="articles-bulk" name="ids" value={a.id} aria-label={a.name} className="size-5 shrink-0 accent-brand" />}
                    <span className="block h-14 w-14 overflow-hidden rounded-lg bg-surface-2">
                      {covers.get(a.id) && (
                        // eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص صلاحية الموظّف
                        <img {...fileImage(`/api/files/partner/${covers.get(a.id)}`, 'small')} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                    </span>
                  </label>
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
                      {a.suppliers?.is_house && a.users ? `· ${a.users.full_name} ` : ''}· {formatDate(a.created_at)}
                    </p>
                    {a.description && (
                      <details className="mt-0.5 text-sm">
                        <summary className="cursor-pointer text-xs font-semibold text-muted">{v.kit.open}</summary>
                        <p className="mt-1 leading-6 whitespace-pre-line text-ink-soft">{a.description}</p>
                      </details>
                    )}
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
        </Fit>
      )}

      {/* الأصناف ومعاملاتها: مطويّة، سطر واحد بعددها */}
      <details id="categories" className="ak-fold scroll-mt-4" style={{ marginBottom: 0 }}>
        <summary>
          {c.categoriesTitle} <span className="num text-muted">· {formatQuantity(categories.length)}</span>
        </summary>
        <div>
          <p className="mb-2 text-xs text-muted">{c.categoriesHint}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.categories.nameAr}</th>
                  <th className="ui-th">{t.categories.nameFr}</th>
                  <th className="ui-th">{c.mode}</th>
                  <th className="ui-th">{c.areaFactor}</th>
                  <th className="ui-th">{c.perHundred}</th>
                  <th className="ui-th">{t.choiceDevis.workItem}</th>
                  <th className="ui-th">{t.common.active}</th>
                  <th className="ui-th"></th>
                </tr>
              </thead>
              <tbody>
                {categories.map((x) => {
                  const form = `cat-${x.code}`
                  return (
                    <tr key={x.code}>
                      <td className="ui-td">
                        <form id={form} action={saveChoiceCategoryAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="code" value={x.code} />
                        </form>
                        <input form={form} name="name_ar" required defaultValue={x.name_ar} aria-label={t.categories.nameAr} disabled={!canManage} className={`${inputCls} min-w-28`} />
                      </td>
                      <td className="ui-td">
                        <input form={form} name="name_fr" dir="ltr" required defaultValue={x.name_fr} aria-label={t.categories.nameFr} disabled={!canManage} className={`${inputCls} min-w-28`} />
                      </td>
                      <td className={`${tdCls} text-muted`}>{c.unit[x.quantity_mode]}</td>
                      <td className="ui-td">
                        {x.quantity_mode === 'area' ? (
                          <input form={form} name="area_factor" inputMode="decimal" dir="ltr" defaultValue={decimal(x.area_factor)} aria-label={c.areaFactor} disabled={!canManage} className={`${inputCls} w-24`} />
                        ) : (
                          <input form={form} type="hidden" name="area_factor" value={decimal(x.area_factor)} />
                        )}
                      </td>
                      <td className="ui-td">
                        {x.quantity_mode === 'count' ? (
                          <input form={form} name="count_per_100m2" inputMode="decimal" dir="ltr" defaultValue={decimal(x.count_per_100m2)} aria-label={c.perHundred} disabled={!canManage} className={`${inputCls} w-24`} />
                        ) : (
                          <input form={form} type="hidden" name="count_per_100m2" value={decimal(x.count_per_100m2)} />
                        )}
                      </td>
                      <td className="ui-td">
                        <select
                          form={form}
                          id={`cat-${x.code}-item`}
                          name="work_item_code"
                          defaultValue={x.work_item_code ?? ''}
                          aria-label={t.choiceDevis.workItem}
                          title={t.choiceDevis.workItemHint}
                          disabled={!canManage}
                          className={`${inputCls} max-w-56`}
                        >
                          <option value="">{t.choiceDevis.noWorkItem}</option>
                          {workItems.map((w) => (
                            <option key={w.code} value={w.code}>
                              {w.code} — {nameOf(locale, w)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="ui-td">
                        <input form={form} type="checkbox" name="is_active" defaultChecked={x.is_active} aria-label={t.common.active} disabled={!canManage} className="accent-brand" />
                      </td>
                      <td className="ui-td">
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
        </div>
      </details>
    </>
  )
}
