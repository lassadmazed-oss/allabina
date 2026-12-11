import type { Metadata } from 'next'
import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel, companyWhatsappHref } from '@/lib/company'
import { arCount } from '@/lib/format'
import { sizedFile } from '@/lib/file-image'
import { partnerIn } from '@/lib/french-text'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { publicDirectory, publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/financement.css'
import '@/styles/ds-b3.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/financement', t), title: t.bank.title }
}

/** بلايص اللوحة: ثلاثة على الأقلّ كيما التصميم (البنوك الشريكة، وبعدها البلايص الفارغة) */
const SEATS = 3

/**
 * «التمويل» = financement.html متاع التصميم الجديد (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): الواجهة بلوحة
 * البنوك الشريكة، «كي يوصل البنك، هكّا باش تمشي»، و«انت بنك؟».
 *
 * البنك شريكٌ كغيره (19/11/2026): يظهر متى كان حسابه مفعَّلاً وله باك جارٍ، وطلب التمويل يُكتب في صفحته ويصله في
 * فضائه. اللَّبنة تربط فقط. المربوط بالقاعدة: البنوك من الدليل (publicDirectory('banque'))، عددها في اللوحة، وكلّ بنك
 * يقعد في بلاصة من بلايص اللوحة بشعارو واسمو وولايتو، والضغطة توصّل لصفحتو وطلبو (#contact). التصميم مرسوم وحتّى بنك ما
 * مضى: الكلام هذاك يقعد كيما هو كي البنوك صفر، ويتبدّل كي يوصل أوّل بنك.
 */
export default async function FinancingPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const b = t.bank
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const [rows, governorates] = await Promise.all([publicDirectory('banque', undefined, undefined), publicGovernorates()])
  const banks = rows.map((x) => partnerIn(locale, x))
  const has = banks.length > 0
  const empty = Math.max(0, SEATS - banks.length)
  const zone = (code: string | null) => {
    const name = nameOf(locale, governorates.find((g) => g.code === code))
    return name === '—' ? null : name
  }
  const arrow = (cls: string) => (
    <span className={cls} aria-hidden="true">
      <Ico id="arrow" className="i" />
    </span>
  )
  const notify = companyWhatsappHref(L('السلام، نحبّ تعلّموني كي يدخل أوّل بنك شريك للتمويل في اللّبنة.', 'Bonjour, prévenez-moi quand la première banque partenaire arrive sur Al Labina.'))

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/financement" overlay solid />
      <div className="ds ds-c-financement">
        <main id="main" className="fn">
          <section className="fn-hero" aria-labelledby="fn-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container fn-hero-in">
              <div className="fn-hero-txt">
                <p className="pt-chip" data-up>
                  <Ic3d name="wallet" size={36} eager />
                  {L('التمويل', 'Financement')}
                </p>
                <h1 id="fn-title" data-up style={v({ '--d': '.06s' })}>
                  {L('قرض دارك، ', 'Le crédit de votre maison, ')}
                  <span className="pt-gold">
                    {L('من غير تنقّل', 'sans vous déplacer')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                </h1>
                <p className="fn-lead" data-up style={v({ '--d': '.12s' })}>
                  {has
                    ? b.lede
                    : L(
                        'التمويل مع البنوك في الطريق. أوّل ما يمضي معانا بنك شريك، تلقاه هنا وتبعثلو طلبك من غادي، من غير ما تمشي للفرع.',
                        'Le financement avec les banques arrive. Dès qu’une banque partenaire signe avec nous, vous la trouverez ici et lui enverrez votre demande, sans passer à l’agence.',
                      )}
                </p>
                <p className={`fn-status${has ? ' fn-status--on' : ''}`} data-up style={v({ '--d': '.16s' })}>
                  <span className="fn-dot" aria-hidden="true" />
                  {has ? (
                    <>
                      <b>{banks.length === 1 ? L('بنك شريك واحد', 'Une banque partenaire') : L(`${banks.length} ${arCount(banks.length, 'بنك شريك', 'بنوك شريكة')}`, `${banks.length} banques partenaires`)}</b>
                      <span>{L('اطلب توّا', 'Demandez')}</span>
                    </>
                  ) : (
                    <>
                      <b>{L('حتّى بنك شريك للتوّ', 'Aucune banque partenaire pour l’instant')}</b>
                      <span>{L('قريبا', 'Bientôt')}</span>
                    </>
                  )}
                </p>
                <div className="fn-cta" data-up style={v({ '--d': '.22s' })}>
                  {has ? (
                    <a className="fn-btn fn-btn--dark" href="#banks">
                      <span>{L('اختار بنكك', 'Choisissez votre banque')}</span>
                      {arrow('fn-btn-ar')}
                    </a>
                  ) : (
                    <a className="fn-btn fn-btn--dark" href={notify} target="_blank" rel="noopener noreferrer">
                      <span>{L('علّمني كي يوصل', 'Prévenez-moi')}</span>
                      {arrow('fn-btn-ar')}
                    </a>
                  )}
                  <Link className="fn-btn fn-btn--line" href={to('/simulateur?kind=construction')}>
                    <Ic3d name="calculator" size={38} eager />
                    <span>{L('احسب قدّاش تلزمك', 'Calculez votre besoin')}</span>
                  </Link>
                </div>
              </div>
              {/* لوحة البنوك الشريكة: البنوك في بلايصها، والفارغة تستنّى (الأولى تضوي) */}
              <div className="fn-board" id="banks" data-up style={v({ '--d': '.16s' })}>
                <span className="fn-board-art" aria-hidden="true">
                  <Ic3d name="wallet" size={117} eager className="ic3d fn-art-a" />
                  <Ic3d name="coins" size={117} eager className="ic3d fn-art-b" />
                </span>
                <p className="fn-board-k">{L('البنوك الشريكة', 'Les banques partenaires')}</p>
                <p className="fn-board-n">
                  <b>{banks.length}</b>
                  <span>{has ? L('اليوم', 'aujourd’hui') : L('للتوّ', 'pour l’instant')}</span>
                </p>
                <ul className="fn-slots" aria-label={has ? L('البنوك الشريكة', 'Les banques partenaires') : L('بلايص البنوك الشريكة، فارغة للتوّ', 'Places des banques partenaires, encore vides')}>
                  {banks.map((x) => {
                    const logo = x.logo_media_id ? sizedFile(`/api/files/partner/${x.logo_media_id}`, 160) : null
                    const where = zone(x.governorate_code)
                    return (
                      <li key={x.supplier_id} className={`fn-slot fn-slot--bank${x.featured ? ' is-featured' : ''}`}>
                        <Link className="fn-bank" href={to(`/partenaires/${partnerSlug(x.ref)}#contact`)}>
                          <span className="fn-slot-logo" aria-hidden="true">
                            {/* eslint-disable-next-line @next/next/no-img-element -- الشعار يتقرا من /api/files بعد فحص الظهور */}
                            {logo ? <img src={logo} alt="" width={44} height={44} loading="lazy" decoding="async" /> : <Ic3d name="coins" size={44} />}
                          </span>
                          <span className="fn-bank-t">
                            <b>
                              <bdi>{x.company_name}</bdi>
                            </b>
                            {(where || x.presentation) && <small>{[where, x.presentation].filter(Boolean).join(' · ')}</small>}
                          </span>
                          <em>
                            {b.see} <Ico id="arrow" className="i" />
                          </em>
                        </Link>
                      </li>
                    )
                  })}
                  {Array.from({ length: empty }, (_, i) => (
                    <li key={`seat-${i}`} className={`fn-slot${i === 0 ? ' fn-slot--next' : ''}`}>
                      <span className="fn-slot-logo" aria-hidden="true" />
                      <span className="fn-slot-lines" aria-hidden="true">
                        <i />
                        <i />
                      </span>
                      <em>{i === 0 ? (has ? L('البنك الجاي: بلاصتو هنا', 'La prochaine banque : sa place est ici') : L('البنك الأوّل: بلاصتو هنا', 'La première banque : sa place est ici')) : L('قريبا', 'Bientôt')}</em>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="fn-how" aria-labelledby="fn-how-title">
            <div className="container">
              <h2 id="fn-how-title" className="fn-h2" data-reveal>
                {has ? L('اختار البنك، ', 'Choisissez la banque, ') : L('كي يوصل البنك، ', 'Quand la banque arrive, ')}
                <span>{has ? L('وهكّا تمشي', 'et voici la suite') : L('هكّا باش تمشي', 'voici comment ça se passe')}</span>
              </h2>
              <ol className="fn-steps">
                <li data-reveal>
                  <span className="fn-step-ic">
                    <Ic3d name="handshake" size={50} />
                  </span>
                  <b>{L('تختار البنك', 'Vous choisissez la banque')}</b>
                  <span>{L('البنوك الشريكة تلقاها في الصفحة هذي، بلاصة وحدة.', 'Les banques partenaires sont sur cette page, au même endroit.')}</span>
                </li>
                <li data-reveal style={v({ '--d': '.06s' })}>
                  <span className="fn-step-ic">
                    <Ic3d name="laptop" size={50} />
                  </span>
                  <b>{L('تبعث طلبك من هنا', 'Vous envoyez votre demande d’ici')}</b>
                  <span>{L('من المنصّة، من غير ما تتنقّل ولا تستنّى في الصفّ.', 'Depuis la plateforme, sans vous déplacer ni faire la queue.')}</span>
                </li>
                <li data-reveal style={v({ '--d': '.12s' })}>
                  <span className="fn-step-ic">
                    <Ic3d name="key" size={50} />
                  </span>
                  <b>{L('البنك يقرّر', 'La banque décide')}</b>
                  <span>{L('يدرس طلبك ويجاوبك بشروطو.', 'Elle étudie votre demande et vous répond avec ses conditions.')}</span>
                </li>
              </ol>
              <p className="fn-note" data-reveal>
                <span className="fn-note-ic">
                  <Ic3d name="shield" size={46} />
                </span>
                <span>
                  <b>{L('اللّبنة تربطك بالبنك برك.', 'Al Labina vous met en relation avec la banque, c’est tout.')}</b>{' '}
                  {L('شروط القرض وقرار المنح عند البنك وحدو.', 'Les conditions du crédit et la décision d’octroi relèvent de la banque seule.')}
                </span>
              </p>
            </div>
          </section>

          <section className="fn-pro" aria-labelledby="fn-pro-title">
            <div className="container">
              <div className="fn-pro-card" data-reveal>
                <span className="fn-pro-ic" aria-hidden="true">
                  <Ic3d name="coins" size={80} />
                </span>
                <div className="fn-pro-txt">
                  <h2 id="fn-pro-title">{L('انت بنك؟ خوذ بلاصتك', 'Vous êtes une banque ? Prenez votre place')}</h2>
                  <p>{L('طلبات التمويل متاع الناس اللي تبني توصلك من المنصّة لفضائك.', 'Les demandes de financement de ceux qui construisent vous parviennent de la plateforme, dans votre espace.')}</p>
                </div>
                <div className="fn-pro-acts">
                  <Link className="fn-btn fn-btn--yellow magnetic" href={to('/packs')}>
                    <span>{L('شوف الباكات', 'Voir les packs')}</span>
                    {arrow('fn-btn-ar')}
                  </Link>
                  <a className="fn-btn fn-btn--ghost" href={companyPhoneHref()}>
                    <span>{L('كلّمنا', 'Appelez-nous')}</span>
                    <bdi dir="ltr">{companyPhoneLabel()}</bdi>
                  </a>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
