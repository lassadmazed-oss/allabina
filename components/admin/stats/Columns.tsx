import Link from 'next/link'
import { formatNumber } from '@/lib/format'

export type Column = { key: string; n: number; label: string; tip: string; href?: string }

/**
 * أعمدة على خطّ واحد (الأيّام، السوايع). الرقم فوق الأعلى والأخير برك (الكلّ كي يكونو 10 ولّا أقلّ)، والباقي كي تحطّ عليه.
 * `every`: اسم كلّ كم عمود.
 */
export default function Columns({ cols, every = 1, label, tall = false }: { cols: readonly Column[]; every?: number; label: string; tall?: boolean }) {
  const peak = Math.max(1, ...cols.map((c) => c.n))
  const top = cols.findIndex((c) => c.n === peak)
  const said = (i: number) => cols[i].n > 0 && (cols.length <= 10 || i === top || i === cols.length - 1)
  return (
    <ol className={`st-cols${tall ? ' st-cols--tall' : ''}`} style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }} aria-label={label}>
      {cols.map((c, i) => {
        const body = (
          <>
            <span className="st-col-box" aria-hidden="true">
              {said(i) && <span className="st-col-n num">{formatNumber(c.n)}</span>}
              <span className={`st-col-fill${c.n === 0 ? ' is-zero' : ''}`} style={{ blockSize: `${(c.n / peak) * 100}%` }} />
            </span>
            <span className={`st-col-l num${cols.length > 10 && ((cols.length - 1 - i) / every) % 2 === 1 ? ' is-minor' : ''}`} aria-hidden="true">
              {(cols.length - 1 - i) % every === 0 ? c.label : ''}
            </span>
          </>
        )
        // الشرح يتحلّ لداخل في الطرفين باش ما يخرجش من البطاقة
        const side = i < cols.length / 3 ? 'start' : i > (cols.length * 2) / 3 ? 'end' : 'mid'
        return (
          <li key={c.key} data-tip={c.tip} data-side={side} data-edge={i === 0 ? 'start' : i === cols.length - 1 ? 'end' : undefined}>
            {c.href ? (
              <Link href={c.href} scroll={false} prefetch={false} aria-label={c.tip}>
                {body}
              </Link>
            ) : (
              <span role="img" aria-label={c.tip}>
                {body}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
