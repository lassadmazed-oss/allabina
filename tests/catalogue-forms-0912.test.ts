import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { withFlash, withOpen } from '@/lib/form'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * The catalogue forms after the action sweep (manager 09/12): 2. the server's rules are checked on the page, so a common
 * refusal never leaves it and nothing typed is lost; 3. the sheets that did not reopen on a refusal do; 4. deleting a lot
 * asks first, in a sheet; 5. four messages say what really happened.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const page = (p: string) => read(`app/[locale]/admin/${p}/page.tsx`)
const action = (file: string, name: string) => {
  const src = read(`lib/actions/${file}.ts`)
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function ', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

describe('2. the server rules on the inputs, the message under the box', () => {
  it('categories: names of 2 letters, the code pattern', () => {
    const src = page('categories')
    expect(src).toMatch(/id="cat-name-ar"\s+name="name_ar"\s+dir="rtl"\s+required\s+minLength=\{2\}/)
    expect(src).toMatch(/id="cat-name-fr"\s+name="name_fr"\s+dir="ltr"\s+required\s+minLength=\{2\}/)
    expect(src).toMatch(/id="cat-code"\s+name="code"\s+dir="ltr"\s+pattern=\{CODE_RULE\}/)
    expect(src).toMatch(
      /<FieldMessages\s+messages=\{\{ name_ar: t\.err\.name_required, name_fr: t\.err\.name_required, code: t\.err\.code_invalid \}\}/,
    )
  })

  it('lots, materials: names of 2 letters', () => {
    expect(page('lots')).toMatch(/id="lot-name-ar"\s+name="name_ar"\s+dir="rtl"\s+required\s+minLength=\{2\}/)
    expect(page('lots')).toMatch(/id="lot-name-fr"\s+name="name_fr"\s+dir="ltr"\s+required\s+minLength=\{2\}/)
    const material = read('components/MaterialForm.tsx')
    expect(material).toContain('id="mat-name-ar" name="name_ar" dir="rtl" required minLength={2}')
    expect(material).toContain('category_id: t.err.category_required, unit_code: t.err.unit_required')
  })

  it('units and conversions: names of 2 letters, a factor above zero', () => {
    const src = page('unites')
    expect(src).toContain('id="unit-name-ar" name="name_ar" dir="rtl" required minLength={2}')
    expect(src).toContain('id="gconv-factor" name="factor" inputMode="decimal" dir="ltr" required pattern={POSITIVE_RULE}')
    expect(src).toContain('messages={{ factor: t.err.factor_invalid, pair: t.err.conversion_same }}')
    const sections = read('components/MaterialSections.tsx')
    expect(sections.match(/pattern=\{POSITIVE_RULE\}/g)).toHaveLength(2)
  })

  it('market prices: a name of 2 letters, with the words that say so', () => {
    const form = read('components/PriceWatchForm.tsx')
    expect(form).toContain("minLength={key === 'name_ar' ? 2 : undefined}")
    expect(form).toContain('messages={{ name_ar: t.err.price_watch_invalid, price_ar: t.err.price_watch_invalid }}')
    expect(ar.err.price_watch_invalid).toContain('حرفان على الأقلّ')
    expect(fr.err.price_watch_invalid).toContain('2 caractères au minimum')
  })

  it('work items: the number, amounts of zero or more, low ≤ high on the new item and on every row', () => {
    const src = page('postes')
    expect(src).toMatch(/id="wi-code"\s+name="code"\s+dir="ltr"\s+required\s+maxLength=\{20\}\s+pattern=\{WORK_ITEM_CODE_RULE\}/)
    for (const id of ['wi-rate', 'wi-min', 'wi-max']) expect(src, id).toMatch(new RegExp(`id="${id}"[^>]*pattern=\\{AMOUNT_RULE\\}`))
    expect(src).toContain("<RangeCheck pairs={[['labor_min', 'labor_max']]} message={t.err.range_invalid} />")
    expect(src).toMatch(/<RangeCheck\s+pairs=\{\[\s*\['min_', 'max_'\],\s*\['smin_', 'smax_'\],\s*\]\}\s+message=\{t\.err\.range_invalid\}/)
    // the six price boxes of each row
    expect(src.match(/inputMode="decimal"\s+pattern=\{AMOUNT_RULE\}/g)).toHaveLength(6)
  })

  it('ratios: the shape parseRatio reads, on both boxes of each row', () => {
    const src = page('postes/nisab')
    expect(src.match(/inputMode="decimal"\s+pattern=\{RATIO_RULE\}/g)).toHaveLength(2)
    expect(src).toContain('<FieldMessages messages={{}} fallback={t.err.ratio_invalid} />')
  })

  it('rates: names of 2 letters, rates above zero (new equipment, a row, a specialty)', () => {
    const src = page('tarifs')
    for (const id of ['eq-name-ar', 'eq-name-fr', 'lc-name-ar', 'lc-name-fr'])
      expect(src, id).toMatch(new RegExp(`id="${id}"[^>]*required minLength=\\{2\\}`))
    for (const id of ['eq-amount', 'lr-amount']) expect(src, id).toMatch(new RegExp(`id="${id}"[^>]*pattern=\\{POSITIVE_RULE\\}`))
    expect(src).toMatch(/id=\{`eq-\$\{e\.id\}-amount`\}[\s\S]{0,200}pattern=\{POSITIVE_RULE\}/)
    expect(src).toContain('labor_category_id: t.err.specialty_required')
  })

  it('FieldMessages says a page check in its own words; RangeCheck marks the high box', () => {
    expect(read('components/admin/kit/FieldMessages.tsx')).toContain(
      'note.textContent = field.validity.customError ? field.validationMessage : (messages[field.name] ?? fallback)',
    )
    const range = read('components/admin/kit/RangeCheck.tsx')
    expect(range).toContain("high.setCustomValidity(wrong ? message : '')")
    expect(range).toContain('const wrong = a !== null && b !== null && b < a')
  })
})

describe('2b. a French name that makes no code (Arabic letters) is caught, in words that say why', () => {
  it('the boxes whose code comes from the name; not where a code is typed or kept', () => {
    const rates = page('tarifs')
    for (const id of ['eq-name-fr', 'lc-name-fr']) expect(rates, id).toMatch(new RegExp(`id="${id}"[^>]*pattern=\{NAME_FR_RULE\}`))
    expect(page('lots')).toMatch(/id="lot-name-fr"[^>]*pattern=\{editing \? undefined : NAME_FR_RULE\}/)
    expect(page('categories')).not.toContain('NAME_FR_RULE')
  })

  it('the server says the same when the code came from the name', () => {
    for (const [file, name] of [
      ['catalog', 'saveCategoryAction'],
      ['projects', 'saveLotAction'],
      ['rates', 'setEquipmentRateAction'],
    ])
      expect(action(file, name), name).toContain("str(form, 'code') ? 'code_invalid' : 'name_fr_latin'")
    expect(action('rates', 'saveLaborCategoryAction')).toContain("redirect(withFlash(again, 'err', 'name_fr_latin'))")
    expect(ar.err.name_fr_latin).toContain('بحروف لاتينية')
    expect(fr.err.name_fr_latin).toContain('lettres latines')
  })
})

describe('3. a sheet opens again on its own refusal', () => {
  it('withOpen names the sheet, then withFlash adds the refusal; the hash stays last', () => {
    expect(withFlash(withOpen('/ar/admin/unites', 'unit'), 'err', 'code_taken')).toBe('/ar/admin/unites?open=unit&err=code_taken')
    expect(withFlash(withOpen('/ar/admin/unites#general', 'conversion'), 'err', 'factor_invalid')).toBe(
      '/ar/admin/unites?open=conversion&err=factor_invalid#general',
    )
  })

  it('the actions send their refusals to their sheet; a row or a material keeps the page', () => {
    expect(action('units', 'saveUnitAction')).toContain("const again = withOpen(page, 'unit')")
    expect(action('units', 'saveUnitAction')).not.toMatch(/withFlash\(page, 'err'/)
    expect(action('units', 'saveConversionAction')).toContain(
      "const fail = Number.isFinite(id) || str(form, 'material_id') ? page : withOpen(page, 'conversion')",
    )
    expect(action('work-items', 'saveWorkItemAction')).toContain("const again = withOpen(page, 'new')")
    // a new item's refusals, «code taken» included; a bad id or the update of an item keep the page
    expect(action('work-items', 'saveWorkItemAction').match(/withFlash\(page, 'err'/g)).toHaveLength(2)
    expect(action('work-items', 'saveWorkItemAction')).toContain(
      "redirect(withFlash(again, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))",
    )
    expect(action('rates', 'setLaborRateAction')).toContain("const again = withOpen(page, 'rate')")
    expect(action('rates', 'saveLaborCategoryAction')).toContain("const again = withOpen(page, 'specialty')")
    expect(action('rates', 'setEquipmentRateAction')).toContain("const again = str(form, 'code') ? page : withOpen(page, 'equipment')")
  })

  it('the pages open that sheet, the message in it', () => {
    const units = page('unites')
    for (const sheet of ['unit', 'conversion']) {
      expect(units).toContain(`defaultOpen={sp.open === '${sheet}' && !!sp.err}`)
      expect(units).toContain(`notice={sp.open === '${sheet}' ? <Notice err={sp.err} t={t} /> : null}`)
    }
    expect(page('postes')).toMatch(
      /moreOpen=\{\s*sp\.open === 'new' && sp\.err \? \{ closeHref: `\/\$\{locale\}\/admin\/postes`, notice: <Notice err=\{sp\.err\} t=\{t\} \/> \}/,
    )
    const rates = page('tarifs')
    expect(rates).toContain("const rateRefused = !!sp.err && (sp.open === 'rate' || sp.open === 'specialty')")
    expect(rates).toMatch(/defaultOpen=\{rateRefused\}/)
    expect(rates).toContain('<details className="ak-fold mt-4" open={sp.open === \'specialty\' && !!sp.err}>')
    expect(rates).toMatch(/moreOpen=\{\s*sp\.open === 'equipment' && sp\.err/)
  })

  it('PageHead reopens its «more» sheet on request; by default it does not', () => {
    const head = read('components/admin/kit/PageHead.tsx')
    expect(head).toContain('moreOpen?: { closeHref: string; notice?: React.ReactNode }')
    expect(head).toMatch(/defaultOpen=\{!!moreOpen\}\s+closeHref=\{moreOpen\?\.closeHref\}\s+notice=\{moreOpen\?\.notice\}/)
  })
})

describe('4. deleting a lot asks first, in a sheet', () => {
  const src = page('lots')
  it('the row links to `?remove=`; the form that deletes is in the sheet only', () => {
    expect(src).toContain('<Link href={`${base}?remove=${l.id}`} scroll={false} className={`${btnDanger} ${btnSmall}`}>')
    expect(src.match(/<form action=\{deleteLotAction\}/g)).toHaveLength(1)
    expect(src).toMatch(
      /<Sheet\s+id=\{REMOVE_SHEET\}[\s\S]*?defaultOpen\s+closeHref=\{base\}[\s\S]*?\{t\.lots\.removeLede\}[\s\S]*?<form action=\{deleteLotAction\}/,
    )
    expect(src).not.toMatch(/confirm\(/)
  })
  it('only a lot that no quote uses can be asked about', () => {
    expect(src).toContain('lots.find((l) => l.id === sp.remove && !counts.get(l.id))')
    expect(ar.lots.removeTitle).toBe('حذف هذا اللوط؟')
    expect(fr.lots.removeLede).toContain('définitivement')
  })
})

describe('5. the messages say what happened', () => {
  it('hiding a price line says hidden, showing it says shown', () => {
    expect(action('hasiba', 'togglePriceWatchAction')).toContain("active ? 'price_watch_shown' : 'price_watch_hidden'")
    expect(ar.msg.price_watch_hidden).toBe('أُخفي السطر.')
    expect(fr.msg.price_watch_hidden).toBe('Ligne masquée.')
  })

  it('a first rate does not speak of history', () => {
    for (const name of ['setLaborRateAction', 'setEquipmentRateAction'])
      expect(action('rates', name), name).toContain("redirect(withFlash(page, 'ok', before?.length ? 'rate_set' : 'rate_first'))")
    expect(ar.msg.rate_first).toBe('سُجّلت التعريفة.')
    expect(ar.msg.rate_first).not.toContain('التاريخ')
  })

  it('a refused ratio is a ratio, and names its row', () => {
    const save = action('work-items', 'saveEstimateRatiosAction')
    expect(save).toContain("'err', 'ratio_invalid'")
    expect(save).toContain('`${page}?row=${encodeURIComponent(code)}#ratio-${code}`')
    expect(ar.err.ratio_invalid_row).toContain('النسبة غير صالحة في البند {row}')
    expect(ar.err.ratio_invalid).not.toContain('السعر')
    expect(fr.err.ratio_invalid_row).toContain('{row}')
    const src = page('postes/nisab')
    expect(src).toContain("const rowText = t.err.ratio_invalid_row.split('{row}')")
    expect(src).toMatch(/\{rowText\[0\]\}\s*\{ltr\(row\)\}\s*\{rowText\[1\]\}/)
  })
})
