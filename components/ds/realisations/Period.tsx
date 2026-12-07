import { fullDate, type StoryDay } from '@/components/ds/realisations/days'

/**
 * «25/11 → 01/12/2026» كيما التصميم، أمّا السهم مرسوم: الحرف «→» موش في ملفّات الخطّ، والمتصفّح كان يجيب ملفّ Noto
 * آخر عشانو (السرعة 14، 05/12/2026). `full`: العام في الآخر (المرحلة)، وإلّا نهار/شهر برك (الأرقام فوق).
 */
export default function Period({ days, full = true }: { days: readonly StoryDay[]; full?: boolean }) {
  if (!days.length) return null
  const last = days[days.length - 1]
  return (
    <bdi dir="ltr">
      {days[0].dm}{' '}
      <svg className="ds-to" viewBox="0 0 16 10" aria-hidden="true">
        <path d="M1 5h13M10 1.5 13.8 5 10 8.5" />
      </svg>{' '}
      {full ? fullDate(last.iso) : last.dm}
    </bdi>
  )
}
