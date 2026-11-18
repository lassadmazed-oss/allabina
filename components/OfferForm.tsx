import { Field, btnPrimary, inputCls } from '@/components/ui'
import { saveOfferAction } from '@/lib/actions/offers'
import { HOUSING_TYPES } from '@/lib/citizens'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'

export type OfferValues = {
  id: string
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
  housing_type: string
  governorate_code: string
  locality: string | null
  area_m2: number | null
  rooms: number | null
  finishing_level_code: string | null
  price_from: number | null
}

const decimal = (n: number | null | undefined): string => (n === null || n === undefined ? '' : String(Number(n)).replace('.', ','))
const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

/** نموذج عرض سكني — نفسه للإضافة وللتعديل */
export default function OfferForm({
  locale,
  t,
  offer,
  governorates,
  levels,
}: {
  locale: Locale
  t: Dict
  offer?: OfferValues
  governorates: { code: string; name_ar: string; name_fr: string }[]
  levels: { code: string; name_ar: string; name_fr: string }[]
}) {
  return (
    <form action={saveOfferAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="locale" value={locale} />
      {offer && <input type="hidden" name="id" value={offer.id} />}
      <div className="sm:col-span-2">
        <Field label={t.offers.titleAr}>
          <input id="of-title-ar" name="title_ar" required minLength={2} maxLength={160} dir="rtl" defaultValue={offer?.title_ar ?? ''} className={inputCls} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={t.offers.titleFr}>
          <input id="of-title-fr" name="title_fr" required minLength={2} maxLength={160} dir="ltr" defaultValue={offer?.title_fr ?? ''} className={inputCls} />
        </Field>
      </div>
      <Field label={t.requests.housingType}>
        <select id="of-type" name="housing_type" required defaultValue={offer?.housing_type ?? 'maison'} className={inputCls}>
          {HOUSING_TYPES.map((x) => (
            <option key={x} value={x}>
              {t.requests.types[x]}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.citizens.governorate}>
        <select id="of-gov" name="governorate_code" required defaultValue={offer?.governorate_code ?? ''} className={inputCls}>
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
      <Field label={t.offers.locality} optional={t.common.optional}>
        <input id="of-locality" name="locality" maxLength={120} defaultValue={offer?.locality ?? ''} className={inputCls} />
      </Field>
      <Field label={t.requests.level} optional={t.common.optional}>
        <select id="of-level" name="finishing_level_code" defaultValue={offer?.finishing_level_code ?? ''} className={inputCls}>
          <option value="">—</option>
          {levels.map((l) => (
            <option key={l.code} value={l.code}>
              {nameOf(locale, l)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
        <input id="of-area" name="area_m2" inputMode="decimal" dir="ltr" defaultValue={decimal(offer?.area_m2)} className={inputCls} />
      </Field>
      <Field label={t.offers.rooms} optional={t.common.optional}>
        <input id="of-rooms" name="rooms" type="number" min={0} max={50} dir="ltr" defaultValue={offer?.rooms ?? ''} className={inputCls} />
      </Field>
      <Field label={t.offers.priceFrom} optional={t.common.optional} hint={t.offers.priceHint}>
        <input id="of-price" name="price_from" inputMode="decimal" dir="ltr" defaultValue={decimal(offer?.price_from)} className={inputCls} />
      </Field>
      <Field label={t.offers.photo} optional={t.common.optional} hint={t.offers.photoHint}>
        <input id="of-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className={fileCls} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t.offers.summaryAr} optional={t.common.optional}>
          <textarea id="of-summary-ar" name="summary_ar" rows={3} maxLength={1000} dir="rtl" defaultValue={offer?.summary_ar ?? ''} className={inputCls} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={t.offers.summaryFr} optional={t.common.optional}>
          <textarea id="of-summary-fr" name="summary_fr" rows={3} maxLength={1000} dir="ltr" defaultValue={offer?.summary_fr ?? ''} className={inputCls} />
        </Field>
      </div>
      <div className="sm:col-span-2 lg:col-span-4">
        <button type="submit" className={btnPrimary}>
          {offer ? t.common.save : t.common.add}
        </button>
      </div>
    </form>
  )
}
