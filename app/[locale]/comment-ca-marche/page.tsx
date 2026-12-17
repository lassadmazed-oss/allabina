import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { ArrowI, ArrowSwap } from '@/components/ds/bits'
import CommentRuntime from '@/components/ds/comment/CommentRuntime'
import Garantie from '@/components/ds/Garantie'
import { Ic3d, pick, v } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/comment.css'
import '@/styles/ds-b4.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/comment-ca-marche', t), title: t.site.how }
}

/**
 * «كيف تشتغل» = comment-ca-marche.html متاع التصميم (07/12/2026)، مخفّفة (صاحب المشروع 08/12/2026): الواجهة (العنوان،
 * سطر واحد والزرّين)، الطريق خطوة بخطوة في عمود واحد في الوسط (CommentRuntime يشعّل الخطوة اللي توصلها ويعمّر الخطّ)،
 * وبطاقة «أوّل خطوة». ما عادش فيها: السبعة دوائر والوعود الثلاثة، «ملفّ مشروعك» اللي يتعمّر، ولا «زوز أسئلة».
 * نفس الطريق متاع «ابدأ مشروعك»: الحساب وقت «ابعثلنا». التليفون من lib/company.ts.
 */
export default async function HowItWorksPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const phone = companyPhoneLabel()
  const you = L('إنت', 'Vous')
  const us = L('اللّبنة', 'Al Labina')

  const steps: { icon: string; who: 'you' | 'us'; when: string; title: string; body: string; go?: { href: string; label: string } }[] = [
    {
      icon: 'house',
      who: 'you',
      when: L('دقيقة', 'Une minute'),
      title: L('قلّنا شنوّة تحبّ تعمل', 'Dites-nous ce que vous voulez faire'),
      body: L('دار، سور، محلّ تهيّئو، عمارة، مصنع، توسعة ولا بني قديم تكمّلو. وزيد قلّنا وين.', 'Maison, clôture, local à aménager, immeuble, usine, extension ou construction à terminer. Et dites-nous où.'),
      go: { href: to('/commencer'), label: L('اختار نوع مشروعك', 'Choisir mon type de projet') },
    },
    {
      icon: 'coins',
      who: 'you',
      when: L('دقيقة', 'Une minute'),
      title: L('حطّ الميزانية اللي عندك', 'Indiquez votre budget'),
      body: L('على حسابها نقترحولك شنوّة تنجم تعمل توّا وشنوّة يستنّى. الكلفة والمدّة يتثبّتو كي نكمّلو الدراسة.', 'Selon ce budget, nous vous proposons ce qui peut se faire tout de suite et ce qui peut attendre. Coût et délai sont confirmés à la fin de l’étude.'),
      go: { href: to('/brique-par-brique'), label: L('كيفاش نقسّموها: «لبنة بلبنة»', 'Comment la répartir : « Brique par brique »') },
    },
    {
      icon: 'blueprint',
      who: 'you',
      when: L('كيف ما تحبّ', 'Comme vous voulez'),
      title: L('البلان: عندك ولا نلقاوهولك', 'Le plan : le vôtre ou le nôtre'),
      body: L('عندك بلان؟ ابعثو. ما عندكش؟ اختار معماري من شبكة اللّبنة يرسملك البلان والتصوّر.', 'Vous avez un plan ? Envoyez-le. Sinon, choisissez un architecte du réseau Al Labina pour dessiner le plan et le projet.'),
      go: { href: to('/architectes'), label: L('شوف المعماريين', 'Voir les architectes') },
    },
    {
      icon: 'upload',
      who: 'you',
      when: L('وقت تبعث', 'À l’envoi'),
      title: L('ابعث الملفّ', 'Envoyez le dossier'),
      body: L('الحساب يتعمل في اللحظة هاذي برك: إسمك، تليفونك وكلمة سرّ. ما نطلبوهمش منك قبل.', 'Le compte se crée à ce moment-là seulement : votre nom, votre téléphone et un mot de passe. Rien n’est demandé avant.'),
    },
    {
      icon: 'headset',
      who: 'us',
      when: L('قبل العقد', 'Avant le contrat'),
      title: L('ندرسوه ونرجعولك بعرض', 'Nous l’étudions et revenons avec une offre'),
      body: L('واحد من فريق اللّبنة يكلّمك، يشوف معاك التفاصيل، ويحضّرلك عرض أشغال واضح قبل ما تمضي على حتّى حاجة.', 'Un membre de l’équipe Al Labina vous appelle, voit les détails avec vous et prépare une offre de travaux claire avant toute signature.'),
      go: { href: to('/presentation#equipe'), label: L('شكون يخدم معاك', 'Qui travaille avec vous') },
    },
    {
      icon: 'crane',
      who: 'us',
      when: L('كلّ نهار', 'Chaque jour'),
      title: L('تتبّع حضيرتك من تليفونك', 'Suivez votre chantier depuis votre téléphone'),
      body: L('وين وصلنا، شنوّة تكمّل وشنوّة باقي: بالتصاور وبتقارير ممضية، وقت ما تحبّ.', 'Où en est-on, ce qui est fait et ce qui reste : en photos et en rapports signés, quand vous voulez.'),
      go: { href: to('/realisations'), label: L('حضيرة من الحقيقة', 'Un vrai chantier') },
    },
    {
      icon: 'key',
      who: 'us',
      when: L('في الآخر', 'À la fin'),
      title: L('تستلم، والضمان يبدا', 'Vous réceptionnez, la garantie commence'),
      body: L('نمضيو محضر التسليم مع بعضنا، وتاخو المفتاح وضمان عشر سنين على الهيكل (الغروزوفر).', 'Nous signons ensemble le procès-verbal de réception : vous recevez les clés et une garantie de dix ans sur le gros œuvre.'),
    },
  ]

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/comment-ca-marche" overlay solid />
      <div className="ds ds-c-comment">
        <main id="main" className="cm">
          {/* 1 · الواجهة: العنوان، سطر واحد، والزرّين */}
          <section className="cm-hero" aria-labelledby="cm-title" data-animate>
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container">
              <div className="cm-head">
                <p className="pt-chip" data-up>
                  <Ic3d name="roadmap" size={36} eager />
                  {L('كيف تشتغل', t.site.how)}
                </p>
                <h1 id="cm-title" data-up style={v({ '--d': '.06s' })}>
                  {L('سبعة خطوات،', 'Sept étapes,')}
                  <br />
                  {L('وملفّ واحد', 'un seul dossier')}{' '}
                  <span className="cm-gold">
                    {L('يكبر معاك', 'qui grandit avec vous')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                  .
                </h1>
                <p className="cm-lead" data-up style={v({ '--d': '.12s' })}>
                  {L(
                    'تبدا بفكرة وتكمّل بمفتاح في يدّك. هاذي الطريق كاملة، خطوة بخطوة: شنوّة تعمل إنت، وشنوّة نعملو احنا.',
                    'Vous partez d’une idée, vous finissez avec les clés en main. Voici tout le chemin, étape par étape : ce que vous faites, et ce que nous faisons.',
                  )}
                </p>
                <div className="cm-acts" data-up style={v({ '--d': '.18s' })}>
                  <Link className="btn-hero magnetic" href={to('/commencer')}>
                    <span>{L('ابدا مشروعك', t.journey.title)}</span>
                    <ArrowSwap />
                  </Link>
                  <a className="cm-pill" href="#steps">
                    <span className="cm-pill-ic">
                      <Ic3d name="magnifier" size={30} eager />
                    </span>
                    {L('شوف الخطوات', 'Voir les étapes')}
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* 2 · الطريق: السبعة خطوات في عمود واحد في الوسط */}
          <section className="cm-road" id="steps" aria-labelledby="cm-road-t" data-animate>
            <div className="container">
              <div className="cm-sec-head">
                <h2 id="cm-road-t" data-up>
                  {L('الطريق،', 'Le chemin,')} <span className="cm-hl">{L('خطوة بخطوة', 'étape par étape')}</span>
                </h2>
                <p className="cm-legend" data-up style={v({ '--d': '.05s' })}>
                  <span className="cm-who cm-who--you">{you}</span>
                  {L('تعمل الأربعة الأولى من دارك', 'faites les quatre premières depuis chez vous')}
                  <i></i>
                  <span className="cm-who cm-who--us">{us}</span>
                  {L('تكمّل الباقي معاك', 'fait le reste avec vous')}
                </p>
              </div>
              <ol className="cm-steps" data-steps>
                {steps.map((s, i) => (
                  <li key={s.icon} className={`cm-step${i === 0 ? ' is-on' : ''}`} id={`step-${i + 1}`} data-step={i} data-reveal>
                    <span className="cm-step-n" aria-hidden="true">
                      <bdi>{String(i + 1).padStart(2, '0')}</bdi>
                    </span>
                    <div className="cm-step-card">
                      <span className="cm-step-ic">
                        <Ic3d name={s.icon} size={55} />
                      </span>
                      <div className="cm-step-body">
                        <p className="cm-step-meta">
                          <span className={`cm-who cm-who--${s.who}`}>{s.who === 'you' ? you : us}</span>
                          <span>{s.when}</span>
                        </p>
                        <h3>
                          <span className="cm-vh">{L(`الخطوة ${i + 1}: `, `Étape ${i + 1} : `)}</span>
                          {s.title}
                        </h3>
                        <p>{s.body}</p>
                        {s.go && (
                          <Link className="cm-step-go" href={s.go.href}>
                            {s.go.label}
                            <ArrowI />
                          </Link>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* Saif 17/12/2026: «شنوّة نضمنو؟» — علينا عشر سنين على الهيكل، على الشريك، وموش علينا (lib/garantie.ts) */}
          <section className="cm-garantie" aria-labelledby="garantie-t" data-animate>
            <div className="container" style={{ paddingBlock: 'clamp(40px, 6vw, 72px)' }}>
              <Garantie locale={locale} id="garantie" />
            </div>
          </section>

          {/* 3 · أوّل خطوة: بطاقة بتصويرة */}
          <section className="cm-end" aria-labelledby="cm-go-t" data-animate>
            <div className="container">
              <div className="cm-go" data-up style={v({ '--d': '.08s' })}>
                {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة التصميم بنسخها */}
                <img
                  className="cm-go-ph"
                  src="/ds/images/px/maison-900.webp"
                  srcSet="/ds/images/px/maison-900.webp 900w, /ds/images/px/maison-1800.webp 1800w"
                  sizes="(max-width: 1240px) 100vw, 1180px"
                  alt=""
                  width={900}
                  height={386}
                  loading="lazy"
                  decoding="async"
                />
                <div className="cm-go-txt">
                  <p className="cm-go-k">
                    <Ic3d name="stopwatch" size={30} />
                    {L('دقيقة وحدة', 'Une minute')}
                  </p>
                  <h2 id="cm-go-t">
                    {L('أوّل خطوة؟', 'Première étape ?')} <span>{L('اختار مشروعك.', 'Choisissez votre projet.')}</span>
                  </h2>
                  <p>{L('قلّنا شنوّة تحبّ تبني وقدّاش عندك. الباقي نمشيوه مع بعضنا.', 'Dites-nous ce que vous voulez construire et votre budget. Le reste, on le fait ensemble.')}</p>
                </div>
                <div className="cm-go-acts">
                  <Link className="cm-go-btn magnetic" href={to('/commencer')}>
                    <span>{L('ابدا مشروعك', t.journey.title)}</span>
                    <ArrowSwap />
                  </Link>
                  <a className="cm-go-call" href={companyPhoneHref()}>
                    <span>
                      <Ic3d name="phone" size={30} />
                    </span>
                    <bdi dir="ltr">{phone}</bdi>
                  </a>
                </div>
              </div>
            </div>
          </section>
        </main>
        <CommentRuntime />
      </div>
    </>
  )
}
