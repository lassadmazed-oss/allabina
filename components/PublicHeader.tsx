import Link from 'next/link'
import BannerStrip from '@/components/BannerStrip'
import { AccountLoader, HeaderBack } from '@/components/HeaderAccount'
import LangLink from '@/components/LangLink'
import DsRuntime from '@/components/ds/DsRuntime'
import { DsBasket, DsLogin, DsMenuAccount, DsVisitorOnly } from '@/components/ds/DsAccount'
import { BRAND_AR, DsSpriteDefs, Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { BANNER_STRIP_VISIBLE } from '@/lib/ads'
import type { Session } from '@/lib/auth'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { readHeaderAccount } from '@/lib/header-account'
import type { Dict, Locale } from '@/lib/i18n'
import '@/styles/ds/style.css'
import '@/styles/ds-extra.css'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * رأس الصفحات العمومية = رأس التصميم الجديد (06/12/2026، مستودع allabina-desing، index.html): نفس الوسوم ونفس
 * الأقسام — العلامة، الروابط الأربعة و«اكتشف»، التليفون، FR، «دخول»، «ابدأ مشروعك» والقائمة اللي تتحلّ دائرة
 * على الهاتف. الحركات من lib/ds/runtime.ts (DsRuntime).
 *
 * القطع اللي ما فماش في التصميم وتلزم الموقع، بنفس شكلو (components/ds/DsAccount.tsx، styles/ds-extra.css):
 * سهم الرجوع (ديما ثمّ فلاش يرجّعني، 24/11/2026)، السلّة بعددها، اسم صاحب الحساب ورابط فضائه عوض «دخول»،
 * والخروج في القائمة. اللغة الأخرى تقعد في نفس الصفحة (LangLink).
 *
 * الحساب (الصفحات العمومية المخبّية، 04/12/2026): الصفحة اللي تعرف الجلسة تعطيها (`session`، حتّى null للزائر)
 * والرأس يترسم كامل في الخادم. الصفحة المخبّية ما تعطيهاش: الحساب يجي في المتصفّح (components/HeaderAccount.tsx).
 *
 * `overlay`: الصفحة المنقولة من التصميم تبدا تحت الرأس الطافي (كيما التصميم). الصفحات الأخرى ياخذو بلاصة الرأس،
 * والرأس غامق فوقهم (`solid`، التصميم: body.hdr-solid في الصفحات الفاتحة).
 */
export default async function PublicHeader({
  locale,
  t,
  session,
  path = '',
  overlay = false,
  solid = !overlay,
}: {
  locale: Locale
  t: Dict
  /** undefined: صفحة مخبّية، الحساب يجي في المتصفّح */
  session?: Session | null
  /** مسار الصفحة بعد اللغة («/simulateur») — للتبديل إلى اللغة الأخرى */
  path?: string
  overlay?: boolean
  /** الرأس الغامق (التصميم: body.hdr-solid) — الصفحات الفاتحة من فوق */
  solid?: boolean
}) {
  const other = locale === 'ar' ? 'fr' : 'ar'
  const L = pick(locale)
  const initial = session === undefined ? undefined : await readHeaderAccount(session, locale)
  const to = (p: string) => `/${locale}${p}`
  const home = L('اللّبنة — الصفحة الرئيسية', 'Al Labina — accueil')
  const phone = companyPhoneLabel()

  // «اكتشف»: نفس الترتيب ونفس الأيقونات اللي في التصميم
  const discover: { href: string; label: string; icon: string }[] = [
    // Saif 17/12/2026: «فالوريزيو… الحاسبة» — أوّل حاجة في القائمة
    { href: to('/simulateur?kind=construction'), label: L('أحسب داري', 'Calculer ma maison'), icon: 'calculator' },
    // سيف 22/12/2026: «أكثر حاجة نركزوا عليها … تبني بالتقسيط»
    { href: to('/taqsit'), label: L('ابني بالتقسيط', 'Par mensualités'), icon: 'coins' },
    { href: to('/modeles'), label: L('نماذج', t.site.models), icon: 'blueprint' },
    { href: to('/architectes'), label: L('المعماريون', t.nav.architects), icon: 'compass' },
    { href: to('/methodes'), label: L('طرق البناء', t.app.methods), icon: 'toolbox' },
    { href: to('/financement'), label: L('التمويل', t.nav.financing), icon: 'wallet' },
    { href: to('/etapes'), label: L('مراحل البناء', t.etapes.nav), icon: 'roadmap' },
    { href: to('/brique-par-brique'), label: L('لبنة بلبنة', t.lbina.nav), icon: 'bricks' },
    { href: to('/prix'), label: L('مرصد الأسعار', t.prix.nav), icon: 'pricetag' },
    { href: to('/annuaire'), label: L('دليل الشركات', t.annuaire.nav), icon: 'addressbook' },
    // «شوف الباكات» في بلايص أكثر (Saif 10/12/2026): الشركات تلقاها من القائمة
    { href: to('/packs'), label: L('باكات الشركات', 'Packs entreprises'), icon: 'coins' },
    // «الأسئلة المتكرّرة» (Saif 17/12/2026)
    { href: to('/questions'), label: L('الأسئلة المتكرّرة', 'Questions fréquentes'), icon: 'magnifier' },
  ]
  // القائمة على الهاتف: الستّة متاع التصميم
  const menu: { href: string; label: string; icon: string }[] = [
    { href: to('/simulateur?kind=construction'), label: L('أحسب داري', 'Calculer ma maison'), icon: 'calculator' },
    { href: to('/taqsit'), label: L('ابني بالتقسيط', 'Par mensualités'), icon: 'coins' },
    { href: to('/partenaires'), label: L('الشركاء', t.partners.nav), icon: 'handshake' },
    { href: to('/realisations'), label: L('قصص النجاح', t.nav.stories), icon: 'trophy' },
    { href: to('/comment-ca-marche'), label: L('كيف تشتغل', t.site.how), icon: 'roadmap' },
    { href: to('/presentation'), label: L('من نحن', t.site.about), icon: 'team' },
    { href: to('/modeles'), label: L('نماذج', t.site.models), icon: 'blueprint' },
    { href: to('/prix'), label: L('مرصد الأسعار', t.prix.nav), icon: 'pricetag' },
    { href: to('/packs'), label: L('باكات الشركات', 'Packs entreprises'), icon: 'coins' },
  ]

  return (
    <>
      <div className={`ds ds-chrome${overlay ? '' : ' ds-chrome--push'}`}>
        {/* الأيقونات من /ds/sprite.svg (iconHref)؛ هنا كان حيط الياجور اللي تستعملو الصفحة */}
        <DsSpriteDefs />
        {/* الوصول (04/12/2026، الأوديت المشكل 9): أوّل زرّ في الصفحة يقفز على القائمة للمحتوى — يبان كان بالكلافيي */}
        <a className="skip-link" href="#contenu">
          {t.common.skip}
        </a>
        <header className={`site-header${solid ? ' hdr-solid' : ''}`} id="top">
          <div className="container">
            <div className="nav">
              {/* «ديما ثمّ فلاش يرجّعني» (24/11/2026): في كلّ صفحة ما عدا الأولى */}
              <HeaderBack initial={initial} label={t.common.back} className="nav-back" />
              <Link className="brand" href={to('')} aria-label={home}>
                <svg className="brand-mark" aria-hidden="true">
                  <use href={iconHref('logo')} />
                </svg>
                <span className="brand-text">
                  <span className="brand-ar">{BRAND_AR}</span>
                  <span className="brand-en">AL LABINA</span>
                </span>
              </Link>
              <nav className="nav-links" aria-label={L('القائمة الرئيسية', 'Menu principal')}>
                <span className="nav-pill" aria-hidden="true"></span>
                <Link href={to('/partenaires')}>{L('الشركاء', t.partners.nav)}</Link>
                <Link href={to('/realisations')}>{L('قصص النجاح', t.nav.stories)}</Link>
                <Link href={to('/comment-ca-marche')}>{L('كيف تشتغل', t.site.how)}</Link>
                <Link href={to('/presentation')}>{L('من نحن', t.site.about)}</Link>
                <div className="dd">
                  <button className="dd-btn" type="button" aria-expanded="false" aria-controls="dd-discover">
                    {L('اكتشف', t.app.groupDiscover)}{' '}
                    <svg className="chev" aria-hidden="true">
                      <use href={iconHref('chev')} />
                    </svg>
                  </button>
                  <div className="dd-panel" id="dd-discover">
                    <div className="dd-grid">
                      {discover.map((item, k) => (
                        <Link key={item.href} className="dd-link" href={item.href} style={v({ '--k': k })}>
                          <span className="dd-ic">
                            <Ic3d name={item.icon} size={35} />
                          </span>
                          {item.label}
                        </Link>
                      ))}
                    </div>
                    <Link className="dd-feature" href={`${to('/brique-par-brique')}#pocket`} style={v({ '--k': 8 })}>
                      <span className="dd-f-ic">
                        <Ic3d name="bricks" size={43} />
                      </span>
                      <span className="dd-f-k">{L('برنامج «لبنة بلبنة»', 'Programme « Brique par brique »')}</span>
                      <span className="dd-f-t">{L('ما عادش تستنى 180 مليون باش تبدأ دارك!', 'Plus besoin d’attendre 180 000 DT pour lancer votre maison !')}</span>
                      <span className="dd-f-go">
                        {L('جرّب حاسبة «حسب جيبك»', 'Essayez le calcul « selon votre budget »')} <Ico id="arrow" className="i" />
                      </span>
                    </Link>
                  </div>
                </div>
              </nav>
              <div className="nav-actions">
                <div className="nav-util">
                  <a className="nu-item nu-phone" href={companyPhoneHref()} aria-label={`${t.app.callUs} ${phone}`}>
                    <span className="nu-ring">
                      <Ic3d name="phone" size={22} eager />
                    </span>
                    <span className="nu-num" dir="ltr">
                      {phone}
                    </span>
                  </a>
                  <DsBasket locale={locale} initial={initial} label={t.nav.basket} />
                  <LangLink href={`/${other}${path}`} other={other} className="nu-item nu-lang">
                    {other === 'fr' ? 'FR' : 'عربي'}
                  </LangLink>
                  <DsLogin
                    initial={initial}
                    className="nu-item nu-login"
                    visitor={
                      <Link className="nu-item nu-login" href={to('/connexion')}>
                        <span className="nu-av">
                          <Ic3d name="avatar" size={22} eager />
                        </span>
                        <span>{L('دخول', t.common.login)}</span>
                      </Link>
                    }
                  />
                </div>
                {/* السلّة في التليفون (تحت 1100px الكبسولة تتخبّى): بعددها حذا «ابدأ مشروعك» — قطعة ناقصة في رأس التصميم */}
                <DsBasket locale={locale} initial={initial} label={t.nav.basket} className="ds-basket-phone" />
                {/* اللغة في التليفون (صاحب المشروع 09/12/2026: «زرّ اللغة لازم يبان في رأس التليفون»): تحت 1100px الكبسولة تتخبّى واللغة معاها */}
                <LangLink href={`/${other}${path}`} other={other} className="ds-lang-phone">
                  {other === 'fr' ? 'FR' : 'عربي'}
                </LangLink>
                <Link className="nav-cta magnetic" href={to('/commencer/maison')}>
                  <span>{L('ابدأ مشروعك', t.journey.title)}</span>
                  <span className="arrow-swap" aria-hidden="true">
                    <Ico id="arrow" className="i" />
                    <Ico id="arrow" className="i" />
                  </span>
                </Link>
                <button
                  className="nav-toggle"
                  type="button"
                  aria-expanded="false"
                  aria-controls="mobile-menu"
                  aria-label={L('حلّ القائمة', 'Ouvrir le menu')}
                  data-open-label={L('حلّ القائمة', 'Ouvrir le menu')}
                  data-close-label={L('سكّر القائمة', 'Fermer le menu')}
                >
                  <svg aria-hidden="true">
                    <use href={iconHref('menu')} />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </header>
        <div className="mobile-menu" id="mobile-menu">
          <nav className="mm-links" aria-label={L('القائمة', 'Menu')}>
            {menu.map((item, k) => (
              <Link key={item.href} href={item.href} style={v({ '--k': k })}>
                <span className="mm-ic">
                  {/* V4 (07/12/2026، صورة صاحب المشروع): تتحمّل مع الصفحة، موش «lazy» داخل القائمة المسكّرة */}
                  <Ic3d name={item.icon} size={40} eager />
                </span>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mm-actions">
            <Link className="btn btn-primary" href={to('/commencer/maison')}>
              {L('ابدأ مشروعك', t.journey.title)}
            </Link>
            <DsMenuAccount
              locale={locale}
              initial={initial}
              mySpace={t.app.mySpace}
              logoutLabel={t.common.logout}
              visitor={
                <Link className="btn btn-ghost" href={to('/connexion')}>
                  {L('دخول', t.common.login)}
                </Link>
              }
            />
          </div>
          <div className="mm-meta">
            <DsVisitorOnly initial={initial}>
              <Link href={to('/client/entrer')}>
                <span className="mm-dot">
                  <Ic3d name="avatar" size={24} eager />
                </span>
                {L('أنشئ حسابك', t.auth.citizenSignup)}
              </Link>
            </DsVisitorOnly>
            <LangLink href={`/${other}${path}`} other={other}>
              <span className="mm-dot">
                <Ic3d name="globe" size={24} eager />
              </span>
              {t.common.otherLang}
            </LangLink>
            <a href={companyPhoneHref()}>
              <span className="mm-dot">
                <Ic3d name="phone" size={24} eager />
              </span>
              <span dir="ltr">{phone}</span>
            </a>
          </div>
        </div>
        {/* «الورقة» تتحلّ هنا، داخل جذر التصميم (lib/ds/runtime.ts) */}
        <div className="ds-sheet-host" />
        <DsRuntime />
      </div>

      {/* «بانيير إشهاري … نحّيوه، ماهوش حلو» (24/11/2026): مخبّى بمفتاحه، لا يُمحى */}
      {BANNER_STRIP_VISIBLE && <BannerStrip locale={locale} t={t} invite={path === '' || path === '/partenaires' || path === '/packs' || path === '/publicite'} />}
      <AccountLoader locale={locale} initial={initial} />
      {/* هدف «انتقل إلى المحتوى» */}
      <span id="contenu" className="block scroll-mt-24" />
    </>
  )
}
