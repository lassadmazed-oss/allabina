import Link from 'next/link'
import { Field, Pill, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { Btn, Empty, Notice, PageHead, Sheet, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { saveCategoryAction, toggleCategoryAction } from '@/lib/actions/catalog'
import { requireStaff } from '@/lib/auth'
import { formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { CODE_RULE } from '@/lib/input-rules'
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

  // compact (owner 08/12/2026, «admin compact»): no lede; the tree in its own box (a sub-category under its parent, set in);
  // «new category» and «edit» open the form in a sheet (`?edit=` opens it filled, as before)
  const FORM_SHEET = 'category-form'
  const cols: Col[] = [
    { key: 'name', label: t.categories.title, phone: 'title' },
    { key: 'code', label: t.categories.code, phone: 'meta', width: '11rem' },
    { key: 'count', label: t.categories.materialsCount, phone: 'meta', num: true, align: 'end', width: '6rem' },
    { key: 'status', label: t.common.status, phone: 'meta', width: '8rem' },
  ]
  const row = (c: Category, child = false) => ({
    key: c.id,
    tone: c.is_active ? undefined : ('dim' as const),
    cells: {
      name: (
        <span className={child ? 'aa-tree-child' : undefined}>
          <span className={child ? 'text-ink-soft' : 'font-bold text-brand'}>{nameOf(locale, c)}</span>
          <span className="block text-xs font-normal text-faint">{locale === 'fr' ? c.name_ar : c.name_fr}</span>
        </span>
      ),
      code: <span className="num text-xs text-muted">{ltr(c.code)}</span>,
      count: formatNumber(counts.get(c.id) ?? 0),
      status: <Pill tone={c.is_active ? 'green' : 'gray'}>{c.is_active ? t.common.active : t.common.inactive}</Pill>,
    },
    actions: canManage ? (
      <span className="flex flex-wrap items-center gap-2">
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
      </span>
    ) : undefined,
  })
  const rows = tree.flatMap(({ parent, children }) => [row(parent), ...children.map((c) => row(c, true))])

  return (
    <>
      <PageHead
        title={t.categories.title}
        action={
          canManage ? (
            editing ? (
              <Link href={base} className={btn('gold', 'sm')}>
                {t.categories.newTitle}
              </Link>
            ) : (
              <Btn sheet={FORM_SHEET} kind="gold" size="sm">
                {t.categories.newTitle}
              </Btn>
            )
          ) : undefined
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {tree.length === 0 ? (
        <Empty ai="bricks" title={t.categories.empty} />
      ) : (
        <Fit className="ak-fit--card" label={t.categories.title}>
          <Table cols={cols} rows={rows} caption={t.categories.title} actionsLabel={t.common.actions} />
        </Fit>
      )}

      {canManage && (
        <Sheet
          id={FORM_SHEET}
          title={editing ? t.categories.editTitle : t.categories.newTitle}
          kicker={editing ? nameOf(locale, editing) : undefined}
          defaultOpen={!!editing || !!sp.err}
          closeHref={editing || sp.err ? base : undefined}
          closeLabel={t.v4admin.close}
          notice={<Notice err={sp.err} t={t} />}
        >
          {/* key: النموذج يُعاد من الصفر حين يتبدّل الصنف المعدَّل */}
          <form key={editing?.id ?? 'new'} action={saveCategoryAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            {editing && <input type="hidden" name="id" value={editing.id} />}
            {/* the server's rules checked on the page: a refusal never empties the form (manager 09/12, sweep finding 2) */}
            <FieldMessages
              messages={{ name_ar: t.err.name_required, name_fr: t.err.name_required, code: t.err.code_invalid }}
              fallback={t.err.generic}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.categories.nameAr}>
                <input
                  id="cat-name-ar"
                  name="name_ar"
                  dir="rtl"
                  required
                  minLength={2}
                  defaultValue={editing?.name_ar ?? ''}
                  className="ui-input"
                />
              </Field>
              <Field label={t.categories.nameFr}>
                <input
                  id="cat-name-fr"
                  name="name_fr"
                  dir="ltr"
                  required
                  minLength={2}
                  defaultValue={editing?.name_fr ?? ''}
                  className="ui-input"
                />
              </Field>
            </div>
            <Field label={t.categories.code} hint={t.categories.codeHint} optional={editing ? undefined : t.common.optional}>
              <input id="cat-code" name="code" dir="ltr" pattern={CODE_RULE} defaultValue={editing?.code ?? ''} className="ui-input" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <Field label={t.categories.parent}>
                <select id="cat-parent" name="parent_id" defaultValue={editing?.parent_id ?? ''} className="ui-input">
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
                <input id="cat-sort" name="sort" type="number" dir="ltr" defaultValue={editing?.sort ?? ''} className="ui-input" />
              </Field>
            </div>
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
        </Sheet>
      )}
    </>
  )
}
