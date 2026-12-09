import FieldMessages from '@/components/admin/kit/FieldMessages'
import { Card, Field, btnPrimary } from '@/components/ui'
import { savePriceWatchAction } from '@/lib/actions/hasiba'
import { PRICE_WATCH_CATS, type PriceWatchRow, type ReferentialRow } from '@/lib/hasiba-data'
import type { Dict, Locale } from '@/lib/i18n'

const area = 'w-full min-h-16 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-6 text-ink focus:border-brand focus:outline-none'

/** سطر «مرصد الأسوام»: جديد ولّا تبديل — السوم يتكتب كيما يتقرا («195 – 235 د.ت/م³») */
export default function PriceWatchForm({ locale, t, row, materials }: { locale: Locale; t: Dict; row: PriceWatchRow | null; materials: ReferentialRow[] }) {
  const w = t.priceWatch
  const filled = (['note_ar', 'note_fr', 'spec_ar', 'spec_fr'] as const).filter((k) => (row?.[k] ?? '').trim()).length
  const text = (key: keyof Dict['priceWatch']['fields'], long = false) => {
    const fr = key.endsWith('_fr')
    const value = row ? ((row[key as keyof PriceWatchRow] as string | null) ?? '') : ''
    const field = (
      <Field key={key} label={w.fields[key]}>
        {long ? (
          <textarea name={key} defaultValue={value} dir={fr ? 'ltr' : undefined} className={area} />
        ) : (
          <input name={key} defaultValue={value} dir={fr ? 'ltr' : undefined} className="ui-input"
            required={key === 'name_ar' || key === 'price_ar'}
            minLength={key === 'name_ar' ? 2 : undefined}
          />
        )}
      </Field>
    )
    // the long texts take two of the four columns on a wide screen
    return long ? (
      <div key={key} className="@4xl:col-span-2">
        {field}
      </div>
    ) : (
      field
    )
  }
  return (
    <form id="price-watch-form" action={savePriceWatchAction}>
      <input type="hidden" name="locale" value={locale} />
      {/* the server's rules checked on the page: a refusal never empties the form (manager 09/12, sweep finding 2) */}
      <FieldMessages messages={{ name_ar: t.err.price_watch_invalid, price_ar: t.err.price_watch_invalid }} fallback={t.err.generic} />
      {row && <input type="hidden" name="id" value={row.id} />}
      {/* compact (owner 08/12/2026, «admin compact»): each field beside its other language, two a row on a phone, four on a
          wide screen (section, order and the reference on the first row) */}
      <Card>
        <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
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
          <div className="col-span-2">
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
          {text('name_ar')}
          {text('name_fr')}
          {text('unit_ar')}
          {text('unit_fr')}
          {text('price_ar')}
          {text('price_fr')}
          {/* the notes and the long descriptions fold behind one line with how many are written (a phone: the form fits
              one screen); closed, they are still sent with the form */}
          <details id="pw-more" className="ak-fold col-span-2 mb-0 @4xl:col-span-4">
            <summary>
              {t.expenses.more}{' '}
              <span className="text-xs font-normal text-muted">
                ({t.common.optional} · <span className="num">{filled}/4</span>)
              </span>
            </summary>
            <div className="grid grid-cols-2 gap-3 pt-2 @4xl:grid-cols-4">
              {text('note_ar')}
              {text('note_fr')}
              {text('spec_ar', true)}
              {text('spec_fr', true)}
            </div>
          </details>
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
