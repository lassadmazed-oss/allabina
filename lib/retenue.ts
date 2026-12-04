/**
 * الخصم من المورد على فاتورة الباك (04/12/2026، سيف: «فما حاجة احنا عندنا 1% نتاع التاج … زيدها»).
 *
 * الحريف يقتطعه من الخلاص ويسلّم شهادته من منصّة «تاج». النسبة والسقف من إعدادات الباكات
 * (pack_settings.withholding_rate · withholding_threshold): كي يوصل المجموع بالأداء السقف ولّا أكثر.
 * بالمليم، ونصف المليم يطلع، كيما الأداء. نسبة صفر، فاتورة تحت السقف، ولّا مبلغ فارغ = بلا خصم.
 */
export type Withholding = { rate: number; amount: number; net: number }

export function withholdingOf(ttc: number, rate: number, threshold: number): Withholding | null {
  if (!Number.isFinite(ttc) || !Number.isFinite(rate) || !(rate > 0) || !(ttc > 0) || ttc < threshold) return null
  const ttcMillimes = Math.round(ttc * 1000)
  const amountMillimes = Math.round((ttcMillimes * rate) / 100)
  return { rate, amount: amountMillimes / 1000, net: (ttcMillimes - amountMillimes) / 1000 }
}
