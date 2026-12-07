import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { sizedFile } from '@/lib/file-image'
import type { Locale } from '@/lib/i18n'

/**
 * بلايص الأقسام اللي جات مع Packs v2 في main (`afcd229`، يتدمج من بعد) — بلغة partenaire.html، فارغة توّا:
 *   · `#architect-services`  (المعماري الداخلي هنا؛ المعماري في ArchitectPortfolio.tsx): أنواع المهمّات و«احجز موعد» لـ#contact؛
 *   · `#architect-portfolio`: المجموعات (أزرار) وبطاقات المشاريع (تصويرة، عنوان، المجموعة/الولاية/العام/المساحة، الأدوار، ملخّص)؛
 *   · `#partner-references`: المشاريع المرجعية للشركات الأخرى (موش البنوك).
 * المعطيات في الدمج: mission_types · getArchitectCollections · getPartnerProjects(…, 'portfolio' | 'reference') — lib/portfolio-queries.ts.
 * بلا معطيات: ما يبان شيء.
 */

/** مشروع: `photo` = '/api/files/<kind>/<id>' ولّا null؛ `line` = المجموعة · الولاية · العام · المساحة */
export type PvProject = { id: string; title: string; photo: string | null; line: string[]; roles: string[]; summary: string | null }

function ProjectCards({ projects, k0 = 0 }: { projects: readonly PvProject[]; k0?: number }) {
  return (
    <ul className="pv-models ds-pv-projects">
      {projects.map((x, k) => (
        <li key={x.id} style={v({ '--k': k0 + k })}>
          <article className="pv-model">
            <span className="pv-model-ph">
              {x.photo && (
                // eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور
                <img src={sizedFile(x.photo, 640)} srcSet={`${sizedFile(x.photo, 320)} 320w, ${sizedFile(x.photo, 640)} 640w`} sizes="auto, (max-width: 760px) 46vw, 260px" alt={x.title} width={640} height={480} loading="lazy" decoding="async" />
              )}
            </span>
            <b>{x.title}</b>
            {x.line.length > 0 && <small>{x.line.join(' · ')}</small>}
            {x.roles.length > 0 && (
              <span className="ds-pv-roles">
                {x.roles.map((r) => (
                  <i key={r}>{r}</i>
                ))}
              </span>
            )}
            {x.summary && <p className="ds-pv-sum">{x.summary}</p>}
          </article>
        </li>
      ))}
    </ul>
  )
}

export function PartnerServices({ locale, services = [] }: { locale: Locale; services?: readonly string[] }) {
  if (services.length === 0) return null
  const L = pick(locale)
  return (
    <section className="pv-sec" id="architect-services" aria-labelledby="pv-services-t">
      <header className="pv-head">
        <div>
          <h2 id="pv-services-t">
            {L('شنوّة يعملّك', 'Ce qu’il fait pour vous')} <em>{services.length}</em>
          </h2>
          <p>{L('المهمّات اللي ياخذها، من المخطّط للمتابعة.', 'Les missions qu’il prend en charge, du plan au suivi.')}</p>
        </div>
        <a className="pv-more" href="#contact" data-ask-btn>
          {L('احجز موعد', 'Prendre rendez-vous')} <Ico id="arrow" className="i" />
        </a>
      </header>
      <ul className="ds-pv-chips">
        {services.map((s) => (
          <li key={s}>
            <Ic3d name="blueprint" size={28} />
            {s}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function PartnerPortfolio({ locale, collections = [], projects = [] }: { locale: Locale; collections?: readonly string[]; projects?: readonly PvProject[] }) {
  if (projects.length === 0) return null
  const L = pick(locale)
  return (
    <section className="pv-sec" id="architect-portfolio" aria-labelledby="pv-portfolio-t">
      <header className="pv-head">
        <div>
          <h2 id="pv-portfolio-t">
            {L('ملفّ الأعمال', 'Portfolio')} <em>{projects.length}</em>
          </h2>
          <p>{L('مشاريع خدمها، بالتصاور.', 'Des projets réalisés, en photos.')}</p>
        </div>
      </header>
      {collections.length > 0 && (
        <ul className="ds-pv-chips" aria-label={L('المجموعات', 'Les collections')}>
          {collections.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
      <ProjectCards projects={projects} />
    </section>
  )
}

export function PartnerReferences({ locale, projects = [] }: { locale: Locale; projects?: readonly PvProject[] }) {
  if (projects.length === 0) return null
  const L = pick(locale)
  return (
    <section className="pv-sec" id="partner-references" aria-labelledby="pv-refs-t">
      <header className="pv-head">
        <div>
          <h2 id="pv-refs-t">
            {L('مشاريع مرجعية', 'Projets de référence')} <em>{projects.length}</em>
          </h2>
          <p>{L('وين خدمت الشركة قبل.', 'Là où l’entreprise a déjà travaillé.')}</p>
        </div>
      </header>
      <ProjectCards projects={projects} />
    </section>
  )
}
