import Link from 'next/link'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { saveCategoryAction, toggleCategoryAction } from '@/lib/actions/catalog'
import { requireStaff } from '@/lib/auth'
import { formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { asTree, getCategories, type Category } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).categories.title }
}

export default async function CategoriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ edit?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'catalog.read')
  const canManage = session.permissions.has('catalog.structure')
  const base = `/${locale}/admin/categories`

  const [categories, { data: countRows }] = await Promise.all([
    getCategories(),
    sb().from('material_category_counts').select('category_id, materials'),
  ])
  const counts = new Map((countRows ?? []).map((r) => [r.category_id as string, r.materials as number]))
  const tree = asTree(categories)
  const editing = sp.edit && isUuid(sp.edit) ? categories.find((c) => c.id === sp.edit) : undefined

  const Row = ({ c, child }: { c: Category; child?: boolean }) => (
    <tr className={c.is_active ? '' : 'opacity-55'}>
      <td className={tdCls}>
        <span className={child ? 'ps-6 text-ink-soft' : 'font-bold text-brand'}>{nameOf(locale, c)}</span>
        <span className="block text-xs text-faint" style={child ? { paddingInlineStart: '1.5rem' } : undefined}>
          {locale === 'fr' ? c.name_ar : c.name_fr}
        </span>
      </td>
      <td className={`${tdCls} text-xs text-muted`}>{ltr(c.code)}</td>
      <td className={`${tdCls} num`}>{formatNumber(counts.get(c.id) ?? 0)}</td>
      <td className={tdCls}>
        <Pill tone={c.is_active ? 'green' : 'gray'}>{c.is_active ? t.common.active : t.common.inactive}</Pill>
      </td>
      {canManage && (
        <td className={tdCls}>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`${base}?edit=${c.id}`} className={`${btnGhost} ${btnSmall}`}>
              {t.common.edit}
            </Link>
            <form action={toggleCategoryAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={c.id} />
              <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                {c.is_active ? t.common.disable : t.common.enable}
              </button>
            </form>
          </div>
        </td>
      )}
    </tr>
  )

  return (
    <>
      <PageHeader title={t.categories.title} lede={t.categories.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="grid gap-5 @3xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          {tree.length === 0 ? (
            <Empty>{t.categories.empty}</Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className={thCls}>{t.categories.title}</th>
                    <th className={thCls}>{t.categories.code}</th>
                    <th className={thCls}>{t.categories.materialsCount}</th>
                    <th className={thCls}>{t.common.status}</th>
                    {canManage && <th className={thCls}>{t.common.actions}</th>}
                  </tr>
                </thead>
                <tbody>
                  {tree.flatMap(({ parent, children }) => [
                    <Row key={parent.id} c={parent} />,
                    ...children.map((c) => <Row key={c.id} c={c} child />),
                  ])}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {canManage && (
          <Card title={editing ? t.categories.editTitle : t.categories.newTitle} className="h-fit">
            {/* key: النموذج يُعاد من الصفر حين يتبدّل الصنف المعدَّل */}
            <form key={editing?.id ?? 'new'} action={saveCategoryAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <Field label={t.categories.nameAr}>
                <input id="cat-name-ar" name="name_ar" dir="rtl" required defaultValue={editing?.name_ar ?? ''} className={inputCls} />
              </Field>
              <Field label={t.categories.nameFr}>
                <input id="cat-name-fr" name="name_fr" dir="ltr" required defaultValue={editing?.name_fr ?? ''} className={inputCls} />
              </Field>
              <Field label={t.categories.code} hint={t.categories.codeHint} optional={editing ? undefined : t.common.optional}>
                <input id="cat-code" name="code" dir="ltr" defaultValue={editing?.code ?? ''} className={inputCls} />
              </Field>
              <Field label={t.categories.parent}>
                <select id="cat-parent" name="parent_id" defaultValue={editing?.parent_id ?? ''} className={inputCls}>
                  <option value="">{t.categories.noParent}</option>
                  {tree
                    .filter(({ parent }) => parent.id !== editing?.id)
                    .map(({ parent }) => (
                      <option key={parent.id} value={parent.id}>
                        {nameOf(locale, parent)}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={t.categories.sort}>
                <input id="cat-sort" name="sort" type="number" dir="ltr" defaultValue={editing?.sort ?? ''} className={inputCls} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={btnPrimary}>
                  {editing ? t.common.save : t.common.add}
                </button>
                {editing && (
                  <Link href={base} className={btnGhost}>
                    {t.common.cancel}
                  </Link>
                )}
              </div>
            </form>
          </Card>
        )}
      </div>
    </>
  )
}
