import Link from 'next/link'
import PlanWizard, { type PlanInitial } from '@/components/ds/wizard/PlanWizard'
import { PLAN_SEED_IGNORE, wizardSeedOf } from '@/lib/ds/wizard-memory'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import PublicHeader from '@/components/PublicHeader'
import type { Session } from '@/lib/auth'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { parseDecimal } from '@/lib/format'
import { nameOf, getDict, type Locale } from '@/lib/i18n'
import { publicGovernorates } from '@/lib/public-cache'
import { BUDGET_MAX, PLAN_WORK_KINDS, WORK_KINDS, isPlanWorkKind, type PlanWorkKind, type WorkKind } from '@/lib/work-kinds'
import '@/styles/ds/start.css'
import '@/styles/ds/wizard.css'
import { iconHref } from '@/components/ds/sprite-url'

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

export type StartQuery = Record<string, string | string[] | undefined>

/** أيقونات التصميم (commencer.html) لكلّ نوع */
const CALC_IC: Record<WorkKind, string> = { construction: 'house', cloture: 'wall', amenagement: 'shop' }
const PLAN_IC: Record<PlanWorkKind, string> = { immeuble: 'blueprint', usine: 'factory', extension: 'extension', existant: 'paint' }

/**
 * «ابدأ مشروعك» = commencer.html متاع التصميم (07/12/2026، «use every design I made exactly»): مراحل الطلب، «تحبّ تبني،
 * تكمّل ولا تجدّد؟»، البطاقات (المحسوبة في الحين للمحاكي، واللي على البلان للمعالج هنا) و«كيفاش تمشي الحكاية».
 *
 * ?type=<عمارة، مصنع، توسعة، بناء موجود> = devis.html (معالج «ديفي على البلان»، components/ds/wizard/PlanWizard.tsx): الموقع ←
 * القياس ← الميزانية ← البلان ← الملخّص ← «ابعثلنا» (نموذج الطلب في فضاء الحريف، معمّر بنفس المعطيات). المعطيات اللي في
 * العنوان (gov · ville · surface · etages · budget · plan · etape=recap) تبدا منها، باش الروابط القديمة تخدم كيف قبل.
 * بلا جلسة: الحريف يتعرف في المتصفّح (useHeaderAccount)، فالصفحة تتخبّى لكلّ زائر.
 */
export default async function StartView({ locale, sp, session }: { locale: Locale; sp: StartQuery; session?: Session | null }) {
  const t = getDict(locale)
  const L = pick(locale)
  const w = t.works
  const path = `/${locale}/commencer`
  const kind = isPlanWorkKind(one(sp.type)) ? (one(sp.type) as PlanWorkKind) : null

  if (kind !== null) {
    const governorates = await publicGovernorates()
    const gov = governorates.some((g) => g.code === one(sp.gov)) ? one(sp.gov) : ''
    const surfaceValue = parseDecimal(one(sp.surface))
    const floorsValue = Number.parseInt(one(sp.etages), 10)
    const budgetValue = parseDecimal(one(sp.budget))
    const plan = one(sp.plan) === 'oui' ? 'oui' : one(sp.plan) === 'non' ? 'non' : ''
    const initial: PlanInitial = {
      gov,
      city: one(sp.ville).slice(0, 120),
      surface: surfaceValue !== null && surfaceValue > 0 && surfaceValue <= 100000 ? surfaceValue : null,
      floors: Number.isFinite(floorsValue) && floorsValue >= 1 && floorsValue <= 50 ? floorsValue : null,
      budget: budgetValue !== null && budgetValue >= 0 && budgetValue <= BUDGET_MAX ? budgetValue : null,
      plan,
    }
    const fresh = !['gov', 'ville', 'surface', 'etages', 'budget', 'plan'].some((k) => one(sp[k]) !== '')
    return (
      <>
        <PublicHeader locale={locale} t={t} session={session} path="/commencer" overlay />
        <div className="ds ds-c-start ds-c-wizard">
          <main id="main" className="wz-page">
            <PlanWizard
              locale={locale}
              kind={kind}
              name={w.planKinds[kind]}
              icon={PLAN_IC[kind]}
              path={path}
              governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
              initial={initial}
              fresh={fresh}
              seed={wizardSeedOf(sp, PLAN_SEED_IGNORE)}
              recap={one(sp.etape) === 'recap' && gov !== ''}
              phone={{ href: companyPhoneHref(), label: companyPhoneLabel() }}
            />
          </main>
        </div>
      </>
    )
  }

  // البطاقات: المحسوبة تمشي للمحاكي، واللي على البلان للمعالج هنا (?type=)
  const kinds: { key: string; href: string; icon: string; title: string; calc: boolean }[] = [
    ...WORK_KINDS.map((k) => ({ key: k, href: `/${locale}/simulateur?kind=${k}`, icon: CALC_IC[k], title: w.kinds[k], calc: true })),
    ...PLAN_WORK_KINDS.map((k) => ({ key: k, href: `${path}?type=${k}`, icon: PLAN_IC[k], title: w.planKinds[k], calc: false })),
  ]
  const steps = [L('مشروعك', 'Votre projet'), L('المعطيات', 'Les données'), L('التقدير', 'L’estimation'), L('التشطيبات', 'Les finitions'), L('ابعثلنا', 'Envoyez-nous')]
  const how: [string, string][] = [
    [L('اختار مشروعك', 'Choisissez votre projet'), L('دار، سور، تهيئة محلّ، عمارة، مصنع، توسعة، ولا بناء موجود: وين موجود وشنوّة تحبّ تعمل.', 'Maison, clôture, aménagement de local, immeuble, usine, extension ou bâtiment existant : où il se trouve et ce que vous voulez faire.')],
    [L('قلّنا قدّاش عندك', 'Dites-nous votre budget'), L('باش نقترحولك الأشغال اللي تنجم تعملها توّا وشنوّة تكمّل بعد. الكلفة والآجال يتثبّتو بعد الدراسة.', 'Pour vous proposer les travaux possibles maintenant et ce qui viendra ensuite. Coût et délais sont confirmés après l’étude.')],
    [L('البلان والمعماري', 'Le plan et l’architecte'), L('تبعثلنا البلان، ولا تختار معماري من اللَّبنة يعملّك البلان والتصوّر.', 'Vous nous envoyez le plan, ou vous choisissez un architecte d’AL LABINA pour le plan et la conception.')],
    [L('ابعثلنا مشروعك', 'Envoyez-nous votre projet'), L('تعمل حسابك باسمك وتليفونك وقت ما تبعث، موش قبل.', 'Vous créez votre compte avec votre nom et votre téléphone au moment d’envoyer, pas avant.')],
    [L('ندرسو ونعطيوك عرض واضح', 'Nous étudions et vous faisons une offre claire'), L('فريق اللَّبنة يتّصل بيك، يدرس التفاصيل، ويحضّرلك عرض أشغال واضح قبل التعاقد.', 'L’équipe AL LABINA vous appelle, étudie les détails et vous prépare une offre de travaux claire avant tout contrat.')],
    [L('تابع ورشتك من حسابك', 'Suivez votre chantier depuis votre compte'), L('كي تبدا الخدمة: وين وصلنا، شنوّة تكمّل وشنوّة باقي، بالتصاور والتقارير المعتمدة.', 'Dès le début des travaux : où on en est, ce qui est fait et ce qui reste, avec photos et rapports validés.')],
    [L('التسليم والضمان', 'La livraison et la garantie'), L('محضر تسليم في الآخر، وضمان عشر سنين على الهيكل (الغروزوفر).', 'Un procès-verbal de livraison à la fin, et une garantie de dix ans sur le gros œuvre.')],
  ]
  const card = (x: (typeof kinds)[number], i: number) => (
    <li key={x.key} className={`st-card st-card--${x.calc ? 'now' : 'plan'}`} data-up="" style={v({ '--d': `${(0.08 + i * 0.06).toFixed(2)}s` })}>
      <Link className="st-link" href={x.href}>
        <span className="st-ic" aria-hidden="true">
          <Ic3d name={x.icon} size={78} eager />
        </span>
        <span className="st-txt">
          <span className="st-name">{x.title}</span>
          <span className={`st-tag st-tag--${x.calc ? 'now' : 'plan'}`}>
            <span className="st-tag-ic">
              <Ic3d name={x.key === 'amenagement' ? 'palette' : x.calc ? 'stopwatch' : 'blueprint'} size={18} eager />
            </span>
            {x.key === 'amenagement' ? L('على اختياراتك', 'Selon vos choix') : x.calc ? L('تقدير في الحين', 'Estimation immédiate') : L('ديفي على البلان', 'Devis sur plan')}
          </span>
        </span>
        <span className="st-go" aria-hidden="true">
          <Ico id="arrow" className="i" />
        </span>
      </Link>
    </li>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/commencer" overlay />
      <div className="ds ds-c-start">
        <main id="main" className="st">
          <section className="st-hero" aria-labelledby="st-title" data-animate="">
            <div className="container">
              <ol className="st-steps" aria-label={L('مراحل الطّلب', 'Les étapes de la demande')} data-up="">
                {steps.map((s, i) => (
                  <li key={s} className={i === 0 ? 'is-on' : undefined} aria-current={i === 0 ? 'step' : undefined}>
                    <b>{i + 1}</b>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              <h1 id="st-title" data-up="" style={v({ '--d': '.08s' })}>
                {L('تحبّ تبني، تكمّل ولا', 'Construire, achever ou')} <span className="st-hl">{L('تجدّد؟', 'rénover ?')}</span>
              </h1>
            </div>
          </section>

          <section className="st-body" aria-label={L('اختار مشروعك', 'Choisissez votre projet')} data-animate="">
            <div className="container st-grid">
              <div className="st-pick" id="project-kinds">
                <ul className="st-cards st-cards--now">{kinds.filter((x) => x.calc).map((x, i) => card(x, i))}</ul>
                <ul className="st-cards st-cards--plan">{kinds.filter((x) => !x.calc).map((x, i) => card(x, i + 3))}</ul>
              </div>

              <aside className="st-how" id="journey-how" aria-labelledby="st-how-title" data-up="" style={v({ '--d': '.2s' })}>
                <div className="st-how-head">
                  <h2 id="st-how-title">{L('كيفاش تمشي الحكاية', 'Comment ça se passe')}</h2>
                  <span className="st-count">
                    <b>{how.length}</b> {L('خطوات', 'étapes')}
                  </span>
                </div>
                <ol className="st-tl">
                  {how.map(([title, body], i) => (
                    <li key={title}>
                      <span className="st-n">{i + 1}</span>
                      <div>
                        <h3>{title}</h3>
                        <p>{body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="st-end">
                  <svg className="st-end-mark" aria-hidden="true">
                    <use href={iconHref('logo')} />
                  </svg>
                  <span>{L('مشروعك يبدا بفكرة ويولّي واقع خطوة بخطوة. من الفكرة للتنفيذ وحتّى التسليم.', 'Votre projet commence par une idée et devient réalité pas à pas : de l’idée au chantier, jusqu’à la livraison.')}</span>
                </p>
              </aside>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
