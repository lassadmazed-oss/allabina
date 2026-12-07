import type { Metadata } from 'next'
import PublicHeader from '@/components/PublicHeader'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { PrixCard, PrixTick, PxImg, type PxCardData } from '@/components/ds/prix/PrixParts'
import PrixScript from '@/components/ds/prix/PrixScript'
import { parsePrice, pxPlural } from '@/lib/ds/prix'
import { PX_GROUPS, PX_ROWS, PX_TAGS, PX_WALL, shortName } from '@/lib/ds/prix-design'
import { PRICE_WATCH_CATS } from '@/lib/hasiba-data'
import { getDict, toLocale } from '@/lib/i18n'
import { publicHasiba, publicPriceWatch } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/prix.css'
import '@/styles/ds-b3.css'

/** صفحة عمومية مخبّية: الجدول يتبدّل من الإدارة («مرصد الأسوام») ويتفرّغ بـ revalidatePublic */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/prix', t), title: t.prix.title }
}

/** «05/12/2026» كيما في التصميم (بلا علامات العزل: الوسم نفسو dir="ltr") */
const day = (iso: string): string => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

/**
 * «مرصد الأسوام» = prix.html متاع التصميم الجديد (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): الواجهة بالبحث وحيط
 * الصور، الشريط الغامق اللي يدور بكلّ الأسوام، شريط الأقسام اللي يلصق، الأقسام الأربعة ببطاقاتها، و«عرفت السوم؟».
 * البحث والأقسام والشريط: prix.js (components/ds/prix/PrixScript.tsx).
 *
 * المربوط بالقاعدة: كلّ سطر من «مرصد الأسوام» (/admin/prix-marche، المخبّي ما يبانش)، آخر تحيين (أحدث سطر)، عام
 * الأسوام (إعداد الحاسبة الذكية). التصاور والأسامي القصيرة والجمل متاع الأقسام من التصميم (lib/ds/prix-design.ts).
 * زدنا: المبلغ بالحروف تحت كلّ سوم، والفرنسي (*_fr) بالمراية.
 */
export default async function PriceWatchPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.prix
  const L = pick(locale)
  const fr = locale === 'fr'
  const dt = L('د.ت', 'DT')
  const [rows, hasiba] = await Promise.all([publicPriceWatch(), publicHasiba()])
  const txt = (ar: string | null, frText: string | null): string => (fr && frText ? frText : (ar ?? ''))
  // الأسوام كيما التصميم: «2 750» بفراغ عادي (القاعدة فيها فراغ رفيع U+202F، في الخطّ الغليظ ما يبانش)
  const sp = (s: string): string => s.replace(/[  ]/g, ' ')
  const cats = PRICE_WATCH_CATS.filter((c) => rows.some((r) => r.cat === c))
  const updated = rows.reduce<string | null>((max, r) => (!max || r.updated_at > max ? r.updated_at : max), null)

  // البطاقات بالترتيب (px-1 … px-19): نفس الأرقام في الشريط اللي يدور
  let n = 0
  const cards = new Map<string, PxCardData[]>()
  const ticks: { card: PxCardData; short: string }[] = []
  const byName = new Map<string, PxCardData>()
  for (const c of cats) {
    const list = rows
      .filter((r) => r.cat === c)
      .map((r, k): PxCardData => {
        const d = PX_ROWS[r.name_ar]
        const card: PxCardData = {
          n: ++n,
          k,
          group: p.cats[c],
          photo: d?.photo ?? PX_GROUPS[c].photo,
          pos: d?.pos,
          name: txt(r.name_ar, r.name_fr),
          spec: txt(r.spec_ar, r.spec_fr) || null,
          unit: txt(r.unit_ar, r.unit_fr) || null,
          price: parsePrice(sp(txt(r.price_ar, r.price_fr))),
          note: sp(txt(r.note_ar, r.note_fr)) || null,
        }
        byName.set(r.name_ar, card)
        if (card.price.amount) ticks.push({ card, short: d ? L(d.short_ar, d.short_fr) : shortName(card.name) })
        return card
      })
    cards.set(c, list)
  }
  const all = [...cards.values()].flat()
  const tags = PX_TAGS.flatMap((tag) => {
    const card = byName.get(tag.row)
    return card?.price.loText ? [{ ...tag, value: card.price.loText }] : []
  })
  const facts = [
    {
      ic: 'stopwatch',
      node: updated ? (
        <>
          {L('آخر تحيين', 'Mis à jour le')} <b dir="ltr">{day(updated)}</b>
        </>
      ) : null,
    },
    {
      // «محيّنة على أسوام 2026»: العام من إعداد الحاسبة الذكية في الإدارة
      ic: 'flag',
      id: 'prix-year',
      node: (
        <>
          {L('محيّنة على أسوام', 'Prix de')} <b dir="ltr">{hasiba.params.pricesYear}</b>
        </>
      ),
    },
    { ic: 'coins', node: <>{L('تقريبية وبالأداءات', 'Indicatifs, TTC')}</> },
    { ic: 'pin', node: <>{L('تتبدّل حسب الجهة، الكمّية والمزوّد', 'Varient selon la région, la quantité et le fournisseur')}</> },
  ].filter((f) => f.node)
  const arrows = (
    <span className="arrow-swap" aria-hidden="true">
      <Ico id="arrow" className="i" />
      <Ico id="arrow" className="i" />
    </span>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/prix" overlay solid />
      <div className="ds ds-c-prix">
        <main id="main" className="px" data-px>
          <section className="px-hero" aria-labelledby="px-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container px-hero-in">
              <div className="px-hero-txt">
                <p className="pt-chip" data-up>
                  <Ic3d name="pricetag" size={36} eager />
                  {L('مرصد الأسوام', 'Observatoire des prix')}
                </p>
                <h1 id="px-title" data-up style={v({ '--d': '.06s' })}>
                  {L('سوم كلّ ', 'Le prix de chaque ')}
                  <span className="pt-gold">
                    {L('لبنة', 'brique')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                </h1>
                <p className="px-lead" data-up style={v({ '--d': '.12s' })}>
                  {L(
                    'إسمنت، حديد، جليز ويد عاملة: أسوام السوق التونسية في بلاصة وحدة، باش تعرف وين ماشية فلوسك قبل ما تشري.',
                    'Ciment, acier, carrelage et main-d’œuvre : les prix du marché tunisien au même endroit, pour savoir où va votre argent avant d’acheter.',
                  )}
                </p>
                {/* البحث ما يبعث حتّى شيء (التصميم: onsubmit="return false" — PrixScript) */}
                <form className="px-search" role="search" data-up style={v({ '--d': '.18s' })}>
                  <label className="px-q">
                    <Ico id="search" className="i" />
                    <span className="sr-only">{L('لوّج على مادّة', 'Chercher un article')}</span>
                    <input type="search" placeholder={L('لوّج: إسمنت، جليز، يومية…', 'Chercher : ciment, carrelage, journée…')} autoComplete="off" enterKeyHint="search" data-q />
                  </label>
                  <p className="px-found" aria-live="polite">
                    <b data-count>{all.length}</b> <span data-countw>{pxPlural(all.length, fr)}</span>
                  </p>
                </form>
                <ul className="px-facts" data-up style={v({ '--d': '.24s' })}>
                  {facts.map((f) => (
                    <li key={f.ic} id={'id' in f ? f.id : undefined}>
                      <Ic3d name={f.ic} size={64} />
                      <span>{f.node}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="px-wall" aria-hidden="true" data-up style={v({ '--d': '.1s' })}>
                {PX_WALL.map((w, k) => (
                  <figure key={k} className={`px-wt px-w${k + 1}`} style={v({ '--k': k })}>
                    <PxImg photo={w.photo} sizes="(max-width: 1100px) 45vw, 300px" pos={w.pos} eager={w.eager} />
                  </figure>
                ))}
                {tags.map((tag) => (
                  <span key={tag.cls} className={`px-tag ${tag.cls}`}>
                    <small>{L(tag.ar, tag.fr)}</small>
                    <b>
                      <bdi>{tag.value}</bdi> {dt}
                      {L(tag.per_ar, tag.per_fr) && <em>{L(tag.per_ar, tag.per_fr)}</em>}
                    </b>
                  </span>
                ))}
              </div>
            </div>
          </section>

          {ticks.length > 0 && (
            <div className="px-ticker" aria-label={L('الأسوام في سطر', 'Les prix en une ligne')}>
              <div className="px-ticker-track" data-loop="36" data-dir="1">
                {ticks.map(({ card, short }) => (
                  <PrixTick key={card.n} n={card.n} photo={card.photo} short={short} amount={card.price.amount ?? ''} dt={dt} />
                ))}
              </div>
            </div>
          )}

          {/* الأقسام: شريط يلصق تحت الرأس وقت تسكرولي */}
          <span className="px-sentinel" aria-hidden="true" data-sentinel />
          <div className="px-bar" data-bar>
            <div className="container">
              <nav className="px-tabs" aria-label={L('أصناف الأسوام', 'Catégories de prix')} data-tabs>
                <button type="button" data-cat="" aria-pressed="true">
                  <span className="px-tab-all" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  {p.all} <em>{all.length}</em>
                </button>
                {cats.map((c) => (
                  <button key={c} type="button" data-cat={c} aria-pressed="false">
                    <span className="px-tab-ph" aria-hidden="true">
                      <PxImg photo={PX_GROUPS[c].tab} sizes="34px" />
                    </span>
                    {p.cats[c]} <em>{cards.get(c)?.length ?? 0}</em>
                  </button>
                ))}
              </nav>
            </div>
          </div>

          <div className="px-list container" data-list>
            {cats.map((c, i) => {
              const list = cards.get(c) ?? []
              return (
                <section key={c} className="px-group" id={c} data-group={c} aria-labelledby={`g-${c}`} data-animate>
                  <header className="px-gh">
                    <PxImg photo={PX_GROUPS[c].photo} sizes="(max-width: 640px) 100vw, 1200px" className="px-gh-img" />
                    <div className="px-gh-t" data-up>
                      <span className="px-gh-k">{String(i + 1).padStart(2, '0')}</span>
                      <h2 id={`g-${c}`}>{p.cats[c]}</h2>
                      <p>{L(PX_GROUPS[c].ar, PX_GROUPS[c].fr)}</p>
                    </div>
                    <span className="px-gh-n" data-up style={v({ '--d': '.08s' })}>
                      <b data-gn>{list.length}</b> <span data-gw>{pxPlural(list.length, fr)}</span>
                    </span>
                  </header>
                  <div className="px-grid">
                    {list.map((card) => (
                      <PrixCard key={card.n} c={card} locale={locale} />
                    ))}
                  </div>
                </section>
              )
            })}
            {/* «ما لقينا» متاع البحث؛ وبلا حتّى سطر منشور: نفس الخانة بكلام الإدارة */}
            <div className="px-empty" data-empty hidden={all.length > 0}>
              <Ic3d name="magnifier" size={64} />
              {all.length > 0 ? (
                <>
                  <p>
                    <b>{L('ما لقينا حتّى مادّة بالاسم هذا.', 'Aucun article à ce nom.')}</b> {L('جرّب كلمة أخرى، ولا', 'Essayez un autre mot, ou')}
                  </p>
                  <button type="button" className="px-reset" data-reset>
                    {L('شوف الأسوام الكلّ', 'Voir tous les prix')}
                  </button>
                </>
              ) : (
                <p id="prix-empty">
                  <b>{p.empty}</b>
                </p>
              )}
            </div>
          </div>

          <section className="px-next" aria-labelledby="px-next-title" data-animate>
            <div className="container">
              <div className="px-next-card">
                <PxImg photo="apropos" sizes="(max-width: 640px) 100vw, 1200px" className="px-next-img" />
                <div className="px-next-copy" data-up>
                  <h2 id="px-next-title">
                    {L('عرفت السوم؟ ', 'Vous connaissez le prix ? ')}
                    <span>{L('توّا احسبها على دارك.', 'Calculez-le pour votre maison.')}</span>
                  </h2>
                  <p>
                    {L(
                      'الأسوام هذي تعطيك فكرة. باش تعرف قدّاش تكلّفك دارك الكلّ، جرّب الحاسبة، ولا لوّج على مزوّد في الدليل.',
                      'Ces prix vous donnent une idée. Pour savoir combien coûtera toute votre maison, essayez le calculateur, ou cherchez un fournisseur dans l’annuaire.',
                    )}
                  </p>
                </div>
                <div className="px-next-links">
                  <a className="px-go" href={`/${locale}/simulateur?kind=construction`} data-up style={v({ '--d': '.08s' })}>
                    <span className="px-go-ic" aria-hidden="true">
                      <Ic3d name="calculator" size={44} />
                    </span>
                    <span className="px-go-t">
                      <b>{p.cta}</b>
                      <small>{L('تقدير حسب المساحة والتشطيب', 'Estimation selon la surface et la finition')}</small>
                    </span>
                    {arrows}
                  </a>
                  <a className="px-go px-go--light" href={`/${locale}/annuaire`} data-up style={v({ '--d': '.14s' })}>
                    <span className="px-go-ic" aria-hidden="true">
                      <Ic3d name="addressbook" size={44} />
                    </span>
                    <span className="px-go-t">
                      <b>{t.annuaire.title}</b>
                      <small>{L('مصانع، مزوّدين ومكاتب دراسات', 'Usines, fournisseurs et bureaux d’études')}</small>
                    </span>
                    {arrows}
                  </a>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
      <PrixScript fr={fr} />
    </>
  )
}
