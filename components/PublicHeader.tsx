import Link from 'next/link'
import { Sheet, SheetButton, type Tab } from '@/components/AppNav'
import BannerStrip from '@/components/BannerStrip'
import { BrandMark } from '@/components/Brand'
import { AccountLoader, HeaderBack, HeaderBasket, HeaderTabBar, HeaderUser, SheetUser } from '@/components/HeaderAccount'
import Icon, { type IconName } from '@/components/Icon'
import LangLink from '@/components/LangLink'
import { BANNER_STRIP_VISIBLE } from '@/lib/ads'
import type { Session } from '@/lib/auth'
import { readHeaderAccount } from '@/lib/header-account'
import type { Dict, Locale } from '@/lib/i18n'
import { btnGhost, btnPrimary } from '@/components/ui'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'

/** ورقة القائمة على الهاتف */
export const PUBLIC_MENU = 'app-menu'

/**
 * رأس الصفحات العمومية (§12.1): العلامة، «ابدأ مشروعك»، اللغة الأخرى، والدخول —
 * أو اسم صاحب الحساب ورابط فضائه إن كان داخلاً.
 *
 * على الهاتف واللوحة (19/11/2026، «كتيبة برشا وماهيش منظّمة … نحبّوها تتقبل عند المتاجر»): شكل
 * تطبيق — رأس قصير ثابت (العلامة، السلّة، اللغة، القائمة)، شريط أبواب من تحت، والباقي في ورقة
 * مرتَّبة بالأيقونات. على الحاسوب القائمة العادية كما كانت.
 *
 * الحساب (الصفحات العمومية المخبّية، 04/12/2026): الصفحة اللي تعرف الجلسة تعطيها (`session`، حتّى null للزائر)
 * والرأس يترسم كامل في الخادم كيف قبل. الصفحة المخبّية ما تعطيهاش: الرأس يترسم كيف الزائر، والاسم والسلّة
 * والفضاء يجيو في المتصفّح (components/HeaderAccount.tsx).
 */
export default async function PublicHeader({
  locale,
  t,
  session,
  path = '',
}: {
  locale: Locale
  t: Dict
  /** undefined: صفحة مخبّية، الحساب يجي في المتصفّح */
  session?: Session | null
  /** مسار الصفحة بعد اللغة («/simulateur») — للتبديل إلى اللغة الأخرى */
  path?: string
}) {
  const other = locale === 'ar' ? 'fr' : 'ar'
  const a = t.app
  // «كلّ ما يختارو يمشيلو للباني نتاعو»: السلّة ظاهرة للحريف في كلّ صفحة، بعدد قطعها، والزائر كذلك — الاسم والسلّة
  // من الخادم كي الصفحة تعرف الجلسة، وإلّا من المتصفّح (lib/header-account.ts)
  const initial = session === undefined ? undefined : await readHeaderAccount(session, locale)
  const to = (p: string) => `/${locale}${p}`

  // الأبواب: ما يفعله الزائر أكثر. الباب الأخير فضاؤه إن دخل، وإلّا الدخول (HeaderTabBar).
  // مسار واحد (21/11/2026): «مشروعك» باب واحد — الكلفة والاختيارات خطوتان داخله، فيبقى معلَّماً فيهما
  const tabs: Tab[] = [
    { href: to(''), label: a.tabHome, icon: 'home', exact: true },
    { href: to('/commencer'), label: a.tabStart, icon: 'helmet', also: [to('/simulateur'), to('/choix')] },
    { href: to('/modeles'), label: a.tabModels, icon: 'plan' },
  ]

  // الورقة: كلّ الصفحات، في ثلاث مجموعات. القائمة خمسة أبواب (التقرير الخارجي؛ سيف، 29/11/2026): ابدأ مشروعك، الشركاء
  // (الكاتالوج: «الكاتالوج يبقى ظاهر في القائمة»)، قصص النجاح، كيف تشتغل، من نحن — والباقي في «اكتشف»: ظاهر، موش مخبّى
  const groups: { title: string; links: { href: string; label: string; icon: IconName }[] }[] = [
    {
      title: a.groupBuild,
      links: [
        { href: to('/commencer'), label: t.journey.title, icon: 'home' },
        { href: to('/partenaires'), label: t.partners.nav, icon: 'store' },
        { href: to('/realisations'), label: t.nav.stories, icon: 'star' },
        { href: to('/comment-ca-marche'), label: t.site.how, icon: 'help' },
        { href: to('/presentation'), label: t.site.about, icon: 'info' },
      ],
    },
    {
      title: a.groupDiscover,
      links: [
        { href: to('/modeles'), label: t.site.models, icon: 'plan' },
        { href: to('/architectes'), label: t.nav.architects, icon: 'architect' },
        { href: to('/methodes'), label: a.methods, icon: 'bricks' },
        { href: to('/financement'), label: t.nav.financing, icon: 'bank' },
        // الحاسبة الذكية (05/12/2026): المراحل، مرصد الأسعار ودليل الشركات
        { href: to('/etapes'), label: t.etapes.nav, icon: 'route' },
        // برنامج «لبنة بلبنة» (05/12/2026): الدار على 20 مرحلة حسب الجيب
        { href: to('/brique-par-brique'), label: t.lbina.nav, icon: 'layers' },
        { href: to('/prix'), label: t.prix.nav, icon: 'tag' },
        { href: to('/annuaire'), label: t.annuaire.nav, icon: 'building' },
        { href: to('/contact'), label: t.legal.contactTitle, icon: 'mail' },
        { href: to('/confidentialite'), label: t.legal.privacyTitle, icon: 'shield' },
        { href: to('/conditions'), label: t.legal.termsTitle, icon: 'file' },
        // «ثبّت التطبيق» (25/11/2026): أندرويد وآيفون
        { href: to('/application'), label: t.install.nav, icon: 'phone' },
      ],
    },
    {
      title: a.groupPros,
      links: [
        { href: to('/pro'), label: t.proSpace.title, icon: 'store' },
        { href: to('/packs'), label: a.packs, icon: 'box' },
        { href: to('/fournisseur/inscription'), label: a.registerCompany, icon: 'building' },
        { href: to('/professionnels'), label: a.pros, icon: 'briefcase' },
        { href: to('/publicite'), label: a.advertise, icon: 'megaphone' },
      ],
    },
  ]

  const link = 'shrink-0 whitespace-nowrap text-sm font-semibold text-brand underline-offset-4 hover:underline'
  const barButton = 'grid size-11 cursor-pointer place-items-center rounded-full text-brand hover:bg-surface-2'

  return (
    <>
      {/* الوصول (04/12/2026، الأوديت المشكل 9): أوّل زرّ في الصفحة يقفز على القائمة للمحتوى — يبان كان بالكلافيي */}
      <a href="#contenu" className="skip-link">
        {t.common.skip}
      </a>
      <header className="app-bar sticky top-0 z-30 border-b border-line bg-surface lg:static">
        {/* الهاتف واللوحة: رأس تطبيق */}
        <div className="flex h-14 items-center justify-between gap-2 ps-4 pe-2 lg:hidden">
          {/* «ديما ثمّ فلاش يرجّعني» (24/11/2026): أوّل ما في الرأس، في كلّ صفحة ما عدا الأولى */}
          <div className="flex min-w-0 items-center">
            <HeaderBack initial={initial} label={t.common.back} className={`-ms-2.5 shrink-0 ${barButton}`} />
            <Link href={to('')} className="flex min-h-11 min-w-0 items-center gap-2">
              <BrandMark className="h-8 w-auto" />
              {/* الهويّة الصفراء (05/12/2026): الاسم بالعربي وتحتو AL LABINA، كيما اللوحة */}
              <span className="brand-word min-w-0">
                <span className="display block truncate text-xl font-extrabold text-brand">{t.brand}</span>
                {locale === 'ar' && <span className="brand-latin">AL LABINA</span>}
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-0.5">
            <HeaderBasket locale={locale} initial={initial} variant="bar" label={t.nav.basket} />
            <LangLink href={`/${other}${path}`} other={other} className="grid min-h-11 min-w-11 place-items-center rounded-full px-2 text-xs font-bold text-muted hover:bg-surface-2 hover:text-brand">
              {a.langShort}
            </LangLink>
            <SheetButton target={PUBLIC_MENU} label={a.menu} className={barButton}>
              <Icon name="menu" />
            </SheetButton>
          </div>
        </div>

        {/* الحاسوب: القائمة العادية */}
        <div className="mx-auto hidden max-w-6xl items-center justify-between gap-x-3 gap-y-2 px-4 py-3.5 lg:flex">
          <div className="flex shrink-0 items-center gap-1">
            <HeaderBack initial={initial} label={t.common.back} className={`-ms-2.5 shrink-0 ${barButton}`} />
            <Link href={to('')} className="flex shrink-0 items-center gap-2.5">
              <BrandMark className="h-10 w-auto" />
              <span className="brand-word">
                <span className="display block text-2xl font-extrabold text-brand">{t.brand}</span>
                {locale === 'ar' && <span className="brand-latin">AL LABINA</span>}
              </span>
            </Link>
          </div>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* مسار واحد (21/11/2026): الكلفة والاختيارات داخل «ابدأ مشروعك» */}
            <Link href={to('/commencer')} className="shrink-0 whitespace-nowrap rounded-full border border-gold bg-gold-soft px-3 py-1 text-sm font-bold text-brand-deep hover:border-brand">
              {t.journey.title}
            </Link>
            <Link href={to('/partenaires')} className={link}>
              {t.partners.nav}
            </Link>
            <Link href={to('/realisations')} className={link}>
              {t.nav.stories}
            </Link>
            <Link href={to('/comment-ca-marche')} className={link}>
              {t.site.how}
            </Link>
            <Link href={to('/presentation')} className={link}>
              {t.site.about}
            </Link>
            {/* «اكتشف»: الأبواب الأخرى في قائمة صغيرة (details: تخدم بلا جافاسكريبت) */}
            <details id="nav-discover" className="relative">
              <summary className={`${link} flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden`}>
                {a.groupDiscover}
                <Icon name="chevron" className="size-4 rotate-90" />
              </summary>
              <ul className="absolute end-0 z-40 mt-2 grid min-w-52 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-lg">
                <li>
                  <Link href={to('/modeles')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {t.site.models}
                  </Link>
                </li>
                <li>
                  <Link href={to('/architectes')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {t.nav.architects}
                  </Link>
                </li>
                <li>
                  <Link href={to('/methodes')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {a.methods}
                  </Link>
                </li>
                <li>
                  <Link href={to('/financement')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {t.nav.financing}
                  </Link>
                </li>
                <li>
                  <Link href={to('/etapes')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {t.etapes.nav}
                  </Link>
                </li>
                <li>
                  <Link href={to('/brique-par-brique')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {t.lbina.nav}
                  </Link>
                </li>
                <li>
                  <Link href={to('/prix')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {t.prix.nav}
                  </Link>
                </li>
                <li>
                  <Link href={to('/annuaire')} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2">
                    {t.annuaire.nav}
                  </Link>
                </li>
              </ul>
            </details>
            {/* الهويّة الصفراء (05/12/2026): التليفون ظاهر في الرأس، كيما الملفّ اللي بعثو صاحب المشروع — رقم الشركة
                (lib/company.ts)، الأرقام من اليسار لليمين باش ما يتقلبوش. في الشاشات العريضة برك: في 1024 القائمة تتعبّى */}
            <a id="header-phone" href={companyPhoneHref()} aria-label={`${a.callUs} ${companyPhoneLabel()}`} className="header-phone hidden items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold xl:inline-flex">
              <Icon name="phone" className="size-4" />
              <span dir="ltr" className="num">
                {companyPhoneLabel()}
              </span>
            </a>
            <LangLink href={`/${other}${path}`} other={other} className="shrink-0 whitespace-nowrap text-sm font-medium text-muted hover:text-brand">
              {t.common.otherLang}
            </LangLink>
            <HeaderBasket locale={locale} initial={initial} variant="nav" label={t.nav.basket} />
            <HeaderUser
              locale={locale}
              initial={initial}
              logoutLabel={t.common.logout}
              visitor={
                <>
                  <Link href={to('/citoyen/entrer')} className={link}>
                    {t.auth.citizenSignup}
                  </Link>
                  <Link href={to('/connexion')} className={`${btnPrimary} shrink-0 whitespace-nowrap`}>
                    {t.common.login}
                  </Link>
                </>
              }
            />
          </nav>
        </div>
      </header>

      {/* «بانيير إشهاري، ديما موجود، رولون» (19/11) — ثمّ «نحّيوه، ماهوش حلو» (24/11/2026): مخبّى بمفتاحه، لا يُمحى.
          كان تحت الرأس في كلّ صفحة عمومية؛ وبلا بانيير، الدعوة تظهر في الأولى والدليل والباكات */}
      {BANNER_STRIP_VISIBLE && <BannerStrip locale={locale} t={t} invite={path === '' || path === '/partenaires' || path === '/packs' || path === '/publicite'} />}

      {/* ورقة القائمة: من دخل يجد فضاءه وخروجه، ومن لم يدخل يجد الدخول والتسجيل — ثمّ كلّ الصفحات */}
      <Sheet id={PUBLIC_MENU} title={a.menu} closeLabel={a.close}>
        <SheetUser
          locale={locale}
          initial={initial}
          mySpace={a.mySpace}
          logoutLabel={t.common.logout}
          visitor={
            <div className="grid grid-cols-2 gap-2">
              <Link href={to('/connexion')} className={`${btnPrimary} min-h-12`}>
                {t.common.login}
              </Link>
              <Link href={to('/citoyen/entrer')} className={`${btnGhost} min-h-12`}>
                {t.auth.citizenSignup}
              </Link>
            </div>
          }
        />

        {groups.map((group) => (
          <section key={group.title} className="mt-5">
            <h3 className="mb-2 text-xs font-bold text-muted">{group.title}</h3>
            <ul className="grid grid-cols-3 gap-2">
              {group.links.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="flex h-full flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface px-1.5 py-3 text-center text-xs leading-5 font-semibold text-ink active:bg-surface-2">
                    <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">
                      <Icon name={item.icon} />
                    </span>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <LangLink href={`/${other}${path}`} other={other} className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold text-ink-soft">
          <Icon name="globe" className="size-5" />
          {t.common.otherLang}
        </LangLink>
      </Sheet>

      <HeaderTabBar initial={initial} tabs={tabs} visitorTab={{ href: to('/connexion'), label: a.tabLogin, icon: 'user' }} accountLabel={a.tabAccount} label={a.tabs} />
      <AccountLoader locale={locale} initial={initial} />
      {/* هدف «انتقل إلى المحتوى»: بعد الرأس والشريط السفلي والورقة (هوما زادة في الـ DOM قبل المحتوى)،
          والرأس اللاصق ما يغطّيش أوّل سطر */}
      <span id="contenu" className="block scroll-mt-16" />
    </>
  )
}
