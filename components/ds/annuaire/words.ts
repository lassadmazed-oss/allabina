/**
 * «دليل الشركات»: كلمات تتحسب في الخادم وفي المتصفّح بنفس الطريقة (annuaire.js متاع التصميم).
 */

/** «<b>33</b> شركة» — بالعربي: وحدة، زوز، 3–10 جمع، 11 وأكثر مفرد */
export const howManyHtml = (n: number, fr: boolean): string =>
  fr
    ? n === 0
      ? 'Aucune entreprise'
      : `<b>${n}</b> ${n === 1 ? 'entreprise' : 'entreprises'}`
    : n === 0
      ? 'حتّى شركة'
      : n === 1
        ? '<b>شركة وحدة</b>'
        : n === 2
          ? '<b>شركتين</b>'
          : n <= 10
            ? `<b>${n}</b> شركات`
            : `<b>${n}</b> شركة`

/** كلمات قدّام الاسم ما تتحسبش في الحروف (Ets JMAL ← J…) */
const SKIP = new Set(['ets', 'ste', 'sté', 'société', 'societe', 'stte'])
/** كلمة ملصوقة بكلمة معروفة في آخرها (PANO·BOIS ← PB، كيما annuaire.html): أوّل حرف من كلّ جزء */
const TAILS = ['BOIS']
/** «EL FOULADH» ← EF: أداة التعريف تتحسب حرف برك */
const ARTICLES = new Set(['el', 'al', 'le', 'la', 'les'])

/** الحروف الممكنة لشركة، بالترتيب: الأولى هي اللي تتحطّ كي ما تكونش مستعملة */
function candidates(name: string): string[] {
  const outside = name.replace(/\([^)]*\)/g, ' ')
  const inside = name.match(/\(([^)]*)\)/)?.[1] ?? ''
  const latin = (/[A-Za-z]/.test(outside) ? outside : /[A-Za-z]/.test(inside) ? inside : '').replace(/[^A-Za-zÀ-ÿ&\s-]/g, ' ')
  const words = latin.split(/[\s&-]+/).filter((x) => /[A-Za-zÀ-ÿ]/.test(x))
  let skipped = false
  while (words.length > 1 && SKIP.has(words[0].toLowerCase())) {
    words.shift()
    skipped = true
  }
  const first = words[0] ?? ''
  if (!first) return [name.trim().charAt(0)]
  const up = (x: string) => x.toUpperCase()
  // «Ets JMAL» ← JM
  const list: string[] = skipped ? [up(first.slice(0, 2))] : []
  // كلمة بالحروف الكبار (2–4) ما هيش أداة تعريف: تتكتب كيما هي (CEC، CSVM، SIKA، TPR)
  if (/^[A-Z]{2,4}$/.test(first) && !ARTICLES.has(first.toLowerCase())) list.push(first)
  // GeoXpert ← GX
  const camel = first.match(/^[A-Za-zÀ-ÿ][a-zà-ÿ]+([A-Z])/)
  if (camel) list.push(up(first.charAt(0) + camel[1]))
  if (words.length > 1) list.push(up(first.charAt(0) + words[1].charAt(0)))
  const tail = TAILS.find((x) => up(first).endsWith(x) && first.length > x.length + 1)
  if (tail) list.push(up(first.charAt(0) + tail.charAt(0)))
  list.push(up(first.slice(0, 2)))
  if (first.length > 2) list.push(up(first.charAt(0) + first.charAt(2)))
  return list
}

/**
 * حروف كلّ شركة في المربّع (AA، CEC، SIKA، GX…)، كيما annuaire.html: كلمة بالحروف الكبار تتكتب كيما هي، كلمتين ←
 * أوّل حرف من كلّ وحدة، كلمة وحدة ← أوّل حرفين؛ وكي الحروف مستعملة لشركة قبلها (SB: SIREP، Sud، SYPHAX…) تاخو
 * اللي بعدها (SU، SY، SO، SG). بلا حروف لاتينية: أوّل حرف من الاسم.
 */
export function monograms(names: readonly string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    const list = candidates(name)
    const pick = list.find((x) => !used.has(x)) ?? list[0]
    used.add(pick)
    return pick
  })
}
