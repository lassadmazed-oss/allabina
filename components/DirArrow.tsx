import Icon from '@/components/Icon'

/**
 * سهم «رجوع» (لبداية السطر) ولّا «قدّام» (لآخرو) وسط النصّ — في بلاصة الحروف «→» و«←» (السرعة 14، 05/12/2026).
 *
 * الحرف «→» ولّا «←» ما هوش في ملفّ الخطّ العربي ولا اللاتيني: المتصفّح يجيب ملفّ خطّ آخر برّاسو (Noto «math» 23 كيلو،
 * وأحياناً «symbols» 14 كيلو) — في كلّ صفحة قطعة (157 صفحة)، شركة، وطريقة بناء، عشان سهم واحد فوق.
 * توّا السهم مرسوم (Icon «back») ويتقلب في العربية: «رجوع» يشير لليمين، «قدّام» لليسار — كيف الحروف بالضبط.
 */
export default function DirArrow({ to = 'back', className = 'size-[1.1em]' }: { to?: 'back' | 'next'; className?: string }) {
  const flip = to === 'back' ? 'rtl:-scale-x-100' : '-scale-x-100 rtl:scale-x-100'
  return <Icon name="back" className={`inline-block align-[-0.2em] ${flip} ${className}`} />
}
