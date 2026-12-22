import { Ic3d, v } from '@/components/ds/parts'
import { BLOCK_LINE, VS_ROWS, type VsRow } from '@/lib/block-vs-brick'
import type { Locale } from '@/lib/i18n'
import { formatPercent } from '@/lib/format'
import '@/styles/ds/block-vs-brick.css'

/**
 * «بلوك ولّا ياجور؟»: جدول المقارنة (سيف 22/12/2026)، في /methodes وفي /methodes/bloc.
 * `rate`: قدّاش البلوك أغلى في النصف جاهز (من الإدارة؛ صفر ولّا أقلّ ← السطر ما يبانش). `faster`: من القاعدة زادا.
 */
export default function BlockVsBrick({ locale, rate, faster, id = 'vs' }: { locale: Locale; rate: number; faster: boolean; id?: string }) {
  const rows: VsRow[] = [...VS_ROWS]
  if (faster)
    rows.push({
      icon: 'stopwatch',
      k: { ar: 'المدّة', fr: 'La durée' },
      brick: { ar: 'المدّة العادية', fr: 'La durée habituelle' },
      block: { ar: 'نصف جاهزة بين 60 و90 يوم، للأرضي واللي بطابق', fr: 'Semi-finie en 60 à 90 jours, plain-pied ou un étage' },
    })
  if (rate > 0)
    rows.push({
      icon: 'coins',
      k: { ar: 'السوم (نصف جاهز)', fr: 'Le prix (semi-fini)' },
      brick: { ar: 'المرجع', fr: 'La référence' },
      block: { ar: `أغلى بـ${formatPercent(rate)}`, fr: `${formatPercent(rate)} de plus` },
    })
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  return (
    <section className="bvb" id={id} aria-labelledby={`${id}-t`}>
      <div className="container">
        <p className="bvb-kick">
          <Ic3d name="brick-grey" size={36} />
          {L('بلوك ولّا ياجور؟', 'Bloc ou brique ?')}
        </p>
        <h2 id={`${id}-t`}>
          {BLOCK_LINE.a[locale]} <span className="bvb-gold">{BLOCK_LINE.b[locale]}</span>
        </h2>
        <table className="bvb-t">
          <thead>
            <tr>
              <td className="bvb-x" />
              <th scope="col">
                {L('الياجور', 'La brique')} <small>{L('12 ثقب', '12 trous')}</small>
              </th>
              <th scope="col" className="bvb-b">
                {L('البلوك', 'Le bloc')} <small dir="ltr">20×20×50</small>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.k.fr} style={v({ '--i': i })}>
                <th scope="row">
                  <Ic3d name={r.icon} size={36} />
                  {r.k[locale]}
                </th>
                <td>{r.brick[locale]}</td>
                <td className="bvb-b">{r.block[locale]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="bvb-n">{L('نبنيو بالزوز، والهيكل مضمون عشر سنين.', 'Nous construisons avec les deux ; la structure est garantie dix ans.')}</p>
      </div>
    </section>
  )
}
