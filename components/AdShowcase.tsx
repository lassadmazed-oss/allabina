import Link from 'next/link'
import Icon from '@/components/Icon'
import LoopTrack from '@/components/LoopTrack'
import { adHref } from '@/lib/ads'
import { articleSlug } from '@/lib/choices'
import { formatMoney } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { publicAds, publicShowcaseProducts } from '@/lib/public-cache'
import { ROLL_CARD_SIZES, fileImage } from '@/lib/file-image'
import { inLocale } from '@/lib/french-text'

/** صورة شفّافة 1×1 مكتوبة في الصفحة: ما تطلب حتّى شيء من الشبكة */
const BLANK_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

/**
 * الواجهة الإشهارية الكبيرة — «المساحة الإشهارية بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي:
 * اللي عندو برودوي زادة يبدا يدور» (صاحب المشروع، 19/11/2026).
 *
 * بطاقات كبيرة تدور: إعلانات «الواجهة الكبيرة» (ما تبيعه اللَّبنة)، ثمّ قطع الكاتالوج المنشورة
 * للشركاء الذين باكُهم يحمل البانيير — بصورها وأثمانها كما في الكاتالوج. بطاقة التجربة مكتوب
 * عليها «تجربة» فوق صورتها: «تيست واضح، اكتب عليهم تيست». من يظهر يُقرأ من النظرات وحدها.
 *
 * الشكل (21/11/2026، «نخلّيوهم لكن بديزاين أحلى وبريزونتاسيون مزيانة»): صفحة مجلّة — صورة كبيرة
 * بلا إطار، تحتها اسم المعلن بالذهبي ثمّ العنوان؛ وزرّ «أعلن هنا» ظاهر لمن يحبّ مكاناً فيها.
 */
/**
 * `id` و`className`: الصفحة الأولى تحطّها مرّتين (25/11/2026، صاحب المشروع: «حطّ واجهة الشركاء قبل من أين تبدأ؟»):
 * على الهاتف فوق الأبواب، وعلى الحاسوب في بلاصتها بعد الفريق وأعماله. المعطيات نفسها (مخزّنة)، مرّة وحدة تبان.
 */
/**
 * `media` (السرعة 11، 04/12/2026): الشاشة اللي النسخة هذي تبان فيها. النسخة المخبّية (`hidden` في الكلاس) كانت
 * تحمّل صورها زادة — في الهاتف 2 لـ4 تصاور (100–200 كيلو) لواجهة الحاسوب اللي ما تبانش. بـ`media` الصورة في
 * `<picture>`: المتصفّح ما يحمّلها كان كي الشاشة توافق، وإلّا ياخو صورة فارغة صغيرة مكتوبة في الصفحة.
 */
export default async function AdShowcase({ locale, t, id = 'ad-showcase', className = '', media }: { locale: Locale; t: Dict; id?: string; className?: string; media?: string }) {
  const [ads, products] = await Promise.all([publicAds(), publicShowcaseProducts()])
  const a = t.ads
  const big = ads.filter((x) => x.space_code === 'vitrine')

  type Card = { key: string; image: string | null; title: string; by: string; sub: string | null; test: boolean; link: { href: string; external: boolean } | null }
  const cards: Card[] = [
    ...big.map((x) => ({ key: `ad-${x.id}`, image: `/api/files/ad/${x.id}`, title: x.title, by: x.advertiser_name, sub: x.subtitle, test: x.is_test, link: adHref(x, locale) })),
    ...products.map((p) => inLocale(locale, p, ['name', 'company_name'])).map((x) => ({
      key: `art-${x.article_id}`,
      image: x.cover ? `/api/files/partner/${x.cover}` : null,
      title: x.name,
      by: x.company_name,
      sub: formatMoney(x.price, locale),
      test: false,
      link: { href: `/${locale}/choix/${articleSlug(x.ref)}`, external: false },
    })),
  ]

  const head = (
    <div className="mx-auto mb-4 flex max-w-6xl items-end justify-between gap-3 px-4 sm:mb-7">
      <div className="min-w-0">
        <h2 className="section-title display text-lg font-bold text-brand sm:text-2xl">{a.showcaseTitle}</h2>
        <p className="mt-1 hidden text-sm text-muted sm:block">{a.showcaseLede}</p>
      </div>
      <Link href={`/${locale}/publicite`} className="ad-cta tap inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border border-gold-light px-3.5 text-sm font-semibold text-gold transition hover:bg-gold-soft">
        <Icon name="megaphone" className="size-4" />
        {a.advertise}
      </Link>
    </div>
  )

  if (cards.length === 0) {
    return (
      <section id={id} className={`pt-8 sm:pt-12 ${className}`}>
        {head}
        <div className="mx-auto max-w-6xl px-4">
          <Link href={`/${locale}/publicite`} className="ad-empty block rounded-xl border border-dashed border-gold-light bg-gold-soft px-5 py-10 text-center transition hover:border-gold">
            <span className="display block text-xl font-extrabold text-brand-deep">{a.inviteTitle}</span>
            <span className="mt-1 block text-sm text-ink-soft">{a.inviteBody}</span>
          </Link>
        </div>
      </section>
    )
  }

  // تدور بلا انقطاع: القائمة تُكرَّر حتّى تملأ أعرض شاشة (اثنتا عشرة بطاقة ≈ 4000 بكسل)، ثمّ تُنسخ
  // مرّة ثانية للدوران. أقلّ من ذلك يترك فراغاً في آخر الدورة على الشاشات العريضة.
  const times = Math.max(1, Math.ceil(12 / cards.length))
  const loop = Array.from({ length: times }, () => cards).flat()
  const photo = (img: ReturnType<typeof fileImage>, alt: string) => {
    const cls = 'size-full object-cover transition duration-700 group-hover:scale-[1.04]'
    // eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص أنّ الإعلان ظاهر
    if (!media) return <img {...img} alt={alt} loading="lazy" className={cls} />
    return (
      <picture className="contents">
        <source media={media} srcSet={img.srcSet ?? img.src} sizes={img.sizes} />
        {/* eslint-disable-next-line @next/next/no-img-element -- الصورة الحقيقية في <source>، هذي كان الشاشة ما توافقش */}
        <img src={BLANK_GIF} alt={alt} loading="lazy" className={cls} />
      </picture>
    )
  }
  const card = (c: Card, key: string, hidden: boolean) => {
    const body = (
      <>
        <span className="ad-card-photo relative block aspect-[4/3] overflow-hidden rounded-xl bg-brand-soft">
          {c.image && photo(fileImage(c.image, 'card', ROLL_CARD_SIZES), hidden ? '' : c.title)}
          {c.test && <span className="ad-test absolute start-3 top-3 rounded-sm bg-warn px-2 py-1 text-[11px] leading-4 font-bold text-white shadow-sm">{a.testTag} · TEST</span>}
        </span>
        <span className="block pt-3">
          <span className="block truncate text-xs font-semibold text-gold">{c.by}</span>
          <span className="display mt-0.5 block truncate text-base font-bold text-ink">{c.title}</span>
          {c.sub && <span className="num mt-0.5 block truncate text-sm text-ink-soft">{c.sub}</span>}
        </span>
      </>
    )
    const box = 'ad-card group block w-64 sm:w-72 lg:w-[22rem]'
    return (
      <li key={key} aria-hidden={hidden || undefined} className="shrink-0">
        {c.link ? (
          c.link.external ? (
            <a href={c.link.href} target="_blank" rel="noopener sponsored" tabIndex={hidden ? -1 : undefined} className={box}>
              {body}
            </a>
          ) : (
            <Link href={c.link.href} tabIndex={hidden ? -1 : undefined} className={box}>
              {body}
            </Link>
          )
        ) : (
          <span className={box}>{body}</span>
        )}
      </li>
    )
  }

  return (
    <section id={id} aria-label={a.showcaseTitle} className={`pt-8 sm:pt-12 ${className}`}>
      {head}
      {/* يدور وحدو ويتسحب باليد، ويرجع يدور بعد أربع ثواني (04/12/2026، «نجم نمشيها انا بيدي») — components/LoopTrack.tsx.
          النسخة الثانية للدوران يزيدها المتصفّح (السرعة 7) */}
      <LoopTrack className="banner-strip" trackClassName="banner-track banner-track--big" seconds={loop.length * 9} arrows={{ prev: t.app.rollPrev, next: t.app.rollNext }}>
        {loop.map((c, i) => card(c, `a-${i}`, i >= cards.length))}
      </LoopTrack>
      {big.some((x) => x.is_test) && <p className="mx-auto mt-3 max-w-6xl px-4 text-xs text-muted">{a.testNote}</p>}
    </section>
  )
}
