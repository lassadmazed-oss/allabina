import Link from 'next/link'
import type { CSSProperties } from 'react'
import PublicHeader from '@/components/PublicHeader'
import { ArrowGlyph } from '@/components/ds/b6/parts'
import { Ic3d, pick } from '@/components/ds/light'
import { Photo, PhotoHero, SecHead } from '@/components/ds/v4/kit'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import { projectTypes } from './types'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'
import './projets.css'

/** صفحة عمومية مخبّية كيما /application: ما تقراش الجلسة (الحساب يجي في المتصفّح)، تتجدّد كلّ خمس دقايق */
export const revalidate = 300

const TITLE = { ar: 'كلّ أنواع المشاريع', fr: 'Tous les types de projets' }

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const L = pick(locale)
  return {
    ...pageSeo(locale, '/projets', getDict(locale)),
    title: L(TITLE.ar, TITLE.fr),
    description: L(
      'بناء دار، سور، تهيئة محلّ، عمارة، مصنع، توسعة، ولا بناء موجود تكمّلو ولا تجدّدو: شنوّة فيه كلّ نوع، وكيفاش تبدا مع اللَّبنة.',
      'Maison, clôture, aménagement de local, immeuble, usine, extension ou bâtiment existant à achever ou rénover : ce que comprend chaque projet, et comment le lancer avec AL LABINA.'
    ),
  }
}

/**
 * «كلّ أنواع المشاريع» (08/12/2026): صاحب المشروع نحّى «مشاريعكم» من الصفحة الأولى وحبّ «a new page full of the details».
 * الواجهة قصيرة، ثمّ الشبكة: السبعة أنواع (app/[locale]/projets/types.ts) كلّ واحد بتصويرتو، شريحة «تقدير في الحين» ولّا
 * «ديفي على البلان»، وصفو، شنوّة فيه، و«ابدأ من هنا»؛ والبطاقة الثامنة «ابدأ مشروعك» لـ/commencer. تحتها الفرق بين
 * الطريقين، وسطر المساعدة بالتليفون. زوز في السطر في التليفون، ثلاثة في التابلت، أربعة في الحاسوب.
 */
export default async function ProjectTypesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const j = t.journey
  const types = projectTypes(locale)
  const go = L('ابدأ من هنا', 'Commencer ici')
  // «تهيئة محلّ» ما تعطيش رقم في الحين (11/12/2026، كيف «ابدأ مشروعك»): شريحتها «على اختياراتك»
  const choice = (x: { key: string }) => x.key === 'amenagement'
  const choiceTag = L('على اختياراتك', 'Selon vos choix')
  const calcCount = types.filter((x) => x.calc && !choice(x)).length
  const choiceCount = types.filter(choice).length
  const planCount = types.filter((x) => !x.calc).length
  const sizes = '(min-width: 1100px) 290px, (min-width: 720px) 31vw, 47vw'

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/projets" overlay />
      <div className="ds">
        <main id="main" className="typ">
          <PhotoHero photo="chantier-hero" pos="50% 40%" labelledBy="typ-title" className="typ-hero">
            <h1 id="typ-title">
              {L('كلّ أنواع ', 'Tous les types de ')}
              <span className="v4-gold">{L('المشاريع', 'projets')}</span>
            </h1>
            <p className="v4-hero-lead">{L('شنوّة تحبّ تبني، تكمّل ولا تجدّد؟ اختار نوع مشروعك، وكلّ خطوة تتكيّف مع حاجتك.', 'Construire, achever ou rénover ? Choisissez votre type de projet : chaque étape s’adapte à votre besoin.')}</p>
            <ul className="typ-ways">
              <li className="v4-chip">
                <Ic3d name="stopwatch" size={28} eager />
                {j.tagCalc} · <b>{calcCount}</b>
              </li>
              {choiceCount > 0 && (
                <li className="v4-chip">
                  <Ic3d name="palette" size={28} eager />
                  {choiceTag} · <b>{choiceCount}</b>
                </li>
              )}
              <li className="v4-chip">
                <Ic3d name="blueprint" size={28} eager />
                {j.tagPlan} · <b>{planCount}</b>
              </li>
            </ul>
          </PhotoHero>

          <section className="v4-sec typ-sec" aria-labelledby="typ-list">
            <div className="container">
              <h2 id="typ-list" className="sr-only">
                {L(TITLE.ar, TITLE.fr)}
              </h2>
              <ul className="typ-grid">
                {types.map((x, i) => (
                  <li key={x.key} className={`typ-card typ-card--${x.calc ? 'now' : 'plan'}`} id={`type-${x.key}`}>
                    <div className="typ-media">
                      <Photo name={x.photo} sizes={sizes} eager={i < 2} className="typ-img" style={{ '--pos': x.pos } as CSSProperties} />
                      <span className="typ-tag">
                        <Ic3d name={choice(x) ? 'palette' : x.calc ? 'stopwatch' : 'blueprint'} size={18} eager={i < 2} />
                        {choice(x) ? choiceTag : x.calc ? j.tagCalc : j.tagPlan}
                      </span>
                      <span className="typ-ic" aria-hidden="true">
                        <Ic3d name={x.icon} size={40} eager={i < 2} />
                      </span>
                    </div>
                    <div className="typ-body">
                      <h3>{x.title}</h3>
                      <p>{x.body}</p>
                      <ul className="typ-pts" aria-label={L('شنوّة فيه', 'Ce que ça comprend')}>
                        {x.points.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                      <Link className="typ-go" href={`/${locale}${x.path}`} aria-label={`${go}: ${x.title}`}>
                        {go}
                        <span className="typ-go-ic" aria-hidden="true">
                          <ArrowGlyph className="i" />
                        </span>
                      </Link>
                    </div>
                  </li>
                ))}
                <li className="typ-card typ-card--all" id="type-all">
                  <div className="typ-media">
                    <Photo name="apropos" sizes={sizes} className="typ-img" style={{ '--pos': '30% 50%' } as CSSProperties} />
                    <span className="typ-ic" aria-hidden="true">
                      <Ic3d name="compass" size={40} />
                    </span>
                  </div>
                  <div className="typ-body">
                    <h3>{L('مازلت ما عرفتش؟', 'Vous hésitez encore ?')}</h3>
                    <p>{j.lede}</p>
                    <Link className="typ-go" href={`/${locale}/commencer`} aria-label={`${go}: ${j.title}`}>
                      {go}
                      <span className="typ-go-ic" aria-hidden="true">
                        <ArrowGlyph className="i" />
                      </span>
                    </Link>
                  </div>
                </li>
              </ul>
            </div>
          </section>

          <section className="v4-sec typ-sec" aria-labelledby="typ-how">
            <div className="container">
              <SecHead id="typ-how" title={L('تقدير في الحين ولّا ديفي على البلان؟', 'Estimation immédiate ou devis sur plan ?')} />
              <ul className="typ-two">
                <li>
                  <Ic3d name="stopwatch" size={46} />
                  <div>
                    <h3>{j.tagCalc}</h3>
                    <p>
                      {L(
                        'بناء دار وسور: تعطينا القياس وتشوف الكلفة توّا، ومن بعد تبعثلنا. تهيئة محلّ: ما فمّاش رقم قبل ما نشوفو المحلّ، الكلفة حسب حالتو واختياراتك.',
                        'Maison et clôture : vous donnez les mesures et voyez le coût tout de suite, puis vous nous envoyez le projet. Aménagement de local : pas de chiffre avant la visite, le coût dépend de l’état du local et de vos choix.'
                      )}
                    </p>
                  </div>
                </li>
                <li>
                  <Ic3d name="blueprint" size={46} />
                  <div>
                    <h3>{j.tagPlan}</h3>
                    <p>
                      {L(
                        'العمارات، المصانع، التوسعات والبناء الموجود ما يتحسبوش بالمتر برك: فريق اللَّبنة يدرس البلان ويحضّرلك عرض أشغال واضح قبل التعاقد.',
                        'Immeubles, usines, extensions et bâtiments existants ne se chiffrent pas seulement au mètre : l’équipe AL LABINA étudie le plan et vous prépare une offre de travaux claire avant tout contrat.'
                      )}
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </section>

          <section className="v4-sec v4-sec--end typ-sec" aria-label={L('تحبّ نعاونوك تختار؟', 'Besoin d’aide pour choisir ?')}>
            <div className="container">
              <div className="v4-help">
                <Ic3d name="headset" size={46} />
                <p>{L('محتار في نوع مشروعك؟ كلّمنا، نعاونوك تختار.', 'Vous hésitez sur le type de projet ? Appelez-nous, on vous aide à choisir.')}</p>
                <a className="btn btn-dark" href={companyPhoneHref()}>
                  <span dir="ltr">{companyPhoneLabel()}</span>
                </a>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
