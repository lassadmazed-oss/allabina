import { Field, FormGrid, Input, Select, Textarea } from '@/components/admin/kit'
import { pick } from '@/components/ds/parts'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import type { ChoiceCategory } from '@/lib/choices'

/** خانات منتوج «اللَّبنة» في الإدارة: نفسها في «زيد منتوج» وفي صفحتو */
export default function ProductFields({
  locale,
  categories,
  value,
  photo = false,
}: {
  locale: Locale
  categories: readonly ChoiceCategory[]
  value?: { name: string; category_code: string; price: number; description: string | null }
  photo?: boolean
}) {
  const c = getDict(locale).choices
  const L = pick(locale)
  return (
    <FormGrid>
      <Field label={L('اسم المنتوج', 'Nom du produit')} htmlFor="p-name" wide>
        <Input id="p-name" name="name" required minLength={2} maxLength={120} defaultValue={value?.name} autoComplete="off" />
      </Field>
      <Field label={L('الصنف', 'Type')} htmlFor="p-category">
        <Select id="p-category" name="category_code" required defaultValue={value?.category_code ?? ''}>
          <option value="" disabled>
            —
          </option>
          {categories.map((x) => (
            <option key={x.code} value={x.code}>
              {`${nameOf(locale, x)} · ${c.unit[x.quantity_mode]}`}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={c.price} hint={c.priceHint} htmlFor="p-price">
        <Input id="p-price" name="price" required inputMode="decimal" dir="ltr" defaultValue={value ? String(value.price).replace('.', ',') : undefined} autoComplete="off" />
      </Field>
      {photo && (
        <Field label={L('تصويرة', 'Photo')} optional={L('اختياري', 'facultatif')} htmlFor="p-photo" wide>
          <Input id="p-photo" name="photo" type="file" accept="image/*" />
        </Field>
      )}
      <Field label={c.description} optional={L('اختياري', 'facultatif')} htmlFor="p-description" wide>
        <Textarea id="p-description" name="description" maxLength={1200} defaultValue={value?.description ?? ''} />
      </Field>
    </FormGrid>
  )
}
