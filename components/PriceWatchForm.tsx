import { Card, Field, btnPrimary } from '@/components/ui'
import { savePriceWatchAction } from '@/lib/actions/hasiba'
import { PRICE_WATCH_CATS, type PriceWatchRow, type ReferentialRow } from '@/lib/hasiba-data'
import type { Dict, Locale } from '@/lib/i18n'

const area = 'w-full min-h-16 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-6 text-ink focus:border-brand focus:outline-none'

/** سطر «مرصد الأسوام»: جديد ولّا تبديل — السوم يتكتب كيما يتقرا («195 – 235 د.ت/م³») */
export default function PriceWatchForm({ locale, t, row, materials }: { locale: Locale; t: Dict; row: PriceWatchRow | null; materials: ReferentialRow[] }) {
  const w = t.priceWatch
  const text = (key: keyof Dict['priceWatch']['fields'], long = false) => {
    const fr = key.endsWith('_fr')
    const value = row ? ((row[key as keyof PriceWatchRow] as string | null) ?? '') : ''
    return (
      <Field key={key} label={w.fields[key]}>
        {long ? (
          <textarea name={key} defaultValue={value} dir={fr ? 'ltr' : undefined} className={area} />
        ) : (
          <input name={key} defaultValue={value} dir={fr ? 'ltr' : undefined} className="ui-input" required={key === 'name_ar' || key === 'price_ar'} />
        )}
      </Field>
    )
  }
  return (
    <form id="price-watch-form" action={savePriceWatchAction}>
      <input type="hidden" name="locale" value={locale} />
      {row && <input type="hidden" name="id" value={row.id} />}
      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={w.cat}>
            <select name="cat" defaultValue={row?.cat ?? 'gros'} className="ui-input">
              {PRICE_WATCH_CATS.map((c) => (
                <option key={c} value={c}>
                  {t.prix.cats[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={w.sort}>
            <input name="sort" inputMode="numeric" dir="ltr" defaultValue={String(row?.sort ?? 0)} className="ui-input num" />
          </Field>
          {text('name_ar')}
          {text('name_fr')}
          {text('spec_ar', true)}
          {text('spec_fr', true)}
          {text('unit_ar')}
          {text('unit_fr')}
          {text('price_ar')}
          {text('price_fr')}
          {text('note_ar')}
          {text('note_fr')}
          <Field label={w.material}>
            <select name="material_id" defaultValue={row?.material_id ?? ''} className="ui-input">
              <option value="">{w.noMaterial}</option>
              {materials.map((m) => (
                <option key={m.material_id} value={m.material_id}>
                  {m.n} · {locale === 'fr' ? m.name_fr : m.name_ar}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-4">
          <button type="submit" className={btnPrimary}>
            {t.hasibaAdmin.save}
          </button>
        </div>
      </Card>
    </form>
  )
}
