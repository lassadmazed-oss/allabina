/**
 * «شنوّا عملت اليوم» بضغطة — صاحب المشروع، 25/11/2026: «باهي كمّل الاختيارات الجاهزة لخطوة شنوّا عملت اليوم»،
 * وقبلها (24/11/2026): «خلّي له تجربة سهلة، حاجة معمّرة … ما ياخذش برشا وقت».
 *
 * الخانة تبقى نصّاً حرّاً يكتب فيه بيده؛ كلّ اختيار جاهز سطرٌ فيها: ضغطة تزيده في آخرها، وضغطة ثانية
 * تنحّيه. لا شيء هنا يقرأ القاعدة: نفس الدوالّ في الصفحة وفي المتصفّح.
 */

/** أطول سطر يُقترح: ما هو أطول من هذا جملة كتبها بيده، لا اختيار يُعاد */
export const MAX_CHIP = 120

/** السطر كما يُقارن: فراغاته موحّدة، وبلا علامة تعداد في أوّله */
export const cleanLine = (line: string): string =>
  line
    .replace(/^[\s•\-–—*·]+/, '')
    .replace(/\s+/g, ' ')
    .trim()

/** سطور النصّ، منظّفة، بلا الفارغة */
export const linesOf = (body: string): string[] => body.split('\n').map(cleanLine).filter(Boolean)

export const hasLine = (body: string, line: string): boolean => {
  const wanted = cleanLine(line)
  return wanted !== '' && linesOf(body).includes(wanted)
}

/** ضغطة على اختيار: يُزاد سطراً في آخر النصّ إن لم يكن فيه، ويُنحّى إن كان — وما كتبه بيده يبقى كما هو */
export function toggleLine(body: string, line: string): string {
  const wanted = cleanLine(line)
  if (!wanted) return body
  const rows = body.split('\n')
  const at = rows.findIndex((row) => cleanLine(row) === wanted)
  if (at >= 0) {
    rows.splice(at, 1)
    return rows.join('\n').replace(/^\n+/, '').replace(/\n+$/, '')
  }
  const kept = body.replace(/\s+$/, '')
  return kept ? `${kept}\n${wanted}` : wanted
}

/** «كيما آخر مرّة»: سطور النصّ القديم التي ليست في الحالي تُزاد في آخره */
export function mergeLines(body: string, more: string): string {
  let out = body
  for (const line of linesOf(more)) if (!hasLine(out, line)) out = toggleLine(out, line)
  return out
}

/**
 * ما كتبه صاحب الحساب من قبل في هذه الحضيرة، سطراً سطراً: الأحدث أوّلاً، بلا تكرار، بلا ما يُقترح
 * في مجموعة أخرى (مهامّ الحضيرة، خدمة المرحلة)، وبلا الجمل الطويلة.
 */
export function pastLines(bodies: readonly string[], exclude: Iterable<string>, max = 8): string[] {
  const skip = new Set([...exclude].map(cleanLine))
  const out: string[] = []
  for (const body of bodies) {
    for (const line of linesOf(body)) {
      if (line.length < 2 || line.length > MAX_CHIP || skip.has(line) || out.includes(line)) continue
      out.push(line)
      if (out.length >= max) return out
    }
  }
  return out
}
