import { amountWords } from '@/lib/amount-words'
import { PX_PHOTOS } from '@/lib/ds/prix-design'
import { richRuns, type MxPhoto } from '@/lib/ds/methods-design'
import type { Locale } from '@/lib/i18n'

/** قطع صفحات «طرق البناء» (methodes.html، methode-*.html): نفس الوسوم اللي في التصميم */

/** الخطّ الذهبي تحت الكلمة في العنوان */
export function Swoosh() {
  return (
    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
    </svg>
  )
}

/** تصويرة من صور التصميم المحلّية بنسخها وبالـalt متاعها */
export function MxImg({ ph, locale, sizes, eager = false, decorative = false }: { ph: MxPhoto; locale: Locale; sizes: string; eager?: boolean; decorative?: boolean }) {
  const p = PX_PHOTOS[ph.photo]
  return (
    // eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي
    <img
      src={p.src}
      srcSet={p.srcSet}
      sizes={sizes}
      alt={decorative ? '' : locale === 'fr' ? ph.alt[1] : ph.alt[0]}
      width={p.w}
      height={p.h}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : undefined}
      style={ph.pos ? { objectPosition: ph.pos } : undefined}
    />
  )
}

/** نصّ التصميم بمقاطعو اللاتينية والأرقام معزولة ({{…}} ← bdi) */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {richRuns(text).map((r, i) =>
        r.bdi ? (
          <bdi key={i} dir="ltr">
            {r.text}
          </bdi>
        ) : (
          r.text
        )
      )}
    </>
  )
}

/** المبلغ بالحروف تحت رقمو (قاعدة الموقع: كلّ مبلغ ظاهر وتحتو حروفو) */
export function Words({ n, locale, dark = false }: { n: number; locale: Locale; dark?: boolean }) {
  if (!n) return null
  return (
    <span className={dark ? 'ds-words ds-words--dark' : 'ds-words'} data-words>
      {amountWords(n, locale)}
    </span>
  )
}
