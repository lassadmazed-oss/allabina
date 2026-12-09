import FieldMessages from '@/components/admin/kit/FieldMessages'
import { Field, btnPrimary } from '@/components/ui'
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

  // compact (owner 08/12/2026, «admin compact»): the four needed fields two a row (four on a wide screen); the four optional
  // ones behind one line with how many are filled, open by itself once one is
  const filled = [values.brand, values.manufacturer, values.description_ar, values.description_fr].filter((v) => v && v.trim()).length
  const fields = (
      <fieldset disabled={readOnly} className="grid gap-3">
        <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
          <Field label={t.materials.nameAr}>
            <input id="mat-name-ar" name="name_ar" dir="rtl" required minLength={2} defaultValue={values.name_ar ?? ''} className="ui-input" />
          </Field>
          <Field label={t.materials.nameFr}>
            <input id="mat-name-fr" name="name_fr" dir="ltr" required minLength={2} defaultValue={values.name_fr ?? ''} className="ui-input" />
          </Field>
          <Field label={t.materials.category}>
            <select id="mat-category" name="category_id" required defaultValue={values.category_id ?? ''} className="ui-input">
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
            <select id="mat-unit" name="unit_code" required defaultValue={values.unit_code ?? ''} className="ui-input">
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
        </div>
        <details id="mat-more" className="ak-fold mb-0" open={filled > 0 || undefined}>
          <summary>
            {t.materials.brand} · {t.materials.manufacturer} · …{' '}
            <span className="text-muted">
              ({t.common.optional} · <span className="num">{filled}/4</span>)
            </span>
          </summary>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.materials.brand} optional={t.common.optional}>
              <input id="mat-brand" name="brand" defaultValue={values.brand ?? ''} className="ui-input" />
            </Field>
            <Field label={t.materials.manufacturer} optional={t.common.optional}>
              <input id="mat-manufacturer" name="manufacturer" defaultValue={values.manufacturer ?? ''} className="ui-input" />
            </Field>
            <Field label={t.materials.descriptionAr} optional={t.common.optional}>
              <textarea id="mat-desc-ar" name="description_ar" dir="rtl" rows={3} defaultValue={values.description_ar ?? ''} className="ui-input" />
            </Field>
            <Field label={t.materials.descriptionFr} optional={t.common.optional}>
              <textarea id="mat-desc-fr" name="description_fr" dir="ltr" rows={3} defaultValue={values.description_fr ?? ''} className="ui-input" />
            </Field>
          </div>
        </details>
      </fieldset>
  )

  // من لا يملك التعديل يرى البطاقة ولا يجد نموذجاً يُرسَل أصلاً
  if (readOnly) return <div className="grid gap-3">{fields}</div>

  return (
    <form action={saveMaterialAction} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      {values.id && <input type="hidden" name="id" value={values.id} />}
      {/* the server's rules checked on the page: a refusal never empties the form (manager 09/12, sweep finding 2) */}
      <FieldMessages
        messages={{ name_ar: t.err.name_required, name_fr: t.err.name_required, category_id: t.err.category_required, unit_code: t.err.unit_required }}
        fallback={t.err.generic}
      />
      {fields}
      <div>
        <button type="submit" className={btnPrimary}>
          {values.id ? t.common.save : t.common.add}
        </button>
      </div>
    </form>
  )
}
