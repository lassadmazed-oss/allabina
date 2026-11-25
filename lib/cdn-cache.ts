/**
 * السرعة (25/11/2026، «البلاتفورم ثقيلة»): «public, max-age» وحدها يحفظها المتصفّح برك، وخادم Vercel يعاود
 * يقرا القاعدة والتخزين في كلّ زيارة — نصف ثانية للصورة، و48 صورة في الصفحة الأولى. الصورة العمومية تتحفظ
 * زادة في الـCDN بنفس المدّة (s-maxage)، وبعدها تتجدّد في الخلفية. الخاصّة ما تتبدّلش: تتحفظ كان عند صاحبها.
 */
export function cdnCache(cache: string): string {
  const match = /^public, max-age=(\d+)/.exec(cache)
  if (!match) return cache
  return `${cache}, s-maxage=${match[1]}, stale-while-revalidate=${match[1]}`
}
