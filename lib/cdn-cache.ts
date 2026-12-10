/**
 * السرعة (25/11/2026، «البلاتفورم ثقيلة»): «public, max-age» وحدها يحفظها المتصفّح برك، وخادم Vercel يعاود
 * يقرا القاعدة والتخزين في كلّ زيارة — نصف ثانية للصورة، و48 صورة في الصفحة الأولى. الصورة العمومية تتحفظ
 * زادة في الـCDN بنفس المدّة (s-maxage)، وبعدها تتجدّد في الخلفية. الخاصّة ما تتبدّلش: تتحفظ كان عند صاحبها.
 */
export function cdnCache(cache: string): string {
  // مدّة الـCDN مكتوبة وحدها (صور القصص، السرعة S3، 10/12/2026: المتصفّح أسبوع، الـCDN نهار): تقعد كيما هي
  if (/\bs-maxage=/.test(cache)) return cache
  const match = /^public, max-age=(\d+)/.exec(cache)
  if (!match) return cache
  return `${cache}, s-maxage=${match[1]}, stale-while-revalidate=${match[1]}`
}

/**
 * صورة قصّة منشورة (السرعة S3، المدير 10/12/2026): ما تتبدّلش تحت نفس المعرّف (رفعة جديدة = معرّف جديد)، فالمتصفّح
 * يحفظها أسبوع بلا ما يعاود يسأل (immutable): الرجوع لـ«قصص النجاح» ما يعاودش يطلب الصور. الـCDN يقعد نهار:
 * قصّة تتسكّر تخرج من الـCDN في نهار كيما قبل.
 */
export const SITE_PUBLIC_CACHE = 'public, max-age=604800, immutable, s-maxage=86400, stale-while-revalidate=86400'
