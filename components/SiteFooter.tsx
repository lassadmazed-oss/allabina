import Link from 'next/link'
import LangLinkHere from '@/components/ds/LangLinkHere'
import { BRAND_AR, Ic3d, Ico, pick } from '@/components/ds/parts'
import { COMPANY, OFFICES, companyPhoneHref, companyPhoneLabel, officeCities, officeMapHref } from '@/lib/company'
import { ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import '@/styles/ds/style.css'
import '@/styles/ds-extra.css'
import { iconHref } from '@/components/ds/sprite-url'

/** حسابات اللّبنة كيما في التصميم */
const SOCIAL = {
  facebook: 'https://www.facebook.com/profile.php?id=61596999448685',
  instagram: 'https://www.instagram.com/allabina11/',
  tiktok: 'https://www.tiktok.com/@allabina11',
}

/**
 * أسفل كلّ صفحة عمومية = أسفل التصميم الجديد (06/12/2026، allabina-desing): العلامة والشعار، التليفون والإيمايل
 * بزرّ «انسخ»، المكتب، أربع قوائم، الكلمة الكبيرة «اللّبنة» والضوء الأصفر، وزرّ «ارجع للفوق».
 *
 * زدنا (القطع الناقصة): هويّة الشركة كما في السجلّ الوطني تحت الحقوق — ما يطلبه المتجران.
 */
export default function SiteFooter({ locale, t, cardOpen = false }: { locale: Locale; t: Dict; cardOpen?: boolean }) {
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const other = locale === 'ar' ? 'fr' : 'ar'
  const phone = companyPhoneLabel()
  const copy = L('انسخ', 'Copier')
  const done = L('تنسخ', 'Copié')
  const columns: { title: string; links: { href: string; label: string }[] }[] = [
    {
      title: L('الموقع', 'Le site'),
      links: [
        { href: to('/comment-ca-marche'), label: L('كيف تشتغل', t.site.how) },
        // «الأسئلة المتكرّرة» (Saif 17/12/2026)
        { href: to('/questions'), label: L('الأسئلة المتكرّرة', 'Questions fréquentes') },
        { href: to('/realisations'), label: L('قصص النجاح', t.nav.stories) },
        { href: to('/partenaires'), label: L('الشركاء', t.partners.nav) },
        { href: to('/presentation'), label: L('من نحن', t.site.about) },
        { href: to('/contact'), label: L('اتّصل بنا', t.legal.contactTitle) },
      ],
    },
    {
      title: L('اكتشف', t.app.groupDiscover),
      links: [
        // «كلّ أنواع المشاريع» (08/12/2026): عوض قسم «مشاريعكم» في الصفحة الأولى
        { href: to('/projets'), label: L('أنواع المشاريع', 'Types de projets') },
        // «لبنة بلبنة» في أسفل كلّ صفحة (05/12/2026) — قطعة ناقصة في أسفل التصميم
        { href: to('/brique-par-brique'), label: L('لبنة بلبنة', t.lbina.nav) },
        // «بطاقة اللّبنة» (11/12/2026) — Saif 17/12/2026: مخبّية حتّى يكثرو الشركاء (زرّ في /admin/cartes)
        ...(cardOpen ? [{ href: to('/carte-labina'), label: L('بطاقة اللَّبنة', 'Carte Al Labina') }] : []),
        { href: to('/modeles'), label: L('نماذج', t.site.models) },
        { href: to('/architectes'), label: L('المعماريون', t.nav.architects) },
        { href: to('/methodes'), label: L('طرق البناء', t.app.methods) },
        { href: to('/financement'), label: L('التمويل', t.nav.financing) },
        { href: to('/prix'), label: L('مرصد الأسعار', t.prix.nav) },
      ],
    },
    {
      title: L('للمهنيين', t.app.groupPros),
      links: [
        { href: to('/pro'), label: L('اللّبنة للشركاء', t.proSpace.title) },
        { href: to('/packs'), label: L('الباكات', t.app.packs) },
        { href: to('/professionnels'), label: L('ابعث لنا ما تتقنه', t.app.pros) },
        { href: to('/fournisseur/inscription'), label: L('سجّل شركتك', t.app.registerCompany) },
        { href: to('/publicite'), label: L('أعلن معنا', t.app.advertise) },
        { href: to('/annuaire'), label: L('دليل الشركات', t.annuaire.nav) },
      ],
    },
    {
      title: L('حسابك', 'Votre compte'),
      links: [
        { href: to('/connexion'), label: L('دخول', t.common.login) },
        { href: to('/client/entrer'), label: L('أنشئ حسابك', t.auth.citizenSignup) },
        // صفحة «ثبّت التطبيق» (قطعة ناقصة في أسفل التصميم): من غيرها كانت في الـsitemap برك
        { href: to('/application'), label: t.install.nav },
      ],
    },
  ]

  return (
    <div className="ds ds-chrome ds-foot no-print">
      <footer className="site-footer" id="site-footer">
        <div className="container">
          <div className="ft-top" data-reveal>
            <div className="ft-brand">
              <Link className="brand" href={to('')} aria-label={L('اللّبنة — الصفحة الرئيسية', 'Al Labina — accueil')}>
                <svg className="brand-mark" aria-hidden="true">
                  <use href={iconHref('logo')} />
                </svg>
                <span className="brand-text">
                  <span className="brand-ar">{BRAND_AR}</span>
                  <span className="brand-en">AL LABINA</span>
                </span>
              </Link>
              <p>{L('اللّبنة للبناء والإعمار — مقاولة بناء. نحسبوها قبل ما نبنيوها، ونتابعوها حتى التسليم.', 'Al Labina construction — entreprise de bâtiment. On chiffre avant de construire, et on suit le chantier jusqu’à la remise des clés.')}</p>
              <div className="ft-social">
                <a className="ico-draw" href={SOCIAL.facebook} target="_blank" rel="noopener" aria-label={L('اللّبنة على فيسبوك', 'Al Labina sur Facebook')}>
                  <Ico id="facebook" />
                </a>
                <a className="ico-draw" href={SOCIAL.instagram} target="_blank" rel="noopener" aria-label={L('اللّبنة على إنستغرام', 'Al Labina sur Instagram')}>
                  <Ico id="instagram" />
                </a>
                <a className="ico-draw" href={SOCIAL.tiktok} target="_blank" rel="noopener" aria-label={L('اللّبنة على تيك توك', 'Al Labina sur TikTok')}>
                  <Ico id="tiktok" />
                </a>
              </div>
            </div>
            <div className="ft-contact">
              <div className="fc fc--call">
                <div className="fc-top">
                  <span className="fc-ic">
                    <Ic3d name="phone" size={38} />
                  </span>
                  <span className="fc-acts">
                    <button className="fc-copy" type="button" data-copy={phone} data-done={done} aria-label={L('انسخ النّمرة', 'Copier le numéro')}>
                      <Ico id="copy" className="ico fc-copy-a" />
                      <Ico id="check" className="ico fc-copy-b" />
                      <span aria-live="polite">{copy}</span>
                    </button>
                    <span className="fc-go" aria-hidden="true">
                      <Ico id="arrow" className="i" />
                    </span>
                  </span>
                </div>
                <p className="fc-txt">
                  <small>{L('اتّصل بنا', 'Appelez-nous')}</small>
                  <a className="fc-link" href={companyPhoneHref()} dir="ltr">
                    {phone}
                  </a>
                </p>
              </div>
              <div className="fc fc--mail">
                <span className="fc-ic">
                  <Ic3d name="mail" size={38} />
                </span>
                <p className="fc-txt">
                  <small>{L('ابعثلنا إيمايل', 'Écrivez-nous')}</small>
                  <a className="fc-link" href={`mailto:${COMPANY.email}`} dir="ltr">
                    {COMPANY.email}
                  </a>
                </p>
                <button className="fc-copy" type="button" data-copy={COMPANY.email} data-done={done} aria-label={L('انسخ الإيمايل', 'Copier l’e-mail')}>
                  <Ico id="copy" className="ico fc-copy-a" />
                  <Ico id="check" className="ico fc-copy-b" />
                  <span aria-live="polite">{copy}</span>
                </button>
                <span className="fc-go" aria-hidden="true">
                  <Ico id="arrow" className="i" />
                </span>
              </div>
              <div className="fc fc--office">
                <span className="fc-ic">
                  <Ic3d name="pin" size={38} />
                </span>
                <p className="fc-txt">
                  <small>{L('مكاتبنا', 'Nos bureaux')}</small>
                  <Link className="fc-link" href={to('/contact#bureaux')}>
                    {officeCities(locale)}
                  </Link>
                </p>
                <span className="fc-go" aria-hidden="true">
                  <Ico id="arrow" className="i" />
                </span>
              </div>
            </div>
          </div>
          {/* المكاتب الثلاثة بعناوينهم (08/12/2026، «نزيدوهم في الصفحات الكل»): أسفل كلّ صفحة عمومية */}
          <ul className="ft-offices" aria-label={L('مكاتبنا', 'Nos bureaux')} data-reveal>
            {OFFICES.map((o) => (
              <li key={o.key} className="ft-office">
                <p className="f-title">
                  {o.city[locale]}
                  {o.seat && <span className="ft-office-tag">{L('المقرّ الاجتماعي', 'Siège social')}</span>}
                  {o.soon && <span className="ft-office-tag">{L('قريبا', 'Bientôt')}</span>}
                </p>
                {/* «قريبا» (21/12/2026): بلا عنوان وبلا خريطة حتى يتحلّ المكتب */}
                {!o.soon && (
                  <>
                    <address>{o.address[locale]}</address>
                    <a href={officeMapHref(o)} target="_blank" rel="noopener">
                      {L('شوف على الخريطة', 'Voir sur la carte')}
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
          <div className="ft-links" data-reveal>
            {columns.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <p className="f-title">{col.title}</p>
                <ul>
                  {col.links.map((x) => (
                    <li key={x.href}>
                      <Link href={x.href}>{x.label}</Link>
                    </li>
                  ))}
                  {/* اللغة الأخرى (التصميم): نفس الصفحة، بالاختيارات — LangLink */}
                  {col === columns[columns.length - 1] && (
                    <li>
                      <LangLinkHere locale={locale} other={other}>
                        {t.common.otherLang}
                      </LangLinkHere>
                    </li>
                  )}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        {/* the giant «اللَّبنة» wordmark under the links is gone (owner, 08/12/2026: «remove this from the footer») */}
        <div className="container ft-bottom">
          <p>
            © <span data-year>{ltr(String(new Date().getFullYear()))}</span> {COMPANY.legalName[locale]}
            {/* هويّة الشركة كما في السجلّ الوطني (ما يطلبه المتجران) */}
            <span className="ft-id">
              {' · '}
              {COMPANY.form[locale]} · {t.legal.rneShort} <bdi>{COMPANY.rne}</bdi>
            </span>
          </p>
          <nav className="ft-legal" aria-label={L('قانوني', 'Mentions légales')}>
            <Link href={to('/conditions')}>{L('شروط الاستخدام', t.legal.termsTitle)}</Link>
            <Link href={to('/confidentialite')}>{L('سياسة الخصوصية', t.legal.privacyTitle)}</Link>
          </nav>
        </div>
      </footer>
      <button className="to-top" type="button" aria-label={L('ارجع للفوق', 'Revenir en haut')}>
        <Ico id="arrow-up" className="i" />
      </button>
    </div>
  )
}
