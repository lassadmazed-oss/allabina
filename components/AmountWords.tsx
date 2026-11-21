import { WORDS_LABEL, amountWords } from '@/lib/amount-words'
import type { Locale } from '@/lib/i18n'

/**
 * المبلغ بالحروف تحت رقمه — صاحب المشروع (21/11/2026): «أيّ رقم، تحت منه … باش الناس ما تغلطش …
 * اكتب تحت منه بلسان القلم». سطر صغير تحت المبلغ؛ الرقم نفسه يبقى كما هو فوقه.
 *
 * `label`: في الوثائق (الديفي، العرض) يُكتب قبله «بلسان القلم:».
 * `whitespace-normal`: داخل خانة `.num` (لا تنكسر) الحروف ترجع للسطر.
 * `block` (الأصل): سطر وحده تحت الرقم. بلا `block`: في نفس السطر (داخل جملة).
 */
export default function AmountWords({
  amount,
  locale,
  label = false,
  block = true,
  className = '',
}: {
  /** بلا قيمة (null): لا شيء يُكتب — للخانات الفارغة في الجداول */
  amount: number | null | undefined
  locale: Locale
  label?: boolean
  block?: boolean
  className?: string
}) {
  const words = amount === null || amount === undefined ? '' : amountWords(Number(amount), locale)
  // الصفر لا يُخطأ في قراءته: «0,000 د.ت» بلا «صفر دينار» تحته (جداول الميزانية مليانة أصفار)
  if (!words || Number(amount) === 0) return null
  return (
    <span data-words className={`${block ? 'block' : ''} text-xs leading-5 font-normal whitespace-normal text-muted ${className}`}>
      {label && `${WORDS_LABEL[locale]}: `}
      {words}
    </span>
  )
}
