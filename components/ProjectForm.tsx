import { Field, btnPrimary } from '@/components/ui'
import '@/styles/v4/admin-fit.css'
import { saveProjectAction } from '@/lib/actions/projects'
import { displayPhone } from '@/lib/citizens'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { SCOPE_PARTS } from '@/lib/price-status'
import { CONTRACT_MODES, DEFAULT_CONTRACT_VAT } from '@/lib/project-card'
import type { Governorate } from '@/lib/queries'

export type Named = { code: string; name_ar: string; name_fr: string }
export type StaffOption = { id: string; full_name: string }

export type ProjectValues = {
  id?: string
  name?: string
  project_type_code?: string
  governorate_code?: string
  address?: string | null
  built_area_m2?: number | null
  floors?: number | null
  dwellings?: number | null
  finishing_level_code?: string | null
  construction_method?: string
  technical_lead_id?: string
  notes?: string | null
  land_reference?: string | null
  planned_start?: string | null
  planned_end?: string | null
  client_name?: string | null
  client_phone?: string | null
  contract_amount?: number | null
  contract_tax_mode?: string
  contract_vat_rate?: number
  contract_signed_on?: string | null
  contract_ref?: string | null
  /** «جابو» (البريم، القطعة 2): ملفّ الموظّف اللي جاب الحريف */
  brought_by_staff?: string | null
  /** الأشغال المطلوبة (26/11/2026): null = ما تحدّدتش */
  work_scope?: string[] | null
}

/** رقمٌ في خانة: بالفاصلة التونسية، بلا عزل اتّجاهي (الخانة نفسها dir="ltr") */
const inField = (value: number | null | undefined): string => (value === null || value === undefined ? '' : String(value).replace('.', ','))

const group = 'grid grid-cols-2 gap-3 lg:grid-cols-3'
const legend = 'display mb-2 text-sm font-bold text-brand'

/**
 * بطاقة المشروع (24/11/2026) — نفس النموذج للإنشاء والتعديل، بترتيب السؤال: شنوّا الخدمة ووين، لشكون،
 * بقدّاش، ووقتاش. تفاصيل البناء (مساحة، طوابق، تشطيب) مطويّة: تُكتب للدار، وتُترك للسور وتهيئة المحلّ.
 */
export default function ProjectForm({
  locale,
  t,
  types,
  levels,
  methods,
  governorates,
  staff,
  values = {},
  contract = true,
  defaultVat = DEFAULT_CONTRACT_VAT,
  bringers = [],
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
  /** خانات العقد لمن يكتب العقد (projects.contract، 25/11/2026). بدونها لا تُعرض، والخادم لا يقرؤها ولو بُعثت */
  contract?: boolean
  /** نسبة الأداء المقترَحة لعقد ما تكتبش: نسبة الإدارة (30/11/2026) */
  defaultVat?: number
  /** «شكون جاب الحريف؟»: ملفّات الموظّفين (مع العقد) */
  bringers?: StaffOption[]
}) {
  const p = t.projects
  // كلّ مطويّة تقول كم خانة مكتوبة فيها (admin compact، 09/12/2026: «سطر واحد بعدده»، حتّى في التعديل)
  const filled = (...list: unknown[]) => list.filter((v) => v !== null && v !== undefined && v !== '').length
  const building = filled(values.built_area_m2, values.floors, values.dwellings, values.finishing_level_code, values.land_reference)
  const contracted = filled(values.contract_amount, values.contract_signed_on, values.contract_ref, values.brought_by_staff)
  const planned = filled(values.planned_start, values.planned_end)
  const count = (n: number) => (n > 0 ? <span className="num ms-1 text-muted">({n})</span> : null)

  return (
    <form action={saveProjectAction} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <section>
        <h2 className={`${legend} max-sm:sr-only`}>{p.cardWork}</h2>
        <div className={group}>
          <Field label={p.type}>
            <select id="prj-type" name="project_type_code" required defaultValue={values.project_type_code ?? ''} className="ui-input">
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
          <Field label={p.governorate}>
            <select id="prj-gov" name="governorate_code" required defaultValue={values.governorate_code ?? ''} className="ui-input">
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
          <Field label={p.address} optional={t.common.optional}>
            <input id="prj-address" name="address" maxLength={200} defaultValue={values.address ?? ''} className="ui-input" />
          </Field>
          <div className="lg:col-span-3">
            <Field label={p.name} optional={t.common.optional} hint={p.nameHint}>
              <input id="prj-name" name="name" maxLength={160} defaultValue={values.name ?? ''} className="ui-input" />
            </Field>
          </div>
        </div>
      </section>

      <section>
        <h2 className={`${legend} max-sm:sr-only`}>{p.cardClient}</h2>
        <div className={group}>
          {/* مشروع جديد يُكتب بحريفه؛ مشروع فُتح من مطلب حريفُه في مطلبه */}
          <Field label={p.clientName} optional={values.id ? t.common.optional : undefined}>
            <input id="prj-client" name="client_name" required={!values.id} minLength={2} maxLength={120} defaultValue={values.client_name ?? ''} className="ui-input" />
          </Field>
          <Field label={p.clientPhone} optional={t.common.optional} hint={p.clientPhoneHint}>
            <input id="prj-phone" name="client_phone" inputMode="tel" dir="ltr" maxLength={20} defaultValue={values.client_phone ? displayPhone(values.client_phone) : ''} className="ui-input" />
          </Field>
        </div>
      </section>

      {/* the contract, the calendar and the building details: one row each, side by side, with how many fields are written
          (admin compact, 09/12/2026); the calendar opens by itself when its lead is missing (a required field never hides) */}
      <div className="ak-folds grid-flow-dense grid-cols-2 items-start sm:grid-cols-3">
        {contract && (
          <details id="prj-contract" className="ak-fold open:col-span-full">
            <summary>
              {p.cardContract}
              {count(contracted)}
            </summary>
            <div className={group}>
              <Field label={p.contractAmount} optional={t.common.optional} hint={p.contractAmountHint}>
                <input id="prj-amount" name="contract_amount" inputMode="decimal" dir="ltr" maxLength={20} defaultValue={inField(values.contract_amount)} className="ui-input" />
              </Field>
              <Field label={t.expenses.basis}>
                <select id="prj-tax" name="contract_tax_mode" defaultValue={values.contract_tax_mode ?? 'HT'} className="ui-input">
                  {CONTRACT_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {p.contractModes[mode]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.expenses.vatRate}>
                <input id="prj-vat" name="contract_vat_rate" inputMode="decimal" dir="ltr" maxLength={6} defaultValue={inField(values.contract_vat_rate ?? defaultVat)} className="ui-input" />
              </Field>
              <Field label={p.contractSignedOn} optional={t.common.optional}>
                <input id="prj-signed" name="contract_signed_on" type="date" dir="ltr" defaultValue={values.contract_signed_on ?? ''} className="ui-input" />
              </Field>
              <Field label={p.contractRef} optional={t.common.optional}>
                <input id="prj-contract-ref" name="contract_ref" dir="ltr" maxLength={60} defaultValue={values.contract_ref ?? ''} className="ui-input" />
              </Field>
              <Field label={p.broughtBy} optional={t.common.optional} hint={p.broughtByHint}>
                <select id="prj-brought-by" name="brought_by_staff" defaultValue={values.brought_by_staff ?? ''} className="ui-input">
                  <option value="">{p.broughtByNone}</option>
                  {bringers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </details>
        )}
        <details id="prj-calendar" className="ak-fold open:col-span-full" open={!values.technical_lead_id}>
          <summary>
            {p.cardCalendar}
            {count(planned)}
          </summary>
          <div className={group}>
            {/* §7.1: الرزنامة */}
            <Field label={p.plannedStart} optional={t.common.optional}>
              <input id="prj-start" name="planned_start" type="date" dir="ltr" defaultValue={values.planned_start ?? ''} className="ui-input" />
            </Field>
            <Field label={p.plannedEnd} optional={t.common.optional}>
              <input id="prj-end" name="planned_end" type="date" dir="ltr" defaultValue={values.planned_end ?? ''} className="ui-input" />
            </Field>
            <Field label={p.lead}>
              <select id="prj-lead" name="technical_lead_id" required defaultValue={values.technical_lead_id ?? ''} className="ui-input">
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
          </div>
        </details>
        <details id="prj-building" className="ak-fold open:col-span-full">
          <summary>
            {p.cardBuilding}
            {count(building)}
          </summary>
          <div>
            <p className="mb-3 text-xs text-muted">{p.cardBuildingHint}</p>
            <div className={group}>
              <Field label={p.area} optional={t.common.optional} hint={p.areaHint}>
                <input id="prj-area" name="built_area_m2" inputMode="decimal" dir="ltr" maxLength={12} defaultValue={inField(values.built_area_m2)} className="ui-input" />
              </Field>
              <Field label={p.floors} optional={t.common.optional} hint={p.floorsHint}>
                <input id="prj-floors" name="floors" type="number" min={1} max={60} dir="ltr" defaultValue={values.floors ?? ''} className="ui-input" />
              </Field>
              <Field label={p.dwellings} optional={t.common.optional}>
                <input id="prj-dwellings" name="dwellings" type="number" min={1} max={5000} dir="ltr" defaultValue={values.dwellings ?? ''} className="ui-input" />
              </Field>
              <Field label={p.level} optional={t.common.optional}>
                <select id="prj-level" name="finishing_level_code" defaultValue={values.finishing_level_code ?? ''} className="ui-input">
                  <option value="">—</option>
                  {levels.map((x) => (
                    <option key={x.code} value={x.code}>
                      {nameOf(locale, x)}
                    </option>
                  ))}
                </select>
              </Field>
              {methods && methods.length > 0 && (
                <Field label={t.build.label}>
                  <select id="prj-method" name="construction_method" defaultValue={values.construction_method ?? 'traditionnel'} className="ui-input">
                    {methods.map((x) => (
                      <option key={x.code} value={x.code}>
                        {nameOf(locale, x)}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label={p.land} optional={t.common.optional} hint={p.landHint}>
                <input id="prj-land" name="land_reference" maxLength={160} defaultValue={values.land_reference ?? ''} className="ui-input" />
              </Field>
            </div>
          </div>
        </details>
        {/* الأشغال المطلوبة (26/11/2026): «مطلب الأشغال الكبرى ما يخرجش فيه تشطيب» — الديفي ياخو كان لوطاتها */}
        <details id="prj-scope-fold" className="ak-fold open:col-span-full">
          <summary>
            {t.scope.title}
            {count(values.work_scope?.length ?? 0)}
          </summary>
          <div>
            <fieldset id="prj-scope" className="grid gap-2">
              <legend className="sr-only">{t.scope.title}</legend>
              <input type="hidden" name="work_scope_present" value="1" />
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {SCOPE_PARTS.map((part) => (
                  <label key={part} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="work_scope" value={part} defaultChecked={values.work_scope?.includes(part) ?? false} />
                    {t.scope.parts[part]}
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted">
                {t.scope.hint} {t.scope.all}.
              </p>
            </fieldset>
          </div>
        </details>
        <details id="prj-notes-fold" className="ak-fold open:col-span-full">
          <summary>
            {p.notes}
            {count(filled(values.notes))}
          </summary>
          <div>
            <textarea id="prj-notes" name="notes" aria-label={p.notes} rows={2} maxLength={1000} defaultValue={values.notes ?? ''} className="ui-input" />
          </div>
        </details>
      </div>

      <div>
        <button type="submit" className={btnPrimary}>
          {values.id ? t.common.save : p.cardSave}
        </button>
      </div>
    </form>
  )
}
