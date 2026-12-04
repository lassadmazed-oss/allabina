import FrenchFields from '@/components/FrenchFields'
import { Field } from '@/components/ui'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Governorate } from '@/lib/queries'

export type SupplierValues = {
  company_name?: string
  tax_id?: string | null
  presentation?: string | null
  contact_name?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  governorate_code?: string | null
  payment_terms?: string | null
  company_name_fr?: string | null
  tagline_fr?: string | null
  presentation_fr?: string | null
}

/** معطيات الشركة — نفس الحقول في الإدارة وفي فضاء المزوّد */
export default function SupplierFields({
  locale,
  t,
  governorates,
  values = {},
  compact = false,
  french = false,
}: {
  locale: Locale
  t: Dict
  governorates: Governorate[]
  values?: SupplierValues
  /** النموذج المختصر لإضافة سريعة: الأساسيّات فقط */
  compact?: boolean
  /** النسخة الفرنسية (اسم الشركة، جملتها، تقديمها): في بطاقة المزوّد بالإدارة؛ الشريك يكتبها من «واجهتي» */
  french?: boolean
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t.suppliers.company}>
        <input id="sup-company" name="company_name" required defaultValue={values.company_name ?? ''} className="ui-input" />
      </Field>
      <Field label={t.suppliers.contact} optional={t.common.optional}>
        <input id="sup-contact" name="contact_name" defaultValue={values.contact_name ?? ''} className="ui-input" />
      </Field>
      <Field label={t.suppliers.phone} optional={t.common.optional}>
        <input id="sup-phone" name="phone" type="tel" dir="ltr" defaultValue={values.phone ?? ''} className="ui-input" />
      </Field>
      <Field label={t.suppliers.email} optional={t.common.optional}>
        <input id="sup-email" name="email" type="email" dir="ltr" defaultValue={values.email ?? ''} className="ui-input" />
      </Field>
      <Field label={t.suppliers.governorate} optional={t.common.optional}>
        <select id="sup-gov" name="governorate_code" defaultValue={values.governorate_code ?? ''} className="ui-input">
          <option value="">—</option>
          {governorates.map((g) => (
            <option key={g.code} value={g.code}>
              {nameOf(locale, g)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.suppliers.taxId} optional={t.common.optional}>
        <input id="sup-tax" name="tax_id" dir="ltr" defaultValue={values.tax_id ?? ''} className="ui-input" />
      </Field>
      {!compact && (
        <>
          <div className="sm:col-span-2">
            <Field label={t.suppliers.address} optional={t.common.optional}>
              <input id="sup-address" name="address" defaultValue={values.address ?? ''} className="ui-input" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={t.suppliers.paymentTerms} optional={t.common.optional}>
              <input id="sup-payment" name="payment_terms" defaultValue={values.payment_terms ?? ''} className="ui-input" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={t.suppliers.presentation} optional={t.common.optional}>
              <textarea id="sup-presentation" name="presentation" rows={3} defaultValue={values.presentation ?? ''} className="ui-input" />
            </Field>
          </div>
          {french && <PartnerFrenchInputs t={t} values={values} className="sm:col-span-2" />}
        </>
      )}
    </div>
  )
}

/** اسم الشركة وجملتها وتقديمها بالفرنسية — نفس الخانات في «واجهتي» وفي بطاقة المزوّد بالإدارة */
export function PartnerFrenchInputs({ t, values, className = '' }: { t: Dict; values: Pick<SupplierValues, 'company_name_fr' | 'tagline_fr' | 'presentation_fr'>; className?: string }) {
  const f = t.common.frenchVersion
  return (
    <FrenchFields t={t} filled={!!(values.company_name_fr || values.tagline_fr || values.presentation_fr)} className={className}>
      <Field label={f.company}>
        <input id="fr-company" name="company_name_fr" minLength={2} maxLength={160} dir="ltr" lang="fr" defaultValue={values.company_name_fr ?? ''} className="ui-input" />
      </Field>
      <Field label={f.tagline}>
        <input id="fr-tagline" name="tagline_fr" maxLength={160} dir="ltr" lang="fr" defaultValue={values.tagline_fr ?? ''} className="ui-input" />
      </Field>
      <Field label={f.presentation}>
        <textarea id="fr-presentation" name="presentation_fr" rows={5} maxLength={1500} dir="ltr" lang="fr" defaultValue={values.presentation_fr ?? ''} className="ui-input" />
      </Field>
    </FrenchFields>
  )
}
