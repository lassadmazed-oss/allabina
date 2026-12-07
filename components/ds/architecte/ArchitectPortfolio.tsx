import { Ic3d, Ico, pick } from '@/components/ds/parts'
import { sizedFile } from '@/lib/file-image'
import type { Locale } from '@/lib/i18n'

/**
 * زوز بلايص جاهزين في صفحة المعماري (architecte.html) لـ«Packs v2، portfolio architecte» (main afcd229، 07/12/2026):
 * الفرع هذا ما فيهش lib/portfolio-queries.ts ولا mission_types، فالقسمين يجيو فارغين ويتخبّاو؛ كي يتدمج main، الصفحة
 * تعدّيلهم المعطيات (getArchitectCollections · getPartnerProjects(…, 'portfolio') · partner.mission_types) والشكل جاهز
 * بلغة التصميم: «الخدمات» كبسولات كيف الاختصاصات، و«ملفّ أعمالو» بطاقات كيف «من خدمتو». نفس المعرّفات القديمة
 * (#architect-services و#architect-portfolio) باش الروابط تقعد تخدم.
 */

/** مشروع من ملفّ الأعمال كيما يتعرض: النصوص باللغة، الصورة الأولى (`/api/files/<kind>/<id>`)، والسطر (المجموعة · الولاية · العام · المساحة) */
export type DsProject = { id: string; title: string; photo: string | null; line: string[]; roles: string[]; summary: string | null }

/** «الخدمات اللي يقدّمها» (mission_types) و«احجز موعد» للفورم */
export function ArchitectServices({ locale, services = [] }: { locale: Locale; services?: readonly string[] }) {
  if (services.length === 0) return null
  const L = pick(locale)
  return (
    <div id="architect-services" className="ds-aq-services">
      <h3 className="aq-sub-h">{L('الخدمات اللي يقدّمها', 'Les services qu’il propose')}</h3>
      <div className="ds-aq-services-in">
        <ul className="aq-sp" aria-label={L('الخدمات', 'Services')}>
          {services.map((m) => (
            <li key={m}>
              <span className="ds-aq-chip">
                <span className="aq-sp-ic">
                  <Ico id="check" className="i" />
                </span>
                {m}
              </span>
            </li>
          ))}
        </ul>
        <a className="aq-btn aq-btn--y" href="#contact" data-ask>
          <span>{L('احجز موعد', 'Prendre rendez-vous')}</span>
          <span className="arrow-swap" aria-hidden="true">
            <Ico id="arrow" className="i" />
            <Ico id="arrow" className="i" />
          </span>
        </a>
      </div>
    </div>
  )
}

/** «ملفّ أعمالو»: المجموعات كبسولات، والمشاريع بطاقات (الصورة، العنوان، السطر، الأدوار، والملخّص) */
export function ArchitectPortfolio({ locale, collections = [], projects = [] }: { locale: Locale; collections?: readonly string[]; projects?: readonly DsProject[] }) {
  if (projects.length === 0) return null
  const L = pick(locale)
  return (
    <div id="architect-portfolio" className="ds-aq-portfolio">
      <h3 className="aq-sub-h">
        {L('ملفّ أعمالو', 'Son portfolio')} <small>{L('مشاريع بدورو فيها', 'Des projets et son rôle dans chacun')}</small>
      </h3>
      {collections.length > 0 && (
        <ul className="aq-sp ds-aq-cols" aria-label={L('المجموعات', 'Collections')}>
          {collections.map((c) => (
            <li key={c}>
              <span className="ds-aq-chip">{c}</span>
            </li>
          ))}
        </ul>
      )}
      <ul className="aq-others-grid ds-aq-projects">
        {projects.map((p, i) => (
          <li key={p.id} style={{ ['--k' as string]: i }}>
            <article className="aq-oc">
              <span className="aq-oc-ph">
                {p.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور
                  <img src={sizedFile(p.photo, 640)} srcSet={`${sizedFile(p.photo, 320)} 320w, ${sizedFile(p.photo, 640)} 640w`} sizes="(max-width: 760px) 46vw, 290px" alt={p.title} width={640} height={400} loading="lazy" decoding="async" />
                ) : (
                  <span className="ds-aq-ph-none">
                    <Ic3d name="blueprint" size={64} />
                  </span>
                )}
              </span>
              <span className="aq-oc-b">
                <b>{p.title}</b>
                {p.line.length > 0 && (
                  <small>
                    {p.line.map((x, k) => (
                      <span key={k}>
                        {k > 0 && <i>·</i>}
                        {x}
                      </span>
                    ))}
                  </small>
                )}
                {p.roles.length > 0 && <em>{p.roles.join(' · ')}</em>}
                {p.summary && <span className="ds-aq-sum">{p.summary}</span>}
              </span>
            </article>
          </li>
        ))}
      </ul>
    </div>
  )
}
