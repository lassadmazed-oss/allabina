import { getCatalogueByIds } from '@/lib/choice-queries'
import { formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { readBasket } from '@/lib/visitor-basket'
import { fileImage } from '@/lib/file-image'

const SHOWN = 4

/**
 * «اللي اخترتو» على باب الحريف — «الاختيار زادة يطلب الاسم والرقم قبل» (صاحب المشروع، 23/11/2026).
 *
 * الزائر ضغط «زيد لمشروعي»: القطعة محفوظة في متصفّحه (lib/visitor-basket.ts) وهو الآن أمام الباب.
 * نعرضها له فوق النموذج — يعرف علاش نطلبو اسمه ورقمه، وشنوّة يدخل مشروعه بعدها (adoptVisitorBasket).
 * القطع من الكاتالوج المنشور اليوم، بترتيب اختياره، بلا ثمن (الثمن في صفحتها وفي مشروعه). بلا قطع: لا شيء.
 */
export default async function PendingPicks({ locale, t }: { locale: Locale; t: Dict }) {
  const ids = await readBasket()
  if (ids.length === 0) return null
  const byId = new Map((await getCatalogueByIds(ids)).map((a) => [a.article_id, a]))
  const picked = ids.flatMap((id) => {
    const a = byId.get(id)
    return a ? [a] : []
  })
  if (picked.length === 0) return null
  // الأحدث أوّلاً: ما ضغط عليه توّا يبان في الأعلى
  const latest = picked.slice(-SHOWN).reverse()
  const extra = picked.length - latest.length
  const s = t.sms

  return (
    <section id="door-picks" lang={locale} className="mb-5 rounded-xl border border-gold bg-surface-2 p-3.5">
      <h2 className="text-sm font-bold text-ink">{s.picksTitle}</h2>
      <ul className="mt-2 grid gap-2">
        {latest.map((a) => (
          <li key={a.article_id} className="flex items-center gap-3">
            <span className="relative block size-12 shrink-0 overflow-hidden rounded-lg border border-line bg-surface">
              {a.cover && (
                // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                <img {...fileImage(`/api/files/partner/${a.cover}`, 'thumb')} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-sm leading-6 font-semibold break-words text-ink">{a.name}</span>
              <span className="block text-xs break-words text-muted">{a.company_name}</span>
            </span>
          </li>
        ))}
      </ul>
      {extra > 0 && (
        <p id="door-picks-more" className="mt-2 text-xs text-muted">
          <span className="num">+ {formatNumber(extra)}</span> {s.picksMore}
        </p>
      )}
      <p className="mt-2 text-xs leading-6 text-ink-soft">{s.picksBody}</p>
    </section>
  )
}
