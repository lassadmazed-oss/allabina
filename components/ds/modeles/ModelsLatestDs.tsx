import LoopTrack from '@/components/LoopTrack'
import { dsCover, type DsModel } from '@/components/ds/modeles/model-data'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * «آخر النماذج» يدوروا وحدهم فوق الشبكة (صاحب المشروع، 29/11/2026: «نحبهم يقعدوا ديما يمشيوا ويدوروا … هما الأولين»،
 * والعدد من الإدارة: latest_count، 0 = بلا شريط). القسم هذا موش في modeles.html: يقعد على خاطر الإدارة تتحكّم فيه، مرسوم
 * ببطاقات التصميم نفسها (md-card) وبنفس الدوران متاع الموقع (components/LoopTrack.tsx: يتسحب، يوقف تحت الصبع، يرجع بعد 4 ثواني).
 * الضغطة على بطاقة تحلّ النموذج في نافذة التصميم (components/ds/modeles/ModelsDs.tsx، [data-m]).
 */
const file = (id: string, w: number) => `/api/files/model/${id}?w=${w}`

export default function ModelsLatestDs({ models, locale, t }: { models: DsModel[]; locale: Locale; t: Dict }) {
  if (models.length === 0) return null
  // القائمة تتكرّر حتّى تعمّر أعرض شاشة (سبعة بعرض 260، ميزانية العناصر)، والنسخة الثانية للدوران يزيدها المتصفّح
  const times = Math.max(1, Math.ceil(7 / models.length))
  const loop = Array.from({ length: times }, () => models).flat()
  const m2 = locale === 'fr' ? 'm²' : 'م²'
  return (
    <section className="md-latest" aria-labelledby="md-latest-t">
      <div className="container">
        <div className="md-bar">
          <h2 id="md-latest-t">{t.models.latest}</h2>
        </div>
      </div>
      <LoopTrack id="models-roll" className="banner-strip models-roll md-roll" trackClassName="banner-track banner-track--big md-roll-track" seconds={loop.length * 6} arrows={{ prev: t.app.rollPrev, next: t.app.rollNext }}>
        {loop.map((m, i) => {
          const hidden = i >= models.length
          const id = dsCover(m)
          return (
            <li key={`a-${i}`} className="md-card md-roll-card" aria-hidden={hidden || undefined}>
              <a className="md-open" href={`/${locale}/modeles/${m.s}`} data-m={m.s} tabIndex={hidden ? -1 : undefined}>
                <span className="md-ph">
                  {id && (
                    // eslint-disable-next-line @next/next/no-img-element -- تصاور النماذج من /api/files بمقاساتها
                    <img className="md-ph-a" src={file(id, 640)} srcSet={`${file(id, 320)} 320w, ${file(id, 640)} 640w`} sizes="(max-width: 640px) 62vw, 260px" alt={hidden ? '' : m.t} width={640} height={480} loading="lazy" decoding="async" />
                  )}
                  <span className="md-m2">
                    <bdi>{m.m2}</bdi>
                    <small>{m2}</small>
                  </span>
                </span>
                <span className="md-body">
                  <b>{m.t}</b>
                </span>
              </a>
            </li>
          )
        })}
      </LoopTrack>
    </section>
  )
}
