import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { ArrowI, ArrowSwap } from '@/components/ds/bits'
import CommentRuntime from '@/components/ds/comment/CommentRuntime'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { getDict, toLocale } from '@/lib/i18n'
import { publicStories } from '@/lib/public-cache'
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

/** علامة الصحّ المرسومة (cm-tick) */
const Tick = () => (
  <svg className="cm-tick" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 12.5 4 4 8-9" />
  </svg>
)

/** تصاور الحضيرة في «ملفّ مشروعك» كي ما فماش قصص منشورة */
const SITE_FALLBACK = ['/ds/images/px/chantier-1-240.webp', '/ds/images/px/chantier-2-240.webp', '/ds/images/px/chantier-3-240.webp']

/**
 * «كيف تشتغل» = comment-ca-marche.html متاع التصميم (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): الواجهة بالسبعة
 * دوائر اللي تهبط لكلّ خطوة، الطريق خطوة بخطوة مع «ملفّ مشروعك» اللي يتعمّر (comment.js ← CommentRuntime)، زوز أسئلة
 * (شنوّة يلزمك، ونسيت كلمة السرّ) وبطاقة «أوّل خطوة». نفس الطريق متاع «ابدأ مشروعك»: الحساب وقت «ابعثلنا».
 *
 * المربوط: تصاور الحضيرة في الملفّ = أغلفة آخر قصص النجاح المنشورة (بلاهم تصاور التصميم)، والتليفون من lib/company.ts.
 * «نسيت كلمة السرّ؟» يقول الحقيقة: الكود يجي على الإيميل ولّا يكلّمك عون (/citoyen/mot-de-passe، بلا SMS).
 */
export default async function HowItWorksPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const fr = locale === 'fr'
  const to = (p: string) => `/${locale}${p}`
  const stories = await publicStories(6)
  const covers = stories.flatMap((s) => (s.cover ? [sizedFile(`/api/files/site/${s.cover}`, 160)] : [])).slice(0, 3)
  const thumbs = [...covers, ...SITE_FALLBACK].slice(0, 3)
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
      body: L('نمضيو محضر التسليم مع بعضنا، وتاخو المفتاح وضمان عشر سنين على البني.', 'Nous signons ensemble le procès-verbal de réception : vous recevez les clés et une garantie de dix ans sur le gros œuvre.'),
    },
  ]

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/comment-ca-marche" overlay solid />
      <div className="ds ds-c-comment">
        <main id="main" className="cm">
          {/* 1 · الواجهة: العنوان، سبعة دوائر تهبط لكلّ خطوة، وثلاثة وعود */}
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
              <nav className="cm-strip" aria-label={L('الخطوات السبعة', 'Les sept étapes')} data-up style={v({ '--d': '.22s' })}>
                <ol>
                  {steps.map((s, i) => (
                    <li key={s.icon} style={v({ '--k': String(i) })}>
                      <a href={`#step-${i + 1}`} data-jump={i}>
                        <span className="cm-strip-ic">
                          <Ic3d name={s.icon} size={44} eager />
                        </span>
                        <bdi>{String(i + 1).padStart(2, '0')}</bdi>
                        <span className="cm-vh">{s.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
              <ul className="cm-promises">
                <li data-up style={v({ '--d': '.3s' })}>
                  <span>
                    <Ic3d name="avatar" size={64} />
                  </span>
                  {L('الحساب وقت تبعث، موش قبل', 'Le compte à l’envoi, pas avant')}
                </li>
                <li data-up style={v({ '--d': '.36s' })}>
                  <span>
                    <Ic3d name="handshake" size={64} />
                  </span>
                  {L('عرض واضح قبل ما تمضي', 'Une offre claire avant de signer')}
                </li>
                <li data-up style={v({ '--d': '.42s' })}>
                  <span>
                    <Ic3d name="shield" size={64} />
                  </span>
                  {L('ضمان عشر سنين على البني', 'Garantie de dix ans sur le gros œuvre')}
                </li>
              </ul>
            </div>
          </section>

          {/* 2 · الطريق: سبعة خطوات | «ملفّ مشروعك» اللي يتعمّر (لاصق؛ صغير في التليفون) */}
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
              <div className="cm-road-in" data-road>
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
                <aside className="cm-file" data-file aria-hidden="true">
                  <header className="cm-file-h">
                    <span className="cm-file-logo">
                      <svg className="cm-logo" viewBox="0 0 48 48" aria-hidden="true">
                        <use href="#i-logo" />
                      </svg>
                    </span>
                    <span className="cm-file-t">
                      <b>{L('ملفّ مشروعك', 'Votre dossier')}</b>
                      <small dir="ltr">ALB · 2612</small>
                    </span>
                    <span className="cm-file-st" data-file-st>
                      {L('مسودّة', 'Brouillon')}
                    </span>
                  </header>
                  <span className="cm-file-bar">
                    <i></i>
                    <i></i>
                    <i></i>
                    <i></i>
                    <i></i>
                    <i></i>
                    <i></i>
                  </span>
                  <ol className="cm-rows">
                    <li data-row="0">
                      <span className="cm-row-ic">
                        <Ic3d name="house" size={24} />
                      </span>
                      <span className="cm-row-k">{L('المشروع', 'Projet')}</span>
                      <span className="cm-row-v">
                        <span className="cm-chips">
                          <em className="is-pick">{L('دار', 'Maison')}</em>
                          <em>{L('سور', 'Clôture')}</em>
                          <em>{L('محلّ', 'Local')}</em>
                          <em>{L('عمارة', 'Immeuble')}</em>
                        </span>
                        <span className="cm-pin">
                          <Ic3d name="pin" size={16} />
                          {L('صفاقس', 'Sfax')}
                        </span>
                      </span>
                    </li>
                    <li data-row="1">
                      <span className="cm-row-ic">
                        <Ic3d name="coins" size={24} />
                      </span>
                      <span className="cm-row-k">{L('الميزانية', 'Budget')}</span>
                      <span className="cm-row-v">
                        <span className="cm-budget">
                          <i></i>
                        </span>
                        <span className="cm-budget-t">
                          <b dir="ltr">60 000</b> {L('د.ت', 'DT')}
                        </span>
                        <small className="cm-now">{L('توّا: الساس والهيكل', 'Maintenant : fondations et structure')}</small>
                      </span>
                    </li>
                    <li data-row="2">
                      <span className="cm-row-ic">
                        <Ic3d name="blueprint" size={24} />
                      </span>
                      <span className="cm-row-k">{L('البلان', 'Plan')}</span>
                      <span className="cm-row-v">
                        <span className="cm-doc">
                          <Ico id="quote" />
                          <span dir="ltr">plan-dar.pdf</span>
                        </span>
                        <small className="cm-or">{L('ولا', 'ou')}</small>
                        <span className="cm-arch">
                          <Ic3d name="avatar" size={16} />
                          {L('معماري', 'Architecte')}
                        </span>
                      </span>
                    </li>
                    <li data-row="3">
                      <span className="cm-row-ic">
                        <Ic3d name="upload" size={24} />
                      </span>
                      <span className="cm-row-k">{L('الحساب', 'Compte')}</span>
                      <span className="cm-row-v">
                        <span className="cm-acc">
                          {L('سامي', 'Sami')}
                          <bdi dir="ltr">98 ••• •••</bdi>
                        </span>
                        <span className="cm-stamp">
                          <Tick />
                          {L('تبعث', 'Envoyé')}
                        </span>
                      </span>
                    </li>
                    <li data-row="4">
                      <span className="cm-row-ic">
                        <Ic3d name="headset" size={24} />
                      </span>
                      <span className="cm-row-k">{L('العرض', 'Offre')}</span>
                      <span className="cm-row-v">
                        <span className="cm-offer">
                          <i></i>
                          <i></i>
                          <i></i>
                        </span>
                        <span className="cm-offer-t">
                          {L('عرض أشغال', 'Offre de travaux')}
                          <b>{L('واضح', 'claire')}</b>
                        </span>
                        <span className="cm-ring">
                          <Ic3d name="phone" size={17} />
                        </span>
                      </span>
                    </li>
                    <li data-row="5">
                      <span className="cm-row-ic">
                        <Ic3d name="crane" size={24} />
                      </span>
                      <span className="cm-row-k">{L('الحضيرة', 'Chantier')}</span>
                      <span className="cm-row-v">
                        <span className="cm-prog">
                          <i></i>
                        </span>
                        <b className="cm-pct" dir="ltr">
                          <span data-pct>0</span>%
                        </b>
                        <span className="cm-thumbs">
                          {thumbs.map((src) => (
                            // eslint-disable-next-line @next/next/no-img-element -- تصاور الحضيرة الصغار كيما التصميم
                            <img key={src} src={src} width={240} height={180} alt="" loading="lazy" decoding="async" />
                          ))}
                        </span>
                      </span>
                    </li>
                    <li data-row="6">
                      <span className="cm-row-ic">
                        <Ic3d name="key" size={24} />
                      </span>
                      <span className="cm-row-k">{L('التسليم', 'Réception')}</span>
                      <span className="cm-row-v">
                        <span className="cm-pv">
                          <Tick />
                          {L('محضر ممضي', 'PV signé')}
                        </span>
                        <span className="cm-shield">
                          <Ic3d name="shield" size={16} />
                          {fr ? (
                            <>
                              Garantie <bdi>10</bdi> ans
                            </>
                          ) : (
                            <>
                              ضمان <bdi>10</bdi> سنين
                            </>
                          )}
                        </span>
                      </span>
                    </li>
                  </ol>
                  <p className="cm-file-foot">
                    <span data-file-say>{L('تبدا بفكرة…', 'Tout part d’une idée…')}</span>
                  </p>
                </aside>
              </div>
            </div>
          </section>

          {/* 3 · زوز أسئلة: شنوّة يلزمك باش تبدا، ونسيت كلمة السرّ */}
          <section className="cm-ask" aria-labelledby="cm-ask-t" data-animate>
            <div className="container">
              <div className="cm-sec-head">
                <h2 id="cm-ask-t" data-up>
                  {L('قبل ما تبدا،', 'Avant de commencer,')} <span className="cm-hl">{L('زوز أسئلة', 'deux questions')}</span>
                </h2>
                <p className="cm-ask-sub" data-up style={v({ '--d': '.05s' })}>
                  {L('اللي يسألوها الناس الكلّ، وجوابهم قصير.', 'Celles que tout le monde pose, avec une réponse courte.')}
                </p>
              </div>
              <div className="cm-ask-in">
                <article className="cm-card cm-need2" data-up style={v({ '--d': '.06s' })} aria-labelledby="cm-q1">
                  <header className="cm-ask-h">
                    <span className="cm-ask-n" aria-hidden="true">
                      1
                    </span>
                    <div>
                      <h3 id="cm-q1">{L('شنوّة يلزمك باش تبدا؟', t.site.howNeed)}</h3>
                      <p>{L('موش برشا. كلّ حاجة نطلبوها في وقتها، موش قبل.', 'Pas grand-chose. Chaque chose est demandée en son temps, pas avant.')}</p>
                    </div>
                  </header>
                  <ol className="cm-moments">
                    <li className="cm-mo cm-mo--now" style={v({ '--k': '0' })}>
                      <span className="cm-mo-when">{L('توّا', 'Maintenant')}</span>
                      <figure className="cm-mo-ph">
                        {/* eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم كيما هي */}
                        <img
                          src="/ds/images/px/proj-house-480.webp"
                          srcSet="/ds/images/px/proj-house-480.webp 480w, /ds/images/px/proj-house-1200.webp 1200w"
                          sizes="(max-width: 760px) 31vw, 230px"
                          alt={L('دار عصرية بجنينة', 'Maison moderne avec jardin')}
                          width={480}
                          height={320}
                          loading="lazy"
                          decoding="async"
                        />
                      </figure>
                      <ul className="cm-mo-list">
                        {[L('نوع المشروع', 'Type de projet'), L('وين', 'Où'), L('قدّاش عندك', 'Votre budget')].map((x, j) => (
                          <li key={x} style={v({ '--j': String(j) })}>
                            <Tick />
                            {x}
                          </li>
                        ))}
                      </ul>
                    </li>
                    <li className="cm-mo cm-mo--send" style={v({ '--k': '1' })}>
                      <span className="cm-mo-when">{L('وقت تبعث', 'À l’envoi')}</span>
                      <figure className="cm-mo-ph">
                        {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة التصميم كيما هي (unsplash) */}
                        <img
                          src="https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=480&q=70&auto=format&fit=crop"
                          srcSet="https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=320&q=70&auto=format&fit=crop 320w, https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=640&q=70&auto=format&fit=crop 640w"
                          sizes="(max-width: 760px) 31vw, 230px"
                          alt={L('تليفون على طاولة', 'Un téléphone sur une table')}
                          width={640}
                          height={480}
                          loading="lazy"
                          decoding="async"
                        />
                      </figure>
                      <ul className="cm-mo-list">
                        {[L('إسمك', 'Votre nom'), L('تليفونك', 'Votre téléphone'), L('كلمة سرّ', 'Un mot de passe')].map((x, j) => (
                          <li key={x} style={v({ '--j': String(j) })}>
                            <Tick />
                            {x}
                          </li>
                        ))}
                      </ul>
                    </li>
                    <li className="cm-mo cm-mo--after" style={v({ '--k': '2' })}>
                      <span className="cm-mo-when">{L('بعد', 'Ensuite')}</span>
                      <figure className="cm-mo-ph">
                        {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة التصميم كيما هي (unsplash) */}
                        <img
                          src="https://images.unsplash.com/photo-1503387837-b154d5074bd2?w=480&q=70&auto=format&fit=crop"
                          srcSet="https://images.unsplash.com/photo-1503387837-b154d5074bd2?w=320&q=70&auto=format&fit=crop 320w, https://images.unsplash.com/photo-1503387837-b154d5074bd2?w=640&q=70&auto=format&fit=crop 640w"
                          sizes="(max-width: 760px) 31vw, 230px"
                          alt={L('يد ترسم بلان بالمسطرة', 'Une main dessine un plan à la règle')}
                          width={640}
                          height={480}
                          loading="lazy"
                          decoding="async"
                        />
                      </figure>
                      <ul className="cm-mo-list">
                        {[L('البلان', 'Le plan'), L('الوثائق', 'Les documents')].map((x, j) => (
                          <li key={x} style={v({ '--j': String(j) })}>
                            <Tick />
                            {x}
                          </li>
                        ))}
                      </ul>
                      <small>{L('تزيدهم من صفحة مطلبك', 'À ajouter depuis la page de votre demande')}</small>
                    </li>
                  </ol>
                </article>

                {/* نسيت كلمة السرّ: التليفون الصغير يلعب الحركات الثلاثة. الكود يجي على الإيميل ولّا بعون — موش SMS */}
                <article className="cm-card cm-key" data-up style={v({ '--d': '.12s' })} aria-labelledby="cm-q2" data-keydemo>
                  <header className="cm-ask-h">
                    <span className="cm-ask-n" aria-hidden="true">
                      2
                    </span>
                    <div>
                      <h3 id="cm-q2">{L('نسيت كلمة السرّ؟', t.site.howForgot)}</h3>
                      <p>{L('تصير. ثلاثة حركات وترجع تدخل.', 'Ça arrive. Trois gestes et vous revoilà connecté.')}</p>
                    </div>
                  </header>
                  <div className="cm-key-in">
                    <div className="cm-ph" data-s="0" aria-hidden="true">
                      <span className="cm-ph-notch"></span>
                      <div className="cm-ph-s cm-ph-s--0">
                        <b>{L('نسيت كلمة السرّ', 'Mot de passe oublié')}</b>
                        <span className="cm-ph-f">
                          <i dir="ltr">+216</i>
                          <em dir="ltr" data-type>
                            98 123 456
                          </em>
                        </span>
                        <span className="cm-ph-btn">{L('ابعثلي كود', 'Recevoir un code')}</span>
                      </div>
                      <div className="cm-ph-s cm-ph-s--1">
                        <b>{L('الكود جاك', 'Code reçu')}</b>
                        <span className="cm-ph-otp" dir="ltr">
                          {['4', '8', '2', '9', '1', '5'].map((d, j) => (
                            <i key={j} style={v({ '--j': String(j) })}>
                              {d}
                            </i>
                          ))}
                        </span>
                        <small>
                          {L('على إيميلك', 'Sur votre e-mail')} <bdi dir="ltr">s•••@gmail.com</bdi>
                        </small>
                      </div>
                      <div className="cm-ph-s cm-ph-s--2">
                        <span className="cm-ph-key">
                          <Ic3d name="key-gold" size={64} />
                        </span>
                        <b>{L('كلمة جديدة', 'Nouveau mot de passe')}</b>
                        <span className="cm-ph-dots" dir="ltr">
                          ••••••••
                        </span>
                        <span className="cm-ph-ok">
                          <Tick />
                          {L('مرحبا بيك', 'Bienvenue')}
                        </span>
                      </div>
                    </div>
                    <ol className="cm-key-steps">
                      <li className="is-on">
                        <b>{L('تطلبها', 'Vous la demandez')}</b>
                        <small>{L('من صفحة الدخول، بنمرة تليفونك', 'Depuis la page de connexion, avec votre numéro')}</small>
                        <i className="cm-key-bar"></i>
                      </li>
                      <li>
                        <b>{L('يجيك كود', 'Vous recevez un code')}</b>
                        <small>{L('على إيميلك، ولا يكلّمك واحد من الفريق', 'Par e-mail, ou un membre de l’équipe vous appelle')}</small>
                        <i className="cm-key-bar"></i>
                      </li>
                      <li>
                        <b>{L('تختار كلمة جديدة', 'Vous en choisissez un nouveau')}</b>
                        <small>{L('وتدخل عادي', 'et vous vous connectez')}</small>
                        <i className="cm-key-bar"></i>
                      </li>
                    </ol>
                  </div>
                  <Link className="cm-key-go" href={to('/connexion#reset')}>
                    <span>{L('بدّلها توّا', 'Le changer maintenant')}</span>
                    <ArrowSwap />
                  </Link>
                </article>
              </div>

              {/* أوّل خطوة: بطاقة بتصويرة */}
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
        <CommentRuntime
          status={[
            ['draft', L('مسودّة', 'Brouillon')],
            ['draft', L('مسودّة', 'Brouillon')],
            ['draft', L('مسودّة', 'Brouillon')],
            ['sent', L('تبعث', 'Envoyé')],
            ['study', L('قيد الدراسة', 'À l’étude')],
            ['site', L('الحضيرة خدّامة', 'Chantier en cours')],
            ['done', L('مسلّمة', 'Livrée')],
          ]}
          say={[
            L('فكرة: دار في صفاقس.', 'Une idée : une maison à Sfax.'),
            L('الميزانية محطوطة: نعرفو شنوّة يتعمل توّا.', 'Budget posé : on sait ce qui se fait tout de suite.'),
            L('البلان عندك، ولا المعماري يخدم عليه.', 'Le plan est là, ou l’architecte y travaille.'),
            L('تبعث! الحساب تعمل في اللحظة هاذي.', 'Envoyé ! Le compte est créé à ce moment-là.'),
            L('الفريق يكلّمك ويحضّرلك العرض.', 'L’équipe vous appelle et prépare l’offre.'),
            L('الحضيرة خدّامة: تصاور وتقارير كلّ مرّة.', 'Le chantier avance : photos et rapports au fil des jours.'),
            L('مبروك الدار! المفتاح في يدّك.', 'Félicitations ! Les clés sont à vous.'),
          ]}
        />
      </div>
    </>
  )
}
