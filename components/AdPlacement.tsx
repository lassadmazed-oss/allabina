import { BANNER_STRIP_VISIBLE, type AdSpaceCode } from '@/lib/ads'

/**
 * «أين يظهر إعلانك» — مصغَّر للصفحة الأولى (رأس، شريط، واجهة، بطاقات، أسفل) والمساحة المعنيّة
 * معلَّمة بالذهبي. «بريزونتاسيون مزيانة، مفهومة لينا وللشركاء» (صاحب المشروع، 21/11/2026): الشريك
 * يرى بعينه المكان الذي يشتريه، بلا شرح طويل.
 *
 * رسمٌ للزينة (`aria-hidden`): اسم المساحة ووصفها مكتوبان بجانبه في الصفحة.
 */
export default function AdPlacement({ code }: { code: AdSpaceCode | string }) {
  const on = 'bg-gold-light shadow-[0_0_0_3px_rgb(201_162_75/0.22)]'
  const off = 'bg-line'
  const strip = code === 'bandeau'
  const showcase = code === 'vitrine'
  return (
    <div aria-hidden="true" className="ad-placement mx-auto w-full max-w-52 overflow-hidden rounded-lg border border-line-strong bg-surface shadow-md">
      {/* شريط المتصفّح */}
      <div className="flex items-center gap-1 border-b border-line bg-canvas px-2 py-1.5">
        <span className="size-1.5 rounded-full bg-line-strong" />
        <span className="size-1.5 rounded-full bg-line-strong" />
        <span className="size-1.5 rounded-full bg-line-strong" />
      </div>
      <div className="grid gap-1.5 p-2">
        {/* الرأس */}
        <div className="flex items-center justify-between">
          <span className="h-1.5 w-7 rounded-full bg-brand" />
          <span className="flex gap-1">
            <span className="h-1 w-4 rounded-full bg-line-strong" />
            <span className="h-1 w-4 rounded-full bg-line-strong" />
            <span className="h-1 w-4 rounded-full bg-line-strong" />
          </span>
        </div>
        {/* الشريط الدوّار: تحت الرأس، في كلّ الصفحات — يُرسم ما دام ظاهراً في الموقع */}
        {BANNER_STRIP_VISIBLE && (
          <div className={`flex h-3 items-center gap-1 rounded-sm px-1 ${strip ? on : off}`}>
            {strip && [0, 1, 2, 3, 4].map((i) => <span key={i} className="h-1 flex-1 rounded-full bg-white/80" />)}
          </div>
        )}
        {/* الواجهة الأولى: عنوان وصورة */}
        <div className="grid grid-cols-2 gap-1.5 py-0.5">
          <div className="grid content-center gap-1">
            <span className="h-1.5 w-full rounded-full bg-ink/70" />
            <span className="h-1.5 w-2/3 rounded-full bg-ink/70" />
            <span className="mt-0.5 h-1 w-4/5 rounded-full bg-line-strong" />
          </div>
          <span className="h-10 rounded-sm bg-brand-soft" />
        </div>
        {/* الواجهة الكبيرة: بطاقات بصورها */}
        <div className={`grid grid-cols-4 gap-1 rounded-sm ${showcase ? `p-1 ${on}` : ''}`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-8 rounded-sm ${showcase ? 'bg-white/85' : off}`} />
          ))}
        </div>
        {/* باقي الصفحة */}
        <div className="grid grid-cols-3 gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`h-4 rounded-sm ${off}`} />
          ))}
        </div>
      </div>
      <div className="h-2.5 bg-brand-deep" />
    </div>
  )
}
