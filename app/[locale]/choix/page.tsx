import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Flash, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { chooseArticleAction } from '@/lib/actions/board'
import { getSession } from '@/lib/auth'
import { chosenIds } from '@/lib/board-queries'
import { getCatalogue, getChoiceCategories } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { formatMoney } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.title }
}

const chip = 'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition'

/**
 * كاتالوج الاختيارات (المرحلة 2 من وجهة صاحب المشروع، 18/11/2026).
 *
 * «يدخل ويختار نوع الدهن، نوع البيبان … يشوف السوم ويختار». لا يُعرض إلّا قطعة صادق
 * عليها الفريق، لشريكٍ له باك جارٍ. كلّ ثمن دون احتساب الأداءات، ووحدته مكتوبة بجانبه.
 * الحريف الداخل يضيف القطعة إلى «مشروعي» من هنا.
 */
export default async function ChoicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ categorie?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const [session, categories] = await Promise.all([getSession(), getChoiceCategories()])
  const category = categories.some((x) => x.code === sp.categorie) ? (sp.categorie as string) : ''
  const [articles, mine] = await Promise.all([getCatalogue({ category }), session?.kind === 'citizen' && session.citizenId ? chosenIds(session.citizenId) : Promise.resolve(new Set<string>())])
  const path = `/${locale}/choix`
  const here = category ? `${path}?categorie=${category}` : path
  const isCitizen = session?.kind === 'citizen'

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/choix" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{c.title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">{c.lede}</p>
          </div>
          {isCitizen && (
            <Link href={`/${locale}/citoyen/projet`} className={btnGold}>
              {c.boardTitle}
            </Link>
          )}
        </div>
        <div className="mt-4">
          <Flash ok={sp.ok} err={sp.err} t={t} />
        </div>

        <nav className="flex flex-wrap gap-2" aria-label={c.category}>
          <Link href={path} className={`${chip} ${category === '' ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
            {c.allCategories}
          </Link>
          {categories.map((x) => (
            <Link key={x.code} href={`${path}?categorie=${x.code}`} className={`${chip} ${category === x.code ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
              {nameOf(locale, x)}
            </Link>
          ))}
        </nav>

        {!session && (
          <p className="mt-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
            {c.loginToChoose}{' '}
            <Link href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(here)}`} className="font-semibold text-brand underline underline-offset-4">
              {t.auth.citizenSignup}
            </Link>{' '}
            ·{' '}
            <Link href={`/${locale}/connexion?next=${encodeURIComponent(here)}`} className="font-semibold text-brand underline underline-offset-4">
              {t.common.login}
            </Link>
          </p>
        )}

        {articles.length === 0 ? (
          <div className="mt-6">
            <Empty>{c.empty}</Empty>
          </div>
        ) : (
          <ul id="catalogue" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {articles.map((a) => (
              <li key={a.article_id} className={`flex flex-col overflow-hidden rounded-2xl border bg-surface ${mine.has(a.article_id) ? 'border-gold' : 'border-line'}`}>
                <Link href={`${path}/${articleSlug(a.ref)}`} className="block aspect-square bg-surface-2">
                  {a.cover && (
                    // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                    <img src={`/api/files/partner/${a.cover}`} alt={a.name} loading="lazy" className="h-full w-full object-cover" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-3">
                  <p className="text-xs text-muted">{nameOf(locale, categories.find((x) => x.code === a.category_code))}</p>
                  <h2 className="mt-0.5 text-sm font-bold text-ink">
                    <Link href={`${path}/${articleSlug(a.ref)}`} className="underline-offset-4 hover:underline">
                      {a.name}
                    </Link>
                  </h2>
                  <p className="text-xs text-muted">
                    {c.by}{' '}
                    <Link href={`/${locale}/partenaires/${partnerSlug(a.partner_ref)}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                      {a.company_name}
                    </Link>
                  </p>
                  <p className="mt-2">
                    <span className="num display text-lg font-extrabold text-gold">{formatMoney(a.price, locale)}</span> <span className="text-xs text-muted">{c.unit[a.quantity_mode]}</span>
                  </p>
                  <p className="text-[11px] text-faint">{t.sim.taxHt}</p>
                  <div className="mt-auto pt-3">
                    {mine.has(a.article_id) ? (
                      <Link href={`/${locale}/citoyen/projet`} className={`${btnGhost} ${btnSmall}`}>
                        {c.inProject}
                      </Link>
                    ) : isCitizen ? (
                      <form action={chooseArticleAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="article_id" value={a.article_id} />
                        <input type="hidden" name="back" value={here} />
                        <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                          {c.addToProject}
                        </button>
                      </form>
                    ) : (
                      <Link href={`${path}/${articleSlug(a.ref)}`} className={`${btnGhost} ${btnSmall}`}>
                        {c.see}
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
