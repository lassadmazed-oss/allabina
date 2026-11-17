import { Field, btnPrimary, inputCls } from '@/components/ui'
import { saveMaterialAction } from '@/lib/actions/catalog'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { asTree, type Category, type Unit } from '@/lib/queries'

export type MaterialValues = {
  id?: string
  name_ar?: string
  name_fr?: string
  category_id?: string
  unit_code?: string
  brand?: string | null
  manufacturer?: string | null
  description_ar?: string | null
  description_fr?: string | null
}

/** بطاقة المادّة (§3.3) — نفس النموذج للإضافة والتعديل */
export default function MaterialForm({
  locale,
  t,
  categories,
  units,
  values = {},
  readOnly = false,
}: {
  locale: Locale
  t: Dict
  categories: Category[]
  units: Unit[]
  values?: MaterialValues
  readOnly?: boolean
}) {
  const tree = asTree(categories.filter((c) => c.is_active || c.id === values.category_id))

  const fields = (
      <fieldset disabled={readOnly} className="grid gap-3 sm:grid-cols-2">
        <Field label={t.materials.nameAr}>
          <input id="mat-name-ar" name="name_ar" dir="rtl" required defaultValue={values.name_ar ?? ''} className={inputCls} />
        </Field>
        <Field label={t.materials.nameFr}>
          <input id="mat-name-fr" name="name_fr" dir="ltr" required defaultValue={values.name_fr ?? ''} className={inputCls} />
        </Field>
        <Field label={t.materials.category}>
          <select id="mat-category" name="category_id" required defaultValue={values.category_id ?? ''} className={inputCls}>
            <option value="" disabled>
              —
            </option>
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
        </Field>
        <Field label={t.materials.unit}>
          <select id="mat-unit" name="unit_code" required defaultValue={values.unit_code ?? ''} className={inputCls}>
            <option value="" disabled>
              —
            </option>
            {units.map((u) => (
              <option key={u.code} value={u.code}>
                {nameOf(locale, u)} ({u.symbol})
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.materials.brand} optional={t.common.optional}>
          <input id="mat-brand" name="brand" defaultValue={values.brand ?? ''} className={inputCls} />
        </Field>
        <Field label={t.materials.manufacturer} optional={t.common.optional}>
          <input id="mat-manufacturer" name="manufacturer" defaultValue={values.manufacturer ?? ''} className={inputCls} />
        </Field>
        <Field label={t.materials.descriptionAr} optional={t.common.optional}>
          <textarea id="mat-desc-ar" name="description_ar" dir="rtl" rows={3} defaultValue={values.description_ar ?? ''} className={inputCls} />
        </Field>
        <Field label={t.materials.descriptionFr} optional={t.common.optional}>
          <textarea id="mat-desc-fr" name="description_fr" dir="ltr" rows={3} defaultValue={values.description_fr ?? ''} className={inputCls} />
        </Field>
      </fieldset>
  )

  // من لا يملك التعديل يرى البطاقة ولا يجد نموذجاً يُرسَل أصلاً
  if (readOnly) return <div className="grid gap-3">{fields}</div>

  return (
    <form action={saveMaterialAction} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      {values.id && <input type="hidden" name="id" value={values.id} />}
      {fields}
      <div>
        <button type="submit" className={btnPrimary}>
          {values.id ? t.common.save : t.common.add}
        </button>
      </div>
    </form>
  )
}
