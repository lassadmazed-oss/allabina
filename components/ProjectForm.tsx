import { Field, btnPrimary, inputCls } from '@/components/ui'
import { saveProjectAction } from '@/lib/actions/projects'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Governorate } from '@/lib/queries'

export type Named = { code: string; name_ar: string; name_fr: string }
export type StaffOption = { id: string; full_name: string }

export type ProjectValues = {
  id?: string
  name?: string
  project_type_code?: string
  governorate_code?: string
  address?: string | null
  built_area_m2?: number
  floors?: number
  dwellings?: number
  finishing_level_code?: string
  construction_method?: string
  technical_lead_id?: string
  notes?: string | null
  land_reference?: string | null
  planned_start?: string | null
  planned_end?: string | null
}

/** معطيات المشروع (§5.2) — نفس النموذج للإنشاء والتعديل */
export default function ProjectForm({
  locale,
  t,
  types,
  levels,
  methods,
  governorates,
  staff,
  values = {},
  readOnly = false,
}: {
  locale: Locale
  t: Dict
  types: Named[]
  levels: Named[]
  /** طرق البناء (التقليدي، البلوك…): تُعرض خانتها إن أُعطيت */
  methods?: Named[]
  governorates: Governorate[]
  staff: StaffOption[]
  values?: ProjectValues
  readOnly?: boolean
}) {
  const fields = (
    <fieldset disabled={readOnly} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className="sm:col-span-2 lg:col-span-3">
        <Field label={t.projects.name}>
          <input id="prj-name" name="name" required minLength={2} maxLength={160} defaultValue={values.name ?? ''} className={inputCls} />
        </Field>
      </div>
      <Field label={t.projects.type}>
        <select id="prj-type" name="project_type_code" required defaultValue={values.project_type_code ?? ''} className={inputCls}>
          <option value="" disabled>
            —
          </option>
          {types.map((x) => (
            <option key={x.code} value={x.code}>
              {nameOf(locale, x)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.projects.governorate}>
        <select id="prj-gov" name="governorate_code" required defaultValue={values.governorate_code ?? ''} className={inputCls}>
          <option value="" disabled>
            —
          </option>
          {governorates.map((g) => (
            <option key={g.code} value={g.code}>
              {nameOf(locale, g)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.projects.level}>
        <select id="prj-level" name="finishing_level_code" required defaultValue={values.finishing_level_code ?? ''} className={inputCls}>
          <option value="" disabled>
            —
          </option>
          {levels.map((x) => (
            <option key={x.code} value={x.code}>
              {nameOf(locale, x)}
            </option>
          ))}
        </select>
      </Field>
      {methods && methods.length > 0 && (
        <Field label={t.build.label}>
          <select id="prj-method" name="construction_method" defaultValue={values.construction_method ?? 'traditionnel'} className={inputCls}>
            {methods.map((x) => (
              <option key={x.code} value={x.code}>
                {nameOf(locale, x)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={t.projects.area} hint={t.projects.areaHint}>
        <input
          id="prj-area"
          name="built_area_m2"
          inputMode="decimal"
          dir="ltr"
          required
          placeholder="120"
          defaultValue={values.built_area_m2 !== undefined ? String(values.built_area_m2).replace('.', ',') : ''}
          className={inputCls}
        />
      </Field>
      <Field label={t.projects.floors} hint={t.projects.floorsHint}>
        <input id="prj-floors" name="floors" type="number" min={1} max={60} dir="ltr" required defaultValue={values.floors ?? 1} className={inputCls} />
      </Field>
      <Field label={t.projects.dwellings}>
        <input id="prj-dwellings" name="dwellings" type="number" min={1} max={5000} dir="ltr" required defaultValue={values.dwellings ?? 1} className={inputCls} />
      </Field>
      <Field label={t.projects.lead}>
        <select id="prj-lead" name="technical_lead_id" required defaultValue={values.technical_lead_id ?? ''} className={inputCls}>
          <option value="" disabled>
            —
          </option>
          {staff.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label={t.projects.address} optional={t.common.optional}>
          <input id="prj-address" name="address" maxLength={200} defaultValue={values.address ?? ''} className={inputCls} />
        </Field>
      </div>
      {/* §7.1: الأرض والرزنامة */}
      <Field label={t.projects.land} optional={t.common.optional} hint={t.projects.landHint}>
        <input id="prj-land" name="land_reference" maxLength={160} defaultValue={values.land_reference ?? ''} className={inputCls} />
      </Field>
      <Field label={t.projects.plannedStart} optional={t.common.optional}>
        <input id="prj-start" name="planned_start" type="date" dir="ltr" defaultValue={values.planned_start ?? ''} className={inputCls} />
      </Field>
      <Field label={t.projects.plannedEnd} optional={t.common.optional}>
        <input id="prj-end" name="planned_end" type="date" dir="ltr" defaultValue={values.planned_end ?? ''} className={inputCls} />
      </Field>
      <div className="sm:col-span-2 lg:col-span-3">
        <Field label={t.projects.notes} optional={t.common.optional}>
          <textarea id="prj-notes" name="notes" rows={2} maxLength={1000} defaultValue={values.notes ?? ''} className={inputCls} />
        </Field>
      </div>
    </fieldset>
  )

  // من لا يملك التعديل يرى المعطيات ولا يجد نموذجاً يُرسَل
  if (readOnly) return <div className="grid gap-3">{fields}</div>

  return (
    <form action={saveProjectAction} className="grid gap-3">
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
