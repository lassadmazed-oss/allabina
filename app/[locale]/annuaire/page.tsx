import Link from 'next/link'
import AnnuaireList, { type AnnuaireCard } from '@/components/AnnuaireList'
import Icon from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold } from '@/components/ui'
import { companyWhatsappHref } from '@/lib/company'
import { isolateNumbers } from '@/lib/format'
import { directoryRegions } from '@/lib/hasiba'
import { DIRECTORY_CATS } from '@/lib/hasiba-data'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicDirectoryEntries, publicGovernorates, publicHasiba } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'

/** صفحة عمومية مخبّية: الشركات تدخل وتخرج من الدليل من بطاقتها في الإدارة (/admin/prospection) */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/annuaire', t), title: t.annuaire.title }
}

/**
 * «دليل الشركات» (05/12/2026، من ملفّ al_labina.html). صاحب المشروع: «بالنسبة للشركات ندخلوهم للدليل متاعنا حتى نكلموهم
 * … الكل يدخل الإدارة في قائمة الشركات المنتظرين. تليفوناتهم الإدارة بركة تشوفهم … تشترك تولي شريك، عادي بصفحتها
 * ومنتجاتها». فالبطاقة هنا: الاسم العمومي، النشاط، الولاية والعنوان — لا تليفون، لا سوم، لا اسم شخص؛ والطلب يمشي
 * عن طريق اللّبنة. الشركة اللي ولّات شريك ظاهر تاخذ «شريك» ورابط صفحتها.
 */
export default async function DirectoryPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const a = t.annuaire
  const [entries, governorates, hasiba] = await Promise.all([publicDirectoryEntries(), publicGovernorates(), publicHasiba()])
  const fr = locale === 'fr'

  const cards: AnnuaireCard[] = entries.map((e) => {
    const gov = e.governorate_code ? governorates.find((g) => g.code === e.governorate_code) : null
    // الفرنسي (قرار 05/12/2026): الاسم والعنوان بالفرنسي؛ عنوان ناقص ← الولاية بالفرنسي برك، موش العربي
    const place = [gov ? nameOf(locale, gov) : null, fr ? e.address_fr : e.address].filter(Boolean).join(' · ')
    const name = fr ? (e.name_fr ?? e.name) : e.name
    return {
      id: e.id,
      name,
      badge: (fr ? e.badge_fr : e.badge_ar || e.badge_fr) || null,
      cat: e.category,
      place: place ? isolateNumbers(place) : null,
      regions: directoryRegions(hasiba.params, e.governorate_code, [e.name, e.name_fr, e.address, e.address_fr].filter(Boolean).join(' ')),
      partnerHref: e.partner_ref ? `/${locale}/partenaires/${e.partner_ref}` : null,
      waHref: companyWhatsappHref(`${a.askText} ${e.name}`),
    }
  })
  const usedRegions = new Set(cards.flatMap((c) => c.regions))
  const regions = hasiba.params.regions.filter((r) => usedRegions.has(r.code)).map((r) => ({ code: r.code, label: fr ? r.label_fr : r.label_ar }))
  const cats = DIRECTORY_CATS.filter((c) => cards.some((x) => x.cat === c)).map((c) => ({ code: c, label: a.cats[c] }))

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/annuaire" />
      <main id="contenu" className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{a.title}</h1>
        <p className="mt-3 max-w-2xl leading-7 text-ink-soft">{a.lede}</p>

        <div className="mt-6">
          <AnnuaireList
            cards={cards}
            cats={cats}
            regions={regions}
            text={{ all: a.all, category: a.category, region: a.region, search: a.search, partner: a.partner, page: a.page, ask: a.ask, empty: a.empty, count: a.count }}
          />
        </div>

        <p className="mt-6 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{a.note}</p>

        <section id="annuaire-join" className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5">
          <div>
            <h2 className="display text-lg font-bold text-brand-deep">{a.join}</h2>
            <p className="mt-1 text-sm text-ink-soft">{t.seo.pages['/pro']}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/${locale}/pro`} className={`${btnGold} min-h-12 gap-2`}>
              <Icon name="store" className="size-5" />
              {a.joinCta}
            </Link>
            <Link href={`/${locale}/commencer`} className={`${btnGhost} min-h-12`}>
              {a.start}
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
