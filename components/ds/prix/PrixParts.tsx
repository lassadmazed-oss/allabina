import type { CSSProperties } from 'react'
import { v } from '@/components/ds/parts'
import { rangeWords } from '@/lib/ds/copy'
import { latinRuns, numberRuns, parseNote, rangeStart, type PxPrice } from '@/lib/ds/prix'
import { PX_PHOTOS, type PxPhotoKey } from '@/lib/ds/prix-design'
import type { Locale } from '@/lib/i18n'

/**
 * قطع «مرصد الأسوام» (prix.html): البطاقة، التصويرة، والكلام اللاتيني المعزول — نفس الوسوم ونفس الكلاسات اللي في التصميم.
 */

/** الكلام اللاتيني والأرقام وسط العربي في <bdi dir="ltr"> (التصميم). في الفرنسي الصفحة كلّها من اليسار: بلا عزل */
export function Latin({ text, fr }: { text: string; fr: boolean }) {
  if (fr) return <>{text}</>
  return (
    <>
      {latinRuns(text).map((r, i) =>
        r.on ? (
          <bdi key={i} dir="ltr">
            {r.text}
          </bdi>
        ) : (
          r.text
        ),
      )}
    </>
  )
}

/** تصويرة من تصاور التصميم المحلّية، بنسخها */
export function PxImg({
  photo,
  sizes,
  className,
  pos,
  eager = false,
}: {
  photo: PxPhotoKey
  sizes: string
  className?: string
  pos?: string
  eager?: boolean
}) {
  const p = PX_PHOTOS[photo]
  const style: CSSProperties | undefined = pos ? { objectPosition: pos } : undefined
  return (
    // eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي
    <img
      className={className}
      src={p.src}
      srcSet={p.srcSet}
      sizes={sizes}
      alt=""
      width={p.w}
      height={p.h}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : undefined}
      style={style}
    />
  )
}

const CARD_SIZES = '(max-width: 640px) 46vw, (max-width: 1100px) 31vw, 290px'

export type PxCardData = {
  n: number
  k: number
  group: string
  photo: PxPhotoKey
  pos?: string
  name: string
  spec: string | null
  unit: string | null
  price: PxPrice
  note: string | null
}

/** بطاقة مادّة (px-card): التصويرة بوحدتها، الاسم، الشرح، السوم بخيطو وحروفو، والملاحظة */
export function PrixCard({ c, locale }: { c: PxCardData; locale: Locale }) {
  const fr = locale === 'fr'
  const { price } = c
  const note = c.note ? parseNote(c.note) : null
  return (
    <article className="px-card" id={`px-${c.n}`} data-up style={v({ '--d': `${(Math.min(c.k, 5) * 0.05).toFixed(2)}s` })} data-k={c.group}>
      <figure className="px-ph">
        <PxImg photo={c.photo} sizes={CARD_SIZES} pos={c.pos} />
        {c.unit && (
          <span className="px-unit">
            <Latin text={c.unit} fr={fr} />
          </span>
        )}
      </figure>
      <div className="px-body">
        <h3>
          <Latin text={c.name} fr={fr} />
        </h3>
        {c.spec && (
          <p className="px-det">
            <Latin text={c.spec} fr={fr} />
          </p>
        )}
        <div className="px-price">
          {price.label && (
            <span className="px-pl">
              <Latin text={price.label} fr={fr} />
            </span>
          )}
          <p className="px-amt">
            {price.amount && <b dir="ltr">{price.amount}</b>}
            <span>{price.suffix}</span>
          </p>
          {price.lo !== null && price.hi !== null && price.hi !== price.lo && (
            <span className="px-range" aria-hidden="true" title={fr ? 'Du prix le plus bas au plus haut' : 'من أرخص سوم لأغلى سوم'}>
              <i style={v({ '--lo': rangeStart(price.lo, price.hi) })} />
            </span>
          )}
          {/* المبلغ بالحروف تحت السوم («أيّ رقم، تحت منه») */}
          {price.lo !== null && price.hi !== null && (
            <span className="ds-words" data-words>
              {rangeWords(price.lo, price.hi, locale)}
            </span>
          )}
        </div>
        {note?.kind === 'txt' && (
          <p className="px-alt px-alt--txt">
            <Latin text={note.text} fr={fr} />
          </p>
        )}
        {note?.kind === 'price' && (
          <p className="px-alt">
            {note.label && (
              <span className="px-alt-l">
                <Latin text={note.label} fr={fr} />
              </span>
            )}
            <span>
              {numberRuns(note.value).map((r, i) =>
                r.on ? (
                  <b key={i} dir="ltr">
                    {r.text}
                  </b>
                ) : (
                  r.text
                ),
              )}
            </span>
          </p>
        )}
      </div>
    </article>
  )
}

/** السوم في سطر الشريط اللي يدور (px-tk): التصويرة، الاسم القصير، والمدى */
export function PrixTick({ n, photo, short, amount, dt }: { n: number; photo: PxPhotoKey; short: string; amount: string; dt: string }) {
  return (
    <a className="px-tk" href={`#px-${n}`}>
      <span className="px-tk-ph">
        <PxImg photo={photo} sizes="40px" />
      </span>
      <span className="px-tk-n">{short}</span>
      <b>
        <bdi>{amount}</bdi> <small>{dt}</small>
      </b>
    </a>
  )
}
