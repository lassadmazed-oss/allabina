import Link from 'next/link'
import { maisonQuery, readMaisonEco } from '@/lib/maison-eco/carry'
import { redirect } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import { ArrowGlyph } from '@/components/ds/b6/parts'
import { DsFlashLine } from '@/components/ds/b6/DsFlash'
import { Ic3d } from '@/components/ds/light'
import BoardV4, { boardPhoto, iconOf } from '@/components/ds/v4/BoardV4'
import { NEW_PROJECT_QUERY } from '@/lib/ds/journey-resume'
import { PhotoHero, SecHead } from '@/components/ds/v4/kit'
import { getSession } from '@/lib/auth'
import { formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { sendQuery, simulatorQuery } from '@/lib/journey'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { clientDoor } from '@/lib/sms'
import { getVisitorBoard, readBasket } from '@/lib/visitor-basket'
import { workLabel } from '@/lib/work-kinds'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return {
    ...pageSeo(locale, '/projet', t),
    title: t.basket.title,
    robots: { index: false, follow: false },
  }
}

/**
 * «مشروعك» للزائر بلا حساب — الاختيار بلا حساب (صاحب المشروع، 23/11/2026):
 * «كيف يختار الواحد يتحوّل في الباني نتاعو، وكيف يمشي للمشروع يلقى الباني نتاعو فيه».
 *
 * ما اختاره محفوظ في متصفّحه (lib/basket.ts)، ويُحسب هنا كما تُحسب لوحة الحريف: الأساس + اختياراته،
 * بأثمان اليوم. لا شيء يُكتب في القاعدة قبل أن يعمل حسابه — «الحساب وقت ابعثلنا» — وحينها تدخل
 * اختياراته لوحته (adoptVisitorBasket). الحريف الداخل يُرسَل إلى لوحته هو.
 *
 * «الاختيار زادة يطلب الاسم والرقم قبل» (نفس اليوم، بعد كود SMS) — إن فتحته الإدارة: زائرٌ عنده قطع
 * تستنّى يُرسَل لباب الحريف (يعرضها له)، ومشروعه يُفتح في حسابه. بلا قطع: الصفحة تدعوه للكاتالوج.
 *
 * V4 (07/12/2026، «تبديل كامل»): شغلة وحدة — «قدّاش تجيني داري باختياراتي، وابعثها». الواجهة بتصويرة على قدّ نوع
 * الدار، فيها الدار في سطر، المجموع الكبير بحروفو والزرّ الوحيد «أنشئ حسابي وكمّل»؛ تحتها القطع بتصاورها، الأصناف اللي
 * مازالت، و«كيفاش تتحسب» (components/ds/v4/BoardV4.tsx). في التليفون شريط المجموع والزرّ لاصق تحت.
 * فارغة: نفس الواجهة بزرّ الكاتالوج، والأصناف كأبواب. الصفحة تقرا كعكة السلّة، فتبقى تتحضّر عند كلّ طلب.
 */
export default async function VisitorProjectPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const b = t.basket
  const x = t.v4public.projet
  const session = await getSession()
  if (session?.citizenId) redirect(`/${locale}/citoyen/projet`)
  // came from a fast house (16/12/2026): his project is that house, not the calculator's — back to it, to send
  const maison = session ? null : await readMaisonEco()
  if (maison) redirect(`/${locale}/maison-eco?${maisonQuery(maison)}&choix=1`)

  const sp = await searchParams
  const needAccount = !session && (await getSmsSettings()).gate_estimate
  if (needAccount && (await readBasket()).length > 0) redirect(clientDoor(locale, `/${locale}/citoyen/projet`, (await codeFlow()) !== null))
  const board = await getVisitorBoard()
  const house = board.carried
  const shop = board.house.work_kind === 'amenagement'
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  // بعد الحساب يوصل لـ«ابعثلنا» بكلّ ما عملو، موش من الصفر («المسار المسكّر»، 07/12/2026) — نفس قاعدة الكاتالوج:
  //   · دار حسبها وقطع ← «ابعثلنا» بلوحته (التسجيل يدخّل الدار والقطع للوحته، adoptVisitorBasket)
  //   · دار بلا قطع ← «ابعثلنا» بداره كيما حسبها في العنوان: التسجيل ما يفتحش لوحة بلا قطع (lib/board-draft.ts)، فـ«?projet=1»
  //     كان يوصّلو لنموذج فارغ يسألو على داره من جديد
  //   · بلا دار، ولّا محلّ ← لوحته في فضاءه، يكتب فيها معطيات داره
  const next =
    house && !shop
      ? board.lines.length > 0
        ? `/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`
        : `/${locale}/citoyen/demandes/nouvelle?${sendQuery(house)}`
      : `/${locale}/citoyen/projet`
  const signupHref = `/${locale}/citoyen/entrer?next=${encodeURIComponent(next)}`
  // نفس كلمات Flash (components/ui.tsx): t.err للغلط، t.msg لـ«تمّ»
  const errText = sp.err ? ((t.err as Record<string, string>)[sp.err] ?? t.err.generic) : null
  const okText = !errText && sp.ok ? (t.msg as Record<string, string>)[sp.ok] : null
  const flash = errText ? <DsFlashLine tone="bad">{errText}</DsFlashLine> : okText ? <DsFlashLine tone="ok">{okText}</DsFlashLine> : null
  const chip = (
    <>
      <Ic3d name="house" size={28} eager />
      {x.chip}
    </>
  )

  // حساب إدارة أو شريك: لا باني له. ولّا ما اختار شي وما حسبش دارو: الواجهة بزرّ الكاتالوج والأصناف كأبواب.
  // حسب دارو وما اختارش قطع (يرجع من «ابدأ مشروعك»، 08/12/2026): اللوحة بدارو ومجموعها و«ابعثلنا» — موش «ما اخترت شي»
  if (session || (board.lines.length === 0 && !house)) {
    const open = board.categories.filter((cat) => cat.is_active)
    return (
      <>
        <PublicHeader locale={locale} t={t} session={session} path="/projet" overlay />
        <div className="ds">
          <main id="main" className="v4-pj">
            <PhotoHero photo="tile-interior" labelledBy="pj-title" className="v4-pj-hero">
              <p className="v4-chip">{chip}</p>
              <h1 id="pj-title">{b.title}</h1>
              {session ? (
                <p className="v4-hero-lead">{b.staffNote}</p>
              ) : (
                <div id="basket-empty">
                  <p className="v4-hero-lead">
                    <b>{b.empty}</b> {t.choices.basketHint}
                  </p>
                  {flash}
                  <Link href={`/${locale}/choix`} className="btn btn-primary btn-lg v4-hero-cta">
                    {b.emptyCta}
                    <ArrowGlyph className="i b6-flip" />
                  </Link>
                  <p className="v4-pj-note">{needAccount ? b.ledeAccount : b.lede}</p>
                </div>
              )}
            </PhotoHero>
            {!session && open.length > 0 && (
              <section className="v4-sec v4-sec--end" aria-labelledby="pj-open">
                <div className="container">
                  <SecHead id="pj-open" title={t.v4public.doors.title} sub={x.toChooseSub} />
                  <ul className="v4-cats">
                    {open.map((cat) => (
                      <li key={cat.code}>
                        <Link href={`/${locale}/choix?categorie=${cat.code}`} className="v4-cat">
                          <Ic3d name={iconOf(cat.code)} size={44} />
                          <b>{nameOf(locale, cat)}</b>
                          <span className="v4-cat-go" aria-hidden="true">
                            <ArrowGlyph className="i" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
          </main>
        </div>
      </>
    )
  }

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/projet" overlay />
      <div className="ds">
        <main id="main" className="v4-pj">
          <BoardV4
            lines={board.lines}
            totals={board.totals}
            categories={board.categories}
            taxMode={board.tax_mode}
            locale={locale}
            t={t}
            visitor amenagement={shop}
            photo={boardPhoto(house ? board.house.housing_type : null, shop)}
            chip={chip}
            title={b.title}
            flash={flash}
            house={
              house ? (
                <p id="basket-house" className="v4-pj-house">
                  <span>{shop ? workLabel(house, t) : t.requests.types[board.house.housing_type]}</span>
                  <span>
                    <span className="num">{formatQuantity(board.house.area_m2)}</span> {t.projects.squareMeters}
                  </span>
                  {!shop && <span className="num">{floorLabel(board.house.floors)}</span>}
                  <Link href={`/${locale}/simulateur?${simulatorQuery(house)}`} className="v4-link">
                    {b.edit}
                  </Link>
                </p>
              ) : (
                <p id="basket-suggested" className="v4-pj-house v4-pj-house--sug">
                  <span>{b.suggested}</span>
                  <Link href={`/${locale}/commencer?${NEW_PROJECT_QUERY}`} className="v4-link">
                    {b.startCta}
                  </Link>
                </p>
              )
            }
            actions={
              <div id="basket-send" className="v4-pj-acts">
                <Link id="basket-signup" href={signupHref} className="btn btn-primary btn-lg v4-hero-cta">
                  {b.signup}
                  <ArrowGlyph className="i b6-flip" />
                </Link>
                <p className="v4-pj-note">
                  {needAccount ? b.ledeAccount : b.lede}{' '}
                  <Link href={`/${locale}/connexion?next=${encodeURIComponent(next)}`} className="v4-link">
                    {b.haveAccount}
                  </Link>
                </p>
              </div>
            }
            send={{ href: signupHref, label: x.send }}
            closing={
              <div className="v4-pj-close">
                <Ic3d name="handshake" size={64} />
                <h3>{b.sendTitle}</h3>
                <p>{b.sendBody}</p>
                <Link href={signupHref} className="btn btn-primary">
                  {b.signup}
                  <ArrowGlyph className="i b6-flip" />
                </Link>
              </div>
            }
          />
        </main>
      </div>
    </>
  )
}
