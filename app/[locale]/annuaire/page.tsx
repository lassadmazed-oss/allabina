import Link from 'next/link'
import AnnuaireFilter from '@/components/ds/annuaire/AnnuaireFilter'
import { howManyHtml, monograms } from '@/components/ds/annuaire/words'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import PublicHeader from '@/components/PublicHeader'
import { companyWhatsappHref } from '@/lib/company'
import { isolateNumbers } from '@/lib/format'
import { directoryRegions } from '@/lib/hasiba'
import { DIRECTORY_CATS, type DirectoryCat } from '@/lib/hasiba-data'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { publicDirectoryEntries, publicGovernorates, publicHasiba } from '@/lib/public-cache'
import { fold } from '@/lib/search-fold'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/annuaire.css'
import '@/styles/ds-b2/annuaire.css'

/** صفحة عمومية مخبّية: الشركات تدخل وتخرج من الدليل من بطاقتها في الإدارة (/admin/prospection) */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/annuaire', t), title: t.annuaire.title }
}

/** صنف الدليل ← لونو وأيقونتو في التصميم (annuaire.html: an-mono--beton · sani · alu · etudes) */
const LOOK: Record<DirectoryCat, { key: string; ic: string; ar: string; fr: string }> = {
  beton_gros: { key: 'beton', ic: 'wall', ar: 'إسمنت وحديد', fr: 'Ciment et acier' },
  sanitaire_finition: { key: 'sani', ic: 'faucet', ar: 'صحّي وتشطيب', fr: 'Sanitaire et finitions' },
  menuiserie_verre: { key: 'alu', ic: 'door', ar: 'ألمنيوم وأبواب', fr: 'Alu et portes' },
  ingenierie: { key: 'etudes', ic: 'compass', ar: 'دراسات', fr: 'Études' },
}

/**
 * «دليل الشركات» = annuaire.html متاع التصميم كيما هو (07/12/2026، إعادة التصميم الكاملة: «use every design I made
 * exactly»): الواجهة («من الإسمنت للبلّار، الشركة اللي تلزمك»، الأرقام، و«كيفاش تطلب؟»)، البحث والولاية، أزرار
 * الأصناف بأعدادها، الجملة و«نحّي الفلاتر»، البطاقات، «ما لقينا حتّى شركة»، الملاحظة، و«شركتك موش في الدليل؟».
 * الحركة (annuaire.js) في components/ds/annuaire/AnnuaireFilter.tsx.
 *
 * من 05/12/2026 (ملفّ al_labina.html، صاحب المشروع: «ندخلوهم للدليل متاعنا حتى نكلموهم… تليفوناتهم الإدارة بركة
 * تشوفهم… تشترك تولي شريك، عادي بصفحتها ومنتجاتها»): البطاقة = الاسم العمومي، النشاط، الولاية والعنوان — لا تليفون،
 * لا سوم، لا اسم شخص؛ والطلب يمشي عن طريق اللّبنة (واتساب الشركة). المعطيات من بطاقة كلّ جهة في الإدارة
 * (publicDirectoryEntries). زدنا: «شريك» وصفحة الشركة للّي ولّات شريك ظاهر، وجهات الحاسبة في قائمة الولاية.
 */
export default async function DirectoryPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const a = t.annuaire
  const L = pick(locale)
  const fr = locale === 'fr'
  const to = (path: string) => `/${locale}${path}`
  const [entries, governorates, hasiba] = await Promise.all([publicDirectoryEntries(), publicGovernorates(), publicHasiba()])

  const cards = entries.map((e) => {
    const gov = e.governorate_code ? governorates.find((g) => g.code === e.governorate_code) : null
    // الفرنسي (قرار 05/12/2026): الاسم والعنوان بالفرنسي؛ عنوان ناقص ← الولاية بالفرنسي برك، موش العربي
    const name = fr ? (e.name_fr ?? e.name) : e.name
    const address = fr ? e.address_fr : e.address
    const badge = (fr ? e.badge_fr : e.badge_ar || e.badge_fr) || null
    const wilaya = gov ? nameOf(locale, gov) : ''
    const cat = a.cats[e.category]
    const ask = L(`السلام، لقيت شركة «${e.name}» في دليل اللّبنة ونحبّ نطلب منها عن طريقكم.`, `Bonjour, j’ai trouvé l’entreprise « ${name} » dans l’annuaire Al Labina et je souhaite passer par vous pour la contacter.`)
    return {
      id: e.id,
      name,
      badge,
      cat: e.category,
      wilaya,
      gov: e.governorate_code ?? '',
      address: address ? isolateNumbers(address) : null,
      regions: directoryRegions(hasiba.params, e.governorate_code, [e.name, e.name_fr, e.address, e.address_fr].filter(Boolean).join(' ')),
      partnerHref: e.partner_ref ? to(`/partenaires/${partnerSlug(e.partner_ref)}`) : null,
      waHref: companyWhatsappHref(ask),
      // نفس الطيّ متاع البحث (lib/search-fold): الاسم، النشاط، البلاصة والصنف
      s: fold([name, e.name, badge, wilaya, address, cat].filter(Boolean).join(' ')),
    }
  })
  // الحروف في المربّع: بالترتيب متاع الدليل، باش ما يتعاودوش
  const marks = monograms(cards.map((c) => c.name))
  const usedRegions = new Set(cards.flatMap((c) => c.regions))
  const regions = hasiba.params.regions.filter((r) => usedRegions.has(r.code)).map((r) => ({ code: r.code, label: fr ? r.label_fr : r.label_ar }))
  const cats = DIRECTORY_CATS.filter((c) => cards.some((x) => x.cat === c))
  // الولايات: الأكثر شركات فوق (كيما قائمة التصميم)
  const perGov = new Map<string, number>()
  for (const c of cards) if (c.gov) perGov.set(c.gov, (perGov.get(c.gov) ?? 0) + 1)
  const wilayas = governorates.filter((g) => perGov.has(g.code)).sort((x, y) => (perGov.get(y.code) ?? 0) - (perGov.get(x.code) ?? 0))
  // العدد بالعربي: 1 مفرد، 2–10 جمع، 11 وأكثر مفرد
  const many = (n: number, one: string, few: string, fr1: string, frN: string) => (fr ? (n === 1 ? fr1 : frN) : n === 1 || n > 10 ? one : few)
  const every = L('في كل الولايات', 'dans tous les gouvernorats')
  const total = cards.length
  const ARROW = <Ico id="arrow" className="i" />

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/annuaire" overlay solid />
      <div className="ds ds-c-annuaire">
        <main id="main" className="an">
          {/* ============ DIRECTORY: who sells, makes or designs what you need ============ */}
          <section className="an-hero" aria-labelledby="an-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container an-hero-in">
              <div className="an-hero-txt">
                <p className="pt-chip" data-up>
                  <Ic3d name="addressbook" size={36} eager />
                  {a.title}
                </p>
                <h1 id="an-title" data-up style={v({ '--d': '.06s' })}>
                  {L('من الإسمنت للبلّار،', 'Du ciment au vitrage,')}
                  <br />
                  <span className="pt-gold">
                    {L('الشركة اللي تلزمك', 'l’entreprise qu’il vous faut')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                </h1>
                <p className="an-lead" data-up style={v({ '--d': '.12s' })}>
                  {L(
                    'شركات موادّ وتجهيز ومكاتب دراسات في تونس. اختار وحدة واطلب عن طريقنا: نحنا نكلّموها ونرجعولك بالجواب.',
                    'Matériaux, équipements et bureaux d’études en Tunisie. Choisissez une entreprise et passez par nous : nous l’appelons et revenons vers vous avec la réponse.',
                  )}
                </p>
                {total > 0 && (
                  <ul className="an-facts" data-up style={v({ '--d': '.18s' })}>
                    <li>
                      <b>{total}</b>
                      <span>{many(total, 'شركة', 'شركات', 'entreprise', 'entreprises')}</span>
                    </li>
                    <li>
                      <b>{cats.length}</b>
                      <span>{many(cats.length, 'صنف', 'أصناف', 'catégorie', 'catégories')}</span>
                    </li>
                    {wilayas.length > 0 && (
                      <li>
                        <b>{wilayas.length}</b>
                        <span>{many(wilayas.length, 'ولاية', 'ولايات', 'gouvernorat', 'gouvernorats')}</span>
                      </li>
                    )}
                  </ul>
                )}
              </div>
              <div className="an-how" data-up style={v({ '--d': '.2s' })}>
                <p className="an-how-k">{L('كيفاش تطلب؟', 'Comment demander ?')}</p>
                <ol>
                  <li>
                    <span className="an-how-ic">
                      <Ic3d name="magnifier" size={40} eager />
                    </span>
                    <span>
                      <b>{L('لوّج واختار', 'Cherchez et choisissez')}</b>
                      <small>{L('بالاسم، بالصنف ولا بالولاية', 'Par nom, par catégorie ou par gouvernorat')}</small>
                    </span>
                  </li>
                  <li>
                    <span className="an-how-ic">
                      <Ic3d name="phone" size={40} eager />
                    </span>
                    <span>
                      <b>{L('ابعثلنا على واتساب', 'Écrivez-nous sur WhatsApp')}</b>
                      <small>{L('الرسالة تتكتب وحدها باسم الشركة', 'Le message s’écrit tout seul avec le nom de l’entreprise')}</small>
                    </span>
                  </li>
                  <li>
                    <span className="an-how-ic">
                      <Ic3d name="headset" size={40} eager />
                    </span>
                    <span>
                      <b>{L('نرجعولك بالجواب', 'Nous revenons vers vous')}</b>
                      <small>{L('نتّصلو نحنا بالشركة ونقلّولك', 'Nous appelons l’entreprise et vous tenons au courant')}</small>
                    </span>
                  </li>
                </ol>
              </div>
            </div>
          </section>

          <section className="an-body" aria-labelledby="an-list-title" id="annuaire-list">
            <div className="container">
              <h2 className="sr-only" id="an-list-title">
                {L('الشركات', 'Les entreprises')}
              </h2>
              <div className="an-tools">
                <form className="an-find" role="search" data-find>
                  <label className="an-q">
                    <Ico id="search" className="i" />
                    <span className="sr-only">{a.search}</span>
                    <input id="annuaire-search" type="search" name="q" placeholder={L('لوّج: SOPAL، خرسانة، جليز…', 'Chercher : SOPAL, béton, carrelage…')} autoComplete="off" enterKeyHint="search" maxLength={80} data-q />
                  </label>
                  <div className="an-w fld">
                    <Ico id="pin" />
                    <label className="sr-only" htmlFor="an-wil">
                      {L('الولاية', 'Gouvernorat')}
                    </label>
                    <select id="an-wil" name="w" data-wil defaultValue="">
                      <option value="">{L('كل الولايات', 'Tous les gouvernorats')}</option>
                      {wilayas.map((g) => (
                        <option key={g.code} value={g.code}>
                          {nameOf(locale, g)}
                        </option>
                      ))}
                      {/* جهات الحاسبة (كانت في الصفحة القديمة): شركة في جرجيس وجربة تبان في الزوز */}
                      {regions.length > 1 && (
                        <optgroup label={a.region}>
                          {regions.map((r) => (
                            <option key={r.code} value={`r:${r.code}`}>
                              {r.label}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                </form>
                <div className="an-cats" role="group" aria-label={a.category}>
                  <button className="an-chip" type="button" data-cat="" aria-pressed="true">
                    <span className="an-chip-ic">
                      <Ic3d name="addressbook" size={28} eager />
                    </span>
                    <span className="an-chip-t">{a.all}</span>
                    <em data-cn="">{total}</em>
                  </button>
                  {cats.map((c) => (
                    <button key={c} id={`annuaire-cat-${c}`} className="an-chip" type="button" data-cat={c} aria-pressed="false">
                      <span className="an-chip-ic">
                        <Ic3d name={LOOK[c].ic} size={28} eager />
                      </span>
                      <span className="an-chip-t">{a.cats[c]}</span>
                      <em data-cn={c}>{cards.filter((x) => x.cat === c).length}</em>
                    </button>
                  ))}
                </div>
              </div>

              <div className="an-head">
                <p className="an-count" aria-live="polite" data-count dangerouslySetInnerHTML={{ __html: `${howManyHtml(total, fr)}<i>·</i>${every}` }} />
                <button className="an-clear" type="button" data-clear hidden>
                  <Ico id="close" className="i" />
                  {L('نحّي الفلاتر', 'Retirer les filtres')}
                </button>
              </div>

              <ul className="an-grid" data-grid>
                {cards.map((c, i) => {
                  const look = LOOK[c.cat]
                  return (
                    <li key={c.id} className="an-card" data-cat={c.cat} data-wil={c.gov} data-reg={c.regions.join(' ')} data-s={c.s}>
                      <div className="an-card-top">
                        <span className={`an-mono an-mono--${look.key}`} aria-hidden="true" dir="ltr">
                          {marks[i]}
                        </span>
                        <span className="ds-an-tags">
                          {c.partnerHref && <span className="ds-an-partner">{a.partner}</span>}
                          <span className="an-tag" title={a.cats[c.cat]}>
                            <Ic3d name={look.ic} size={24} />
                            <span>{L(look.ar, look.fr)}</span>
                          </span>
                        </span>
                      </div>
                      <h3 className="an-name">
                        <bdi>{c.name}</bdi>
                      </h3>
                      {c.badge && <p className="an-what">{c.badge}</p>}
                      {(c.wilaya || c.address) && (
                        <p className="an-loc">
                          <Ico id="pin" />
                          <span>
                            {c.wilaya && <b>{c.wilaya}</b>}
                            {c.wilaya && c.address && ' · '}
                            {c.address}
                          </span>
                        </p>
                      )}
                      {c.partnerHref && (
                        <Link className="ds-an-page" href={c.partnerHref}>
                          {a.page}
                          {ARROW}
                        </Link>
                      )}
                      <a className="an-ask" href={c.waHref} target="_blank" rel="noopener noreferrer" aria-label={L(`اطلب من ${c.name} عن طريق اللّبنة (واتساب)`, `Demander à ${c.name} via Al Labina (WhatsApp)`)}>
                        {L('اطلب عبر اللّبنة', 'Demander via Al Labina')}
                        {ARROW}
                      </a>
                    </li>
                  )
                })}
              </ul>

              <div className="an-empty" data-empty hidden={total > 0}>
                <Ic3d name="addressbook" size={64} />
                <h3>{total === 0 ? a.empty : L('ما لقينا حتّى شركة', 'Aucune entreprise trouvée')}</h3>
                <p>{L('جرّب كلمة أخرى، ولا بدّل الصنف والولاية.', 'Essayez un autre mot, ou changez de catégorie et de gouvernorat.')}</p>
                {total > 0 && (
                  <button className="an-btn an-btn--dark" type="button" data-clear>
                    {L('نحّي الفلاتر', 'Retirer les filtres')}
                  </button>
                )}
              </div>

              <p className="an-note">
                <span className="an-note-ic">
                  <Ic3d name="shield" size={46} />
                </span>
                <span>
                  {L(
                    'ما نوريو حتّى تليفون ولا سوم قبل ما الشركة تأكّدهم بنفسها. كي تشترك، تولّي شريك في اللّبنة بصفحة كاملة ومنتجاتها.',
                    'Aucun téléphone ni prix n’est affiché avant que l’entreprise ne les confirme elle-même. En s’abonnant, elle devient partenaire d’Al Labina avec une page complète et ses produits.',
                  )}
                </span>
              </p>
              <AnnuaireFilter fr={fr} every={every} />
            </div>
          </section>

          {/* ============ your company is not here? ============ */}
          <section className="an-join" id="annuaire-join" aria-labelledby="an-join-title">
            <div className="container">
              <div className="an-join-card" data-reveal>
                <span className="an-join-ic" aria-hidden="true">
                  <Ic3d name="factory" size={84} />
                </span>
                <div className="an-join-txt">
                  <h2 id="an-join-title">{a.join}</h2>
                  <p>{L('خلّي الناس اللي تبني تلقاك: صفحة لشركتك فيها منتجاتك وأعمالك، والطلبات توصلك منّا مباشرة.', 'Laissez ceux qui construisent vous trouver : une page pour votre entreprise avec vos produits et vos réalisations, et les demandes vous arrivent directement de nous.')}</p>
                </div>
                <div className="an-join-acts">
                  <Link className="an-btn an-btn--yellow magnetic" href={to('/pro')}>
                    <span>{L('افتح فضاء شركتك', 'Ouvrez l’espace de votre entreprise')}</span>
                    <span className="arrow-swap" aria-hidden="true">
                      {ARROW}
                      {ARROW}
                    </span>
                  </Link>
                  <Link className="an-btn an-btn--line" href={to('/commencer')}>
                    {a.start}
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
