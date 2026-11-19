import { Field, btnPrimary, inputCls } from '@/components/ui'
import { saveModelAction } from '@/lib/actions/models'
import type { Dict, Locale } from '@/lib/i18n'
import type { HouseModel } from '@/lib/model-queries'

const decimal = (n: number | null | undefined): string => (n === null || n === undefined ? '' : String(Number(n)).replace('.', ','))

/** أنواع المسكن في نموذج — نفس قيد القاعدة. هنا لا في ملفّ المواطنين: فضاء الشريك يستعمل هذا النموذج. */
const TYPES = ['maison', 'villa', 'duplex', 'appartement', 'autre'] as const

/**
 * نموذج مسكن — نفس النموذج للإضافة وللتعديل، في الإدارة وفي فضاء المعماري.
 *
 * الإدارة تكتب الرمز والترتيب وتختار صاحب التصميم (`architects`)؛ المعماري يكتب تصميمه
 * هو (`simple`): صاحبه من جلسته، ورمزه يُشتقّ من عنوانه.
 */
export default function ModelForm({
  locale,
  t,
  model,
  action = saveModelAction,
  simple = false,
  architects,
  disabled = false,
}: {
  locale: Locale
  t: Dict
  model?: HouseModel
  action?: (form: FormData) => Promise<void>
  simple?: boolean
  architects?: { id: string; company_name: string }[]
  disabled?: boolean
}) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="locale" value={locale} />
      {model && <input type="hidden" name="id" value={model.id} />}
      <fieldset disabled={disabled} className="contents">
        <div className="sm:col-span-2">
          <Field label={t.offers.titleAr}>
            <input id="mo-title-ar" name="title_ar" required minLength={2} maxLength={160} dir="rtl" defaultValue={model?.title_ar ?? ''} className={inputCls} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label={t.offers.titleFr}>
            <input id="mo-title-fr" name="title_fr" required minLength={2} maxLength={160} dir="ltr" defaultValue={model?.title_fr ?? ''} className={inputCls} />
          </Field>
        </div>
        <Field label={t.sim.step1}>
          <select id="mo-type" name="housing_type" required defaultValue={model?.housing_type ?? 'maison'} className={inputCls}>
            {TYPES.map((x) => (
              <option key={x} value={x}>
                {(t.requests.types as Record<string, string>)[x] ?? x}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.models.area} hint={t.projects.areaHint}>
          <input id="mo-area" name="area_m2" required inputMode="decimal" dir="ltr" defaultValue={decimal(model?.area_m2)} className={inputCls} />
        </Field>
        <Field label={t.sim.floors}>
          <input id="mo-floors" name="floors" type="number" required min={1} max={5} dir="ltr" defaultValue={model?.floors ?? 1} className={inputCls} />
        </Field>
        {!simple && (
          <Field label={t.models.sort} optional={t.common.optional}>
            <input id="mo-sort" name="sort" type="number" min={0} dir="ltr" defaultValue={model?.sort ?? ''} className={inputCls} />
          </Field>
        )}
        <Field label={t.models.bedrooms} optional={t.common.optional}>
          <input id="mo-bedrooms" name="bedrooms" type="number" min={0} max={20} dir="ltr" defaultValue={model?.bedrooms ?? ''} className={inputCls} />
        </Field>
        <Field label={t.models.bathrooms} optional={t.common.optional}>
          <input id="mo-bathrooms" name="bathrooms" type="number" min={0} max={20} dir="ltr" defaultValue={model?.bathrooms ?? ''} className={inputCls} />
        </Field>
        {!simple && (
          <div className="sm:col-span-2">
            <Field label={t.models.slug} optional={t.common.optional} hint={t.models.slugHint}>
              <input id="mo-slug" name="slug" maxLength={60} dir="ltr" defaultValue={model?.slug ?? ''} className={inputCls} />
            </Field>
          </div>
        )}
        {architects && (
          <div className="sm:col-span-2">
            <Field label={t.archi.author}>
              <select id="mo-architect" name="architect_id" defaultValue={model?.architect_id ?? ''} className={inputCls}>
                <option value="">{t.archi.authorNone}</option>
                {architects.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.company_name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        <div className="sm:col-span-2">
          <Field label={t.offers.summaryAr} optional={t.common.optional}>
            <textarea id="mo-summary-ar" name="summary_ar" rows={3} maxLength={1000} dir="rtl" defaultValue={model?.summary_ar ?? ''} className={inputCls} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label={t.offers.summaryFr} optional={t.common.optional}>
            <textarea id="mo-summary-fr" name="summary_fr" rows={3} maxLength={1000} dir="ltr" defaultValue={model?.summary_fr ?? ''} className={inputCls} />
          </Field>
        </div>
        {!disabled && (
          <div className="sm:col-span-2 lg:col-span-4">
            <button type="submit" className={btnPrimary}>
              {model ? t.common.save : t.common.add}
            </button>
          </div>
        )}
      </fieldset>
    </form>
  )
}
