import { Field, inputCls } from '@/components/ui'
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
}

/** معطيات الشركة — نفس الحقول في الإدارة وفي فضاء المزوّد */
export default function SupplierFields({
  locale,
  t,
  governorates,
  values = {},
  compact = false,
}: {
  locale: Locale
  t: Dict
  governorates: Governorate[]
  values?: SupplierValues
  /** النموذج المختصر لإضافة سريعة: الأساسيّات فقط */
  compact?: boolean
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t.suppliers.company}>
        <input id="sup-company" name="company_name" required defaultValue={values.company_name ?? ''} className={inputCls} />
      </Field>
      <Field label={t.suppliers.contact} optional={t.common.optional}>
        <input id="sup-contact" name="contact_name" defaultValue={values.contact_name ?? ''} className={inputCls} />
      </Field>
      <Field label={t.suppliers.phone} optional={t.common.optional}>
        <input id="sup-phone" name="phone" type="tel" dir="ltr" defaultValue={values.phone ?? ''} className={inputCls} />
      </Field>
      <Field label={t.suppliers.email} optional={t.common.optional}>
        <input id="sup-email" name="email" type="email" dir="ltr" defaultValue={values.email ?? ''} className={inputCls} />
      </Field>
      <Field label={t.suppliers.governorate} optional={t.common.optional}>
        <select id="sup-gov" name="governorate_code" defaultValue={values.governorate_code ?? ''} className={inputCls}>
          <option value="">—</option>
          {governorates.map((g) => (
            <option key={g.code} value={g.code}>
              {nameOf(locale, g)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.suppliers.taxId} optional={t.common.optional}>
        <input id="sup-tax" name="tax_id" dir="ltr" defaultValue={values.tax_id ?? ''} className={inputCls} />
      </Field>
      {!compact && (
        <>
          <div className="sm:col-span-2">
            <Field label={t.suppliers.address} optional={t.common.optional}>
              <input id="sup-address" name="address" defaultValue={values.address ?? ''} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={t.suppliers.paymentTerms} optional={t.common.optional}>
              <input id="sup-payment" name="payment_terms" defaultValue={values.payment_terms ?? ''} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={t.suppliers.presentation} optional={t.common.optional}>
              <textarea id="sup-presentation" name="presentation" rows={3} defaultValue={values.presentation ?? ''} className={inputCls} />
            </Field>
          </div>
        </>
      )}
    </div>
  )
}
