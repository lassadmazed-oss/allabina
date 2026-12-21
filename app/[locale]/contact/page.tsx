import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { CitizenLink } from '@/components/HeaderAccount'
import { CopyBtn } from '@/components/ds/bits'
import { Swoosh } from '@/components/ds/legal/LegalDs'
import LegalRuntime from '@/components/ds/legal/LegalRuntime'
import { Ic3d, pick, v } from '@/components/ds/parts'
import { COMPANY, OFFICES, companyPhoneHref, companyPhoneLabel, companyWhatsappHref, officeAddress, officeCities, officeMapHref } from '@/lib/company'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/legal.css'
import '@/styles/ds-b4.css'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/contact', t), title: t.legal.contactTitle }
}

/** بلا علامات العزل (⁦…⁩): النصّ اللي يتنسخ */
const plain = (s: string) => s.replace(/[⁦-⁩]/g, '')
const Arrow = () => (
  <svg className="i" aria-hidden="true">
    <use href={iconHref('arrow')} />
  </svg>
)

/**
 * «اتّصل بنا» = contact.html متاع التصميم (07/12/2026): أربعة طرق (التليفون، واتساب، الإيميل، المكتب) بزرّ «انسخ»،
 * «على شنوّة تحبّ تحكي؟» في أربعة مواضيع توصّل للبلاصة الصحيحة، والمعطيات القانونية (#legal، و#mentions للروابط
 * القديمة). كلّ رقم وعنوان يجي من lib/company.ts (مضمون السجلّ الوطني للمؤسسات): لا اسم الوكيل ولا هاتف السجلّ.
 */
export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const l = t.legal
  const L = pick(locale)
  const fr = locale === 'fr'
  const to = (p: string) => `/${locale}${p}`
  const phone = companyPhoneLabel()
  const address = plain(COMPANY.address[locale])
  const mail = (subject: string) => `mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}`
  const copyAddress = L('انسخ العنوان', 'Copier l’adresse')

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/contact" overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg ct">
          <section className="lg-hero ct-hero" aria-labelledby="lg-title" data-animate>
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container lg-hero-in">
              <p className="pt-chip" data-up>
                <Ic3d name="headset" size={36} eager />
                {L('اتّصل بنا', l.contactTitle)}
              </p>
              <h1 id="lg-title" data-up style={v({ '--d': '.06s' })}>
                {L('احكي معانا،', 'Parlez-nous,')}{' '}
                <span className="pt-gold">
                  {L('نجاوبوك', 'on vous répond')}
                  <Swoosh />
                </span>
              </h1>
              <p className="lg-lead" data-up style={v({ '--d': '.12s' })}>
                {L('سؤال على مشروع، مشكلة في حسابك ولا طلب يخصّ معطياتك: اختار الطريقة اللي تريّحك، وفريق اللّبنة يرجعلك.', 'Une question sur un projet, un souci de compte ou une demande sur vos données : choisissez le moyen qui vous arrange, l’équipe Al Labina vous recontacte.')}
              </p>
              <ul className="ct-ways" data-up style={v({ '--d': '.18s' })}>
                <li id="contact-phone" className="ct-way ct-way--y">
                  <div className="ct-way-top">
                    <span className="ct-way-ic" aria-hidden="true">
                      <Ic3d name="headset" size={64} eager />
                    </span>
                  </div>
                  <div>
                    <small>{L('عيّطلنا', 'Appelez-nous')}</small>
                    <bdi className="ct-way-v" dir="ltr">
                      {phone}
                    </bdi>
                  </div>
                  <div className="ct-way-acts">
                    <a className="ct-go" href={companyPhoneHref()}>
                      {L('عيّط', 'Appeler')}
                      <Arrow />
                    </a>
                    <CopyBtn value={phone} label={L('انسخ الرقم', 'Copier le numéro')} />
                  </div>
                </li>
                <li className="ct-way">
                  <div className="ct-way-top">
                    <span className="ct-way-ic" aria-hidden="true">
                      <Ic3d name="phone" size={64} eager />
                    </span>
                  </div>
                  <div>
                    <small>{L('واتساب', 'WhatsApp')}</small>
                    <bdi className="ct-way-v" dir="ltr">
                      {phone}
                    </bdi>
                  </div>
                  <div className="ct-way-acts">
                    <a className="ct-go" href={companyWhatsappHref(L('السلام، عندي سؤال لفريق اللّبنة.', 'Bonjour, j’ai une question pour l’équipe Al Labina.'))} target="_blank" rel="noopener">
                      {L('ابعث رسالة', 'Envoyer un message')}
                      <Arrow />
                    </a>
                  </div>
                </li>
                <li className="ct-way">
                  <div className="ct-way-top">
                    <span className="ct-way-ic" aria-hidden="true">
                      <Ic3d name="mail" size={64} eager />
                    </span>
                  </div>
                  <div>
                    <small>{L('إيمايل', l.emailLabel)}</small>
                    <bdi className="ct-way-v ct-way-v--mail" dir="ltr">
                      {COMPANY.email}
                    </bdi>
                  </div>
                  <div className="ct-way-acts">
                    <a className="ct-go" href={`mailto:${COMPANY.email}`}>
                      {L('اكتبلنا', l.writeUs)}
                      <Arrow />
                    </a>
                    <CopyBtn value={COMPANY.email} label={L('انسخ الإيمايل', 'Copier l’e-mail')} />
                  </div>
                </li>
                <li className="ct-way">
                  <div className="ct-way-top">
                    <span className="ct-way-ic" aria-hidden="true">
                      <Ic3d name="pin" size={64} eager />
                    </span>
                  </div>
                  <div>
                    <small>{L('مكاتبنا', 'Nos bureaux')}</small>
                    <span className="ct-way-v">{officeCities(locale)}</span>
                    <address>{L('المقرّ الاجتماعي في صفاقس', 'Siège social à Sfax')}</address>
                  </div>
                  <div className="ct-way-acts">
                    <a className="ct-go" href="#bureaux">
                      {L('العناوين', 'Les adresses')}
                      <Arrow />
                    </a>
                  </div>
                </li>
              </ul>
            </div>
          </section>

          {/* المكاتب الثلاثة (08/12/2026، «نزيدوهم في الصفحات الكل»): نفس بطاقات الطرق، بالخريطة و«انسخ» لكلّ عنوان */}
          <section className="ct-offices" id="bureaux" aria-labelledby="ct-offices-t">
            <div className="container">
              <div className="ct-head" data-reveal>
                <h2 id="ct-offices-t">
                  {L('مكاتبنا', 'Nos bureaux,')} <span>{L('في صفاقس، وقريبا في تونس وسوسة', 'à Sfax, et bientôt à Tunis et Sousse')}</span>
                </h2>
                <p>{L('المقرّ الاجتماعي في صفاقس، ومكاتب تونس وسوسة قريبا.', 'Le siège social est à Sfax ; nos bureaux de Tunis et Sousse ouvrent bientôt.')}</p>
              </div>
              <ul className="ct-ways ct-ways--offices" data-reveal>
                {OFFICES.map((o) => (
                  <li key={o.key} id={`bureau-${o.key}`} className="ct-way">
                    <div className="ct-way-top">
                      <span className="ct-way-ic" aria-hidden="true">
                        <Ic3d name="pin" size={64} />
                      </span>
                    </div>
                    <div>
                      <small>{o.seat ? L('المقرّ الاجتماعي', 'Siège social') : o.soon ? L('قريبا', 'Bientôt') : L('مكتب', 'Bureau')}</small>
                      <span className="ct-way-v">{o.city[locale]}</span>
                      {/* «قريبا» (21/12/2026): العنوان والخريطة ما يبانوش حتى يتحلّ المكتب */}
                      <address>{o.soon ? L('المكتب يتحلّ قريبا', 'Le bureau ouvre bientôt') : o.address[locale]}</address>
                    </div>
                    {!o.soon && (
                      <div className="ct-way-acts">
                        <a className="ct-go" href={officeMapHref(o)} target="_blank" rel="noopener">
                          {L('الخريطة', 'La carte')}
                          <Arrow />
                        </a>
                        <CopyBtn value={plain(officeAddress(o, locale))} label={`${copyAddress} — ${o.city[locale]}`} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="ct-topics" aria-labelledby="ct-topics-t">
            <div className="container">
              <div className="ct-head" data-reveal>
                <h2 id="ct-topics-t">
                  {L('على شنوّة', 'De quoi')} <span>{L('تحبّ تحكي؟', 'voulez-vous parler ?')}</span>
                </h2>
                <p>{L('اختار موضوعك، ونوصّلوك ديراكت للبلاصة الصحيحة.', 'Choisissez votre sujet, on vous mène directement au bon endroit.')}</p>
              </div>
              <ul className="ct-topic-list" data-reveal>
                <li className="ct-topic">
                  <Ic3d name="house" size={64} />
                  <h3>{L('عندي مشروع', 'J’ai un projet')}</h3>
                  <p>{L('احسب كلفة دارك قبل كلّ شي، ولا ابعث مطلبك ديراكت وفريقنا يدرسو ويكلّمك.', l.buildBody)}</p>
                  <p className="ct-topic-acts">
                    <Link href={to('/commencer')}>{L('ابدأ مشروعك', t.journey.title)}</Link>
                    {/* باب واحد (21/11/2026): المحاكي بنوعو، كيما «احسب الكلفة» في الصفحة الأولى — موش محاكي بلا نوع */}
                    <Link href={to('/simulateur?kind=construction')}>{L('احسب الكلفة', 'Calculer le coût')}</Link>
                    {/* الحريف يمشي لمطلب جديد، والزائر يسجّل: يتختار في المتصفّح */}
                    <CitizenLink citizenHref={to('/client/demandes/nouvelle')} visitorHref={to('/client/entrer')} className="">
                      {L('أودع مطلبك', 'Déposer ma demande')}
                    </CitizenLink>
                  </p>
                </li>
                <li className="ct-topic">
                  <Ic3d name="key" size={64} />
                  <h3>{L('مشكلة في حسابي', 'Un souci de compte')}</h3>
                  <p>{L('ما تنجمش تدخل، نسيت كلمة السرّ ولا حاجة ما تخدمش كيما لازم؟', 'Impossible de vous connecter, mot de passe oublié ou quelque chose qui ne marche pas ?')}</p>
                  <p className="ct-topic-acts">
                    <a href={mail(L('مشكلة في حسابي', 'Problème avec mon compte'))}>{L('اكتبلنا', l.writeUs)}</a>
                    <Link href={to('/connexion')}>{L('صفحة الدخول', 'Page de connexion')}</Link>
                  </p>
                </li>
                <li className="ct-topic">
                  <Ic3d name="shield" size={64} />
                  <h3>{L('معطياتي الشخصية', 'Mes données personnelles')}</h3>
                  <p>{L('تحبّ تشوف، تصلّح ولا تفسخ معطياتك؟ ابعثلنا من البريد ولا الرقم اللي في حسابك.', 'Consulter, rectifier ou supprimer vos données ? Écrivez-nous depuis l’e-mail ou le numéro de votre compte.')}</p>
                  <p className="ct-topic-acts">
                    <a href={mail(L('طلب يخصّ معطياتي الشخصية', 'Demande concernant mes données personnelles'))}>{L('ابعث طلبك', 'Envoyer ma demande')}</a>
                    <Link href={to('/confidentialite#droits')}>{L('حقوقك', 'Vos droits')}</Link>
                  </p>
                </li>
                <li className="ct-topic">
                  <Ic3d name="handshake" size={64} />
                  <h3>{L('شريك ولا إشهار', 'Partenaire ou publicité')}</h3>
                  <p>{L('عندك شركة، مكتب دراسات ولا منتوج تحبّ توصّلو للّي يبنيو؟', 'Vous avez une entreprise, un bureau d’études ou un produit à faire connaître à ceux qui construisent ?')}</p>
                  <p className="ct-topic-acts">
                    <Link href={to('/fournisseur/inscription')}>{L('سجّل شركتك', 'Inscrire ma société')}</Link>
                    <Link href={to('/publicite')}>{L('أعلن معنا', 'Annoncer chez nous')}</Link>
                  </p>
                </li>
              </ul>
            </div>
          </section>

          <section className="ct-legal" id="legal" aria-labelledby="ct-legal-t">
            {/* الروابط القديمة (#mentions) توصل لنفس البطاقة */}
            <span id="mentions" aria-hidden="true"></span>
            <div className="container">
              <div className="ct-legal-card" data-reveal>
                <div className="ct-legal-intro">
                  <Ic3d name="addressbook" size={64} />
                  <h2 id="ct-legal-t">{L('المعطيات القانونية', l.companyTitle)}</h2>
                  <p>{L('الشركة اللي تدير منصّة اللّبنة، كيما هي مسجّلة.', 'La société qui exploite la plateforme Al Labina, telle qu’elle est enregistrée.')}</p>
                  <p className="ct-legal-links">
                    <Link className="lg-btn lg-btn--line" href={to('/conditions')}>
                      {l.termsTitle}
                    </Link>
                    <Link className="lg-btn lg-btn--line" href={`/${locale}/confidentialite`}>
                      {l.privacyTitle}
                    </Link>
                  </p>
                </div>
                <dl className="ct-dl">
                  <div className="is-wide">
                    <dt>{L('الاسم الاجتماعي', l.legalName)}</dt>
                    <dd>
                      {fr ? (
                        <span>
                          {COMPANY.legalName.fr}
                          <small dir="rtl" lang="ar">
                            {COMPANY.legalName.ar}
                          </small>
                        </span>
                      ) : (
                        <span>
                          {COMPANY.legalName.ar}
                          <small dir="ltr" lang="fr">
                            {COMPANY.legalName.fr}
                          </small>
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{L('الشكل القانوني', l.form)}</dt>
                    <dd>{COMPANY.form[locale]}</dd>
                  </div>
                  <div>
                    <dt>{L('رأس المال', l.capital)}</dt>
                    <dd>
                      <bdi>{formatNumber(COMPANY.capital)}</bdi> {L('دينار', 'dinars')}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {L('المعرّف الوحيد', l.rneShort)} <small>{L('(السجلّ الوطني للمؤسسات)', '(Registre national des entreprises)')}</small>
                    </dt>
                    <dd>
                      <bdi>{COMPANY.rne}</bdi>
                      <CopyBtn value={COMPANY.rne} label={L('انسخ المعرّف الوحيد', 'Copier l’identifiant unique')} />
                    </dd>
                  </div>
                  <div>
                    <dt>{L('النشاط', l.activity)}</dt>
                    <dd>{COMPANY.activity[locale]}</dd>
                  </div>
                  <div className="is-wide">
                    <dt>{L('المقرّ الاجتماعي', l.seat)}</dt>
                    <dd>
                      <span>{COMPANY.address[locale]}</span>
                      <CopyBtn value={address} label={copyAddress} />
                    </dd>
                  </div>
                  <div className="is-wide">
                    <dt>{L('الاستضافة', l.hostingTitle)}</dt>
                    <dd>
                      {fr ? (
                        <span>
                          Site chez <bdi>Vercel</bdi>, base de données et fichiers chez <bdi>Supabase</bdi> (Francfort, Allemagne), e-mail chez <bdi>Hostinger</bdi>.
                        </span>
                      ) : (
                        <span>
                          الموقع عند <bdi>Vercel</bdi>، القاعدة والملفّات عند <bdi>Supabase</bdi> (فرانكفورت، ألمانيا)، والبريد عند <bdi>Hostinger</bdi>.
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        </main>
        <LegalRuntime copied={L('تنسخ', 'Copié')} />
      </div>
    </>
  )
}
