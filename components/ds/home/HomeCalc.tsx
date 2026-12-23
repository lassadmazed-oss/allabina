'use client'

import { useEffect, useMemo, useState } from 'react'
import { wallsFor } from '@/lib/ds/build-way'
import { amountWords } from '@/lib/amount-words'
import { formatNumber, ltr } from '@/lib/format'
import { choicesFromRecord, choicesToQuery, computeHasiba, type HasibaParams } from '@/lib/hasiba'
import { hasibaParts, hasibaRange } from '@/lib/hasiba-stages'
import type { Locale } from '@/lib/i18n'
import { STAGES, type Stage } from '@/lib/simulator'
import { noteVisit } from '@/lib/visit-client'
import '@/styles/ds-home-calc.css'

export type HomeCalcMethod = { code: string; name: string; discount: number }

/**
 * الحاسبة (Saif 17/12/2026: «فالوريزيو زاد نظهروا الحاسبة نتاعنا… ماهيش واضحة»): تحت الصورة الكبيرة، تحرّك المساحة
 * والطوابق والولاية، والسوم يتبدّل قدّامك بالأرقام وبالحروف. سيف 18/12/2026: عنوانها «نحسبوها قبل ما نبنيوها» (الشعار
 * خرج من الواجهة)، وبالبناء التقليدي برك — «كيفاش تتبنى؟» تنحّى، والبلوك يقعد في «المنزل الاقتصادي السريع» تحتها. نفس الحساب متاع المحاكي (computeHasiba +
 * lib/hasiba-stages.ts) بنفس إعدادات الإدارة، و«كمّل بالتفصيل» يحلّ المحاكي على نفس الدار.
 */
export default function HomeCalc({
  locale,
  params,
  vat,
  taxMode,
  method,
  places,
  stageNames,
}: {
  locale: Locale
  params: HasibaParams
  vat: number
  taxMode: 'ht' | 'ttc'
  /** البناء التقليدي (calculatorMethods)؛ null كي مسكّر من الإدارة: بلا نسبة */
  method: HomeCalcMethod | null
  places: { code: string; name: string }[]
  stageNames: Record<Stage, string>
}) {
  const fr = locale === 'fr'
  const L = (ar: string, frText: string) => (fr ? frText : ar)
  const [area, setArea] = useState(120)
  const [floors, setFloors] = useState(1)
  const [wilaya, setWilaya] = useState('')
  // تبدا بالأشغال الكبرى (سيف 23/12/2026)؛ «نصف جاهز» و«مع التشطيب» يختارهم هو
  const [stage, setStage] = useState<Stage>('gros_oeuvre')
  // «الإحصائيات» (23/12/2026): شكون استعمل الحاسبة، موش شكون شافها برك
  const used = area !== 120 || floors !== 1 || wilaya !== '' || stage !== 'gros_oeuvre'
  useEffect(() => {
    if (used) noteVisit('calc_home')
  }, [used])

  const out = useMemo(() => {
    const picked = choicesFromRecord({}, params)
    const choices = { ...picked, wilaya, walls: wallsFor(undefined, method?.code, picked.walls) }
    const computed = computeHasiba({ ...choices, area, floors }, params, vat, method?.discount ?? 0)
    const parts = hasibaParts(taxMode === 'ttc' ? computed.ttc : computed.ht)
    const range = hasibaRange(parts, stage, params.rangePercent, area)
    const q = new URLSearchParams({ kind: 'construction', type: 'maison', area: String(area), floors: String(floors), stage })
    if (method) q.set('method', method.code)
    for (const [k, v] of choicesToQuery(choices)) q.set(k, v)
    // سيف 22/12/2026: الزرّ يحلّ السؤال الأوّل متاع المحاكي (edit=1) باللي اختارو هوني، موش التقدير في الآخر
    q.set('edit', '1')
    return { range, href: `/${locale}/simulateur?${q.toString()}#main` }
  }, [params, method, wilaya, area, floors, stage, vat, taxMode, locale])

  const tax = taxMode === 'ttc' ? 'TTC' : 'HT'
  const dt = fr ? 'DT' : 'د.ت'
  const total = Math.round(out.range.total)
  const perM2 = Math.round(out.range.perM2)
  const pct = Math.round(params.rangePercent)
  const floorName = (n: number) => (n === 1 ? L('أرضي', 'Plain-pied') : n === 2 ? L('بطابق', 'R+1') : L('بطابقين', 'R+2'))

  return (
    <section className="hc" id="calc" aria-labelledby="hc-t">
      <div className="container">
        <div className="hc-card">
          <div className="hc-ask">
            <p className="hc-k">{L('الحاسبة', 'Le simulateur')}</p>
            <h2 id="hc-t">
              {L('نحسبوها قبل ما', 'On chiffre avant de')} <span className="hc-hl">{L('نبنيوها', 'construire')}</span>
            </h2>
            <p className="hc-lead">{L('حرّك المساحة واختار، والسوم يتبدّل قدّامك.', 'Bougez la surface et choisissez : le prix change sous vos yeux.')}</p>

            <label className="hc-f" htmlFor="hc-area">
              <span>
                {L('المساحة', 'Surface')}{' '}
                <b>
                  <bdi>{area}</bdi> {fr ? 'm²' : 'م²'}
                </b>
              </span>
              <input id="hc-area" type="range" min={60} max={400} step={5} value={area} onChange={(e) => setArea(Number(e.target.value))} />
            </label>

            <div className="hc-f" role="group" aria-label={L('الطوابق', 'Niveaux')}>
              <span>{L('الطوابق', 'Niveaux')}</span>
              <div className="hc-chips">
                {[1, 2, 3].map((n) => (
                  <button key={n} type="button" className={n === floors ? 'is-on' : undefined} aria-pressed={n === floors} onClick={() => setFloors(n)}>
                    {floorName(n)}
                  </button>
                ))}
              </div>
            </div>

            <label className="hc-f" htmlFor="hc-wil">
              <span>{L('الولاية', 'Gouvernorat')}</span>
              <select id="hc-wil" value={wilaya} onChange={(e) => setWilaya(e.target.value)}>
                <option value="">{L('اختار الولاية', 'Choisir le gouvernorat')}</option>
                {places.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="hc-res" aria-live="polite">
            <div className="hc-stages" role="group" aria-label={L('وين توصل؟', 'Jusqu’où ?')}>
              {STAGES.map((s) => (
                <button key={s} type="button" className={s === stage ? 'is-on' : undefined} aria-pressed={s === stage} onClick={() => setStage(s)}>
                  {stageNames[s]}
                </button>
              ))}
            </div>
            <p className="hc-total">
              <b>{formatNumber(total)}</b> <span>{dt} {tax}</span>
            </p>
            <p className="hc-words ds-words">{amountWords(total, locale)}</p>
            <p className="hc-m2">
              ≈ {formatNumber(perM2)} {dt} {tax} {L('للمتر المربّع', 'le m²')}
            </p>
            <p className="hc-words hc-words--sm ds-words">{amountWords(perM2, locale)}</p>
            <p className="hc-note">{L(`تقدير، يتبدّل بـ ${ltr(`±${pct} %`)} حسب الأرض والتفاصيل. الديفي المفصّل بعد ما ندرسو مشروعك.`, `Estimation, à ±${pct} % selon le terrain et les détails. Le devis détaillé vient après l’étude de votre projet.`)}</p>
            <a className="hc-go" href={out.href}>
              {L('كمّل بالتفصيل', 'Continuer en détail')}
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
