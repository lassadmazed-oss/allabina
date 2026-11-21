import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import { Flash, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { chooseArticleAction } from '@/lib/actions/board'
import { getSession } from '@/lib/auth'
import { chosenIds } from '@/lib/board-queries'
import { getCatalogueArticle, getChoiceCategories } from '@/lib/choice-queries'
import { articleSlug, refFromArticleSlug } from '@/lib/choices'
import { formatMoney } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  const article = refFromArticleSlug(ref) ? await getCatalogueArticle(refFromArticleSlug(ref) as string) : null
  return { title: article?.name ?? getDict(toLocale(locale)).choices.title }
}

/** قطعة من الكاتالوج: صورها، وصفها، ثمنها دون أداءات، ومن يعرضها. غير المعروضة = غير موجودة. */
export default async function ArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const ref = refFromArticleSlug(slug)
  if (!ref) notFound()

  const [session, article, categories] = await Promise.all([getSession(), getCatalogueArticle(ref), getChoiceCategories(false)])
  if (!article) notFound()
  const isCitizen = session?.kind === 'citizen'
  const mine = isCitizen && session.citizenId ? await chosenIds(session.citizenId) : new Set<string>()
  const here = `/${locale}/choix/${articleSlug(article.ref)}`
  const category = categories.find((x) => x.code === article.category_code)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/choix/${articleSlug(article.ref)}`} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <Link href={`/${locale}/choix?categorie=${article.category_code}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          {locale === 'ar' ? '→' : '←'} {nameOf(locale, category)}
        </Link>
        <div className="mt-3">
          <Flash ok={sp.ok} err={sp.err} t={t} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div>
            {article.media.length === 0 ? (
              <div className="aspect-square rounded-2xl bg-surface-2" />
            ) : (
              <ul id="article-photos" className="grid grid-cols-2 gap-3">
                {article.media.map((m, index) => (
                  <li key={m.id} className={`overflow-hidden rounded-2xl border border-line bg-surface ${index === 0 ? 'col-span-2' : ''}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                    <img src={`/api/files/partner/${m.id}`} alt={article.name} loading={index === 0 ? 'eager' : 'lazy'} className="aspect-square w-full object-cover" />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <Pill tone="blue">{nameOf(locale, category)}</Pill>
            <h1 className="display mt-2 text-2xl font-extrabold text-brand">{article.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {c.by}{' '}
              <Link href={`/${locale}/partenaires/${partnerSlug(article.partner_ref)}`} className="font-semibold text-brand underline underline-offset-4">
                {article.company_name}
              </Link>
            </p>
            <p className="mt-4">
              <span id="article-price" className="num display text-3xl font-extrabold text-gold">
                {formatMoney(article.price, locale)}
              </span>{' '}
              <span className="text-sm text-muted">{c.unit[article.quantity_mode]}</span>
              <AmountWords amount={article.price} locale={locale} className="text-sm" />
            </p>
            <p className="text-xs text-muted">{t.sim.taxHt}</p>
            {article.description && <p className="mt-4 text-sm leading-7 whitespace-pre-line text-ink-soft">{article.description}</p>}

            <div className="mt-5 border-t border-line pt-4">
              {mine.has(article.article_id) ? (
                <Link href={`/${locale}/citoyen/projet`} className={btnGhost}>
                  {c.inProject}
                </Link>
              ) : isCitizen ? (
                <form action={chooseArticleAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="article_id" value={article.article_id} />
                  <input type="hidden" name="back" value={here} />
                  <button type="submit" className={btnPrimary}>
                    {c.addToProject}
                  </button>
                </form>
              ) : !session ? (
                <>
                  <p className="mb-2 text-xs text-muted">{c.loginToChoose}</p>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(here)}`} className={btnPrimary}>
                      {t.auth.citizenSignup}
                    </Link>
                    <Link href={`/${locale}/connexion?next=${encodeURIComponent(here)}`} className={btnGhost}>
                      {t.common.login}
                    </Link>
                  </div>
                </>
              ) : null}
              <p className="mt-3">
                <Link href={`/${locale}/partenaires/${partnerSlug(article.partner_ref)}#contact`} className="text-sm font-semibold text-brand underline underline-offset-4">
                  {c.askPartner}
                </Link>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
