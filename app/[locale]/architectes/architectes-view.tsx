import Link from 'next/link'
import ArchitectsFilter from '@/components/ds/architectes/ArchitectsFilter'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import PublicHeader from '@/components/PublicHeader'
import type { Session } from '@/lib/auth'
import { companyWhatsappHref } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { partnerIn } from '@/lib/french-text'
import { yearsWord } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { isExampleName } from '@/lib/opening'
import { taglineOf } from '@/lib/partner-profile'
import { SPECIALTIES, isSpecialty, partnerSlug } from '@/lib/partners'
import { publicDesignCounts, publicDirectory, publicGovernorates } from '@/lib/public-cache'
import { companySignupPath } from '@/lib/spaces'
import '@/styles/ds/architectes.css'
import '@/styles/ds-b2/architectes.css'

export type ArchitectsQuery = { specialite?: string; zone?: string; type?: string }

/** أيقونة كلّ اختصاص كيما في التصميم (architectes.html) */
export const SPECIALTY_ICONS: Record<string, string> = { villa: 'house', maison: 'key', immeuble: 'crane', sante: 'shield', commerce: 'shop', tourisme: 'globe', renovation: 'extension', interieur: 'sofa' }

/** «مكتب مثال» (صنعناه للتجربة): الاسم بلا «(مثال)» والعلامة «مثال» ظاهرة كيما في التصميم */
export const withoutExample = (name: string): string => name.replace(/\s*\((مثال|exemple)\)\s*$/i, '')
const arabic = (s: string) => /[؀-ۿ]/.test(s)

/**
 * «شكون باش يرسم دارك؟» = architectes.html متاع التصميم كيما هو (07/12/2026، إعادة التصميم الكاملة): الواجهة بالورقة
 * («آش يعملّك المعماري؟»)، «المكاتب» بزرّين (المعماريون · تصميم داخلي) واختصاصات بأعدادها، البطاقات، ملاحظة «مثال»،
 * و«انت معماري؟». الفرز يتبدّل في المتصفّح بلا ما تتعاود الصفحة (components/ds/architectes/ArchitectsFilter.tsx، كيف
 * architectes.js) والعنوان يتبدّل معاه (?type · ?specialite · ?zone)؛ الرابط بالفرز يتحضّر ويتخبّى (./f/[key]).
 *
 * المعطيات من الدليل (partner_directory، المعماريون والمعماريون الداخليون اللي باكهم جاري): الأعداد فوق (المكاتب،
 * التصاميم المنشورة، الاختصاصات)، صورة من خدمتو ولّا من تصاميمو، الشعار، الولاية، الخبرة، الاختصاصات وسطرو.
 * زدنا (القطعة الناقصة، كانت في الصفحة القديمة): الفرز بالولاية، بنفس شكل الأزرار.
 *
 * «تصميم داخلي» (التصميم: data-int) = المعماري الداخلي ولّا اللي عندو اختصاص «تصميم داخلي وديكور».
 */
export default async function ArchitectsView({ locale, sp, session }: { locale: Locale; sp: ArchitectsQuery; session?: Session | null }) {
  const t = getDict(locale)
  const a = t.archi
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  // «عندنا المهندس المعماري، وعندنا الأرشيتاكت انتيريور: زادة يظهّر أعماله» — نوعان في نفس الصفحة
  const [governorates, architects, interiors] = await Promise.all([publicGovernorates(), publicDirectory('architecte', undefined, undefined), publicDirectory('architecteinterieur', undefined, undefined)])
  // النصوص بالفرنسية (04/12/2026): اسم المكتب وسطره بالفرنسية كي يكونو؛ «مثال» يتقرا من الاسم الأصلي
  const offices = [...architects, ...interiors].map((x) => ({ ...partnerIn(locale, x), example: isExampleName(x.company_name) }))
  const designs = await publicDesignCounts(offices.map((x) => x.supplier_id))

  // الفرز الأوّل من الرابط (الصفحة المخبّية بالفرز)؛ بعدها يتبدّل في المتصفّح
  const type = sp.type === 'interieur' ? 'interieur' : ''
  const specialty = sp.specialite && isSpecialty(sp.specialite) ? sp.specialite : ''
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  type Office = (typeof offices)[number]
  const isInterior = (x: Office) => x.trade === 'architecteinterieur' || x.specialties.includes('interieur')
  const inType = (x: Office) => !type || isInterior(x)
  const inZone = (x: Office) => !zone || x.governorate_code === zone
  // an interior architect does interior design: the «تصميم داخلي» tab and chip count the same offices (audit 17/12/2026: 6 vs 4)
  const hasSpec = (x: Office, s: string) => x.specialties.includes(s) || (s === 'interieur' && x.trade === 'architecteinterieur')
  const shown = offices.filter((x) => inType(x) && inZone(x) && (!specialty || hasSpec(x, specialty)))
  const countFor = (s: string) => offices.filter((x) => inType(x) && inZone(x) && (!s || hasSpec(x, s))).length

  const zoneName = (code: string | null) => {
    const name = nameOf(locale, governorates.find((g) => g.code === code))
    return name === '—' ? '' : name
  }
  const present = new Set(offices.map((x) => x.governorate_code).filter(Boolean))
  const zones = governorates.filter((g) => g.code === zone || present.has(g.code)).map((g) => ({ code: g.code, label: nameOf(locale, g) }))
  const totalDesigns = offices.reduce((n, x) => n + (designs.get(x.supplier_id)?.count ?? 0), 0)
  const covered = SPECIALTIES.filter((s) => offices.some((x) => hasSpec(x, s))).length
  // العدد بالعربي: 1 مفرد، 2–10 جمع، 11 وأكثر مفرد (كيما architectes.js)
  const many = (n: number, one: string, few: string, fr1: string, frN: string) => (locale === 'fr' ? (n === 1 ? fr1 : frN) : n === 1 || n > 10 ? one : few)
  const officesWord = (n: number) => many(n, 'مكتب', 'مكاتب', 'bureau', 'bureaux')
  const specName = (s: string) => (a.specialties as Record<string, string>)[s] ?? s
  const bits = [...(type ? [L('تصميم داخلي', 'Intérieur')] : []), ...(specialty ? [specName(specialty)] : []), ...(zone ? [zoneName(zone)] : [])]
  const segs = [
    { type: '', icon: 'blueprint', label: L('المعماريون', 'Architectes'), n: offices.filter(inZone).length },
    { type: 'interieur', icon: 'sofa', label: L('تصميم داخلي', 'Design d’intérieur'), n: offices.filter((x) => isInterior(x) && inZone(x)).length },
  ]
  const ARROW = <Ico id="arrow" className="i" />
  const anyExample = offices.some((x) => x.example)

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/architectes" overlay solid />
      <div className="ds ds-c-architectes">
        <main id="main" className="ah">
          {/* ============ ARCHITECTS: who draws your house ============ */}
          <section className="ah-hero" aria-labelledby="ah-title" data-animate>
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container ah-hero-in">
              <div className="ah-hero-txt">
                <p className="pt-chip" data-up>
                  <Ic3d name="compass" size={36} eager />
                  {L('معماريين وديكور داخلي', 'Architectes et décoration intérieure')}
                </p>
                <h1 id="ah-title" data-up style={v({ '--d': '.06s' })}>
                  {L('شكون باش ', 'Qui va dessiner ')}
                  <span className="pt-gold">
                    {L('يرسم دارك؟', 'votre maison ?')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                </h1>
                <p className="ah-lead" data-up style={v({ '--d': '.12s' })}>
                  {L(
                    'قبل أوّل لبنة، فمّا ورقة: المخطّط. هنا تلقى المكاتب، أعمالهم واختصاصاتهم. قارن، استشير، واختار المعماري اللي يفهمك.',
                    'Avant la première brique, il y a une feuille : le plan. Ici, les bureaux, leurs travaux et leurs spécialités. Comparez, consultez, et choisissez l’architecte qui vous comprend.',
                  )}
                </p>
                <ul className="ah-facts" data-up style={v({ '--d': '.18s' })}>
                  <li>
                    <b>{offices.length}</b>
                    <span>{officesWord(offices.length)}</span>
                  </li>
                  {totalDesigns > 0 && (
                    <li>
                      <b>{totalDesigns}</b>
                      <span>{many(totalDesigns, 'تصميم', 'تصاميم', 'conception', 'conceptions')}</span>
                    </li>
                  )}
                  {covered > 0 && (
                    <li>
                      <b>{covered}</b>
                      <span>{many(covered, 'اختصاص', 'اختصاصات', 'spécialité', 'spécialités')}</span>
                    </li>
                  )}
                </ul>
                <div className="ah-cta" data-up style={v({ '--d': '.24s' })}>
                  <a className="ah-btn ah-btn--dark" href="#ah-list">
                    <span>{L('شوف المكاتب', 'Voir les bureaux')}</span>
                    <span className="ah-btn-ar" aria-hidden="true">
                      {ARROW}
                    </span>
                  </a>
                  <Link className="ah-btn ah-btn--line" href={to('/modeles')}>
                    <Ic3d name="house" size={38} eager />
                    <span>{L('تفرّج في النماذج', 'Voir les modèles')}</span>
                  </Link>
                </div>
              </div>
              {/* a drafting sheet: what the architect does for you, pinned around the plan */}
              <figure className="ah-sheet" data-up style={v({ '--d': '.16s' })} aria-labelledby="ah-sheet-k">
                <figcaption className="ah-sheet-k" id="ah-sheet-k">
                  {L('آش يعملّك المعماري؟', 'Que fait l’architecte pour vous ?')}
                </figcaption>
                <span className="ah-sheet-art" aria-hidden="true">
                  <Ic3d name="blueprint" size={167} eager className="ic3d ah-art-a" />
                  <Ic3d name="compass" size={167} eager className="ic3d ah-art-b" />
                </span>
                <ol className="ah-pins">
                  <li>
                    <b>{L('المخطّط', 'Le plan')}</b>
                    <span>{L('يرسم دارك على قدّ أرضك، عايلتك وميزانيتك.', 'Il dessine votre maison à la mesure de votre terrain, de votre famille et de votre budget.')}</span>
                  </li>
                  <li>
                    <b>{L('الرخصة', 'Le permis')}</b>
                    <span>{L('يحضّر ملفّ رخصة البناء ويتبّعو باسمو.', 'Il prépare le dossier du permis de bâtir et le suit en son nom.')}</span>
                  </li>
                  <li>
                    <b>{L('الذوق', 'Le style')}</b>
                    <span>{L('كلّ معماري وأسلوبو: شوف تصاميمو قبل ما تختار.', 'À chaque architecte son style : voyez ses conceptions avant de choisir.')}</span>
                  </li>
                </ol>
              </figure>
            </div>
          </section>

          <section className="ah-list" id="ah-list" aria-labelledby="ah-list-title">
            <div className="container">
              <div className="ah-top">
                <h2 id="ah-list-title">{L('المكاتب', 'Les bureaux')}</h2>
                <div className="ah-seg" role="group" aria-label={a.kindsLabel}>
                  {segs.map((s) => (
                    <button key={s.type || 'all'} type="button" data-type={s.type} aria-pressed={s.type === type}>
                      <Ic3d name={s.icon} size={64} eager />
                      <span>{s.label}</span>
                      <em>{s.n}</em>
                    </button>
                  ))}
                </div>
              </div>
              <div className="ah-chips" role="group" aria-label={a.specialtiesLabel}>
                {['', ...SPECIALTIES].map((s) => {
                  const n = countFor(s)
                  return (
                    <button key={s || 'all'} className={`ah-chip${n ? '' : ' is-zero'}`} type="button" data-sp={s} aria-pressed={s === specialty}>
                      <span className="ah-chip-ic">
                        <Ic3d name={s ? SPECIALTY_ICONS[s] : 'blueprint'} size={28} eager />
                      </span>
                      <span>{s ? specName(s) : a.anySpecialty}</span>
                      <em data-cn={s}>{n}</em>
                    </button>
                  )
                })}
              </div>
              <div className="ah-head">
                <p className="ah-count" aria-live="polite" data-count>
                  <b>{shown.length}</b> {officesWord(shown.length)}
                  {bits.map((b) => (
                    <span key={b}>
                      <i>·</i>
                      {b}
                    </span>
                  ))}
                </p>
                <div className="ds-ah-head-end">
                  {/* الولاية (القطعة الناقصة، كانت في الصفحة القديمة): بنفس شكل «نحّي الفلاتر» */}
                  {zones.length > 1 && (
                    <label className="ds-ah-zone">
                      <Ico id="pin" />
                      <span className="sr-only">{t.suppliers.governorate}</span>
                      <select data-zone-select defaultValue={zone}>
                        <option value="">{t.partners.anyZone}</option>
                        {zones.map((z) => (
                          <option key={z.code} value={z.code}>
                            {z.label}
                          </option>
                        ))}
                      </select>
                      <Ico id="chev" className="i ds-ah-chev" />
                    </label>
                  )}
                  <button className="ah-clear" type="button" data-clear hidden={!type && !specialty && !zone}>
                    <Ico id="close" className="i" />
                    {L('نحّي الفلاتر', 'Retirer les filtres')}
                  </button>
                </div>
              </div>
              <ul className="ah-grid" data-grid>
                {offices.map((x) => {
                  const name = withoutExample(x.company_name)
                  const summary = designs.get(x.supplier_id)
                  const count = summary?.count ?? 0
                  const page = to(`/partenaires/${partnerSlug(x.ref)}`)
                  const photo = x.cover ? `/api/files/partner/${x.cover}` : summary?.cover ? `/api/files/model/${summary.cover}` : null
                  const where = zoneName(x.governorate_code)
                  const line = taglineOf(x)
                  const wa = companyWhatsappHref(L(`السلام، لقيت المعماري «${name}» في اللّبنة ونحبّ نستشيرو على مشروعي.`, `Bonjour, j’ai trouvé l’architecte « ${name} » sur Al Labina et je voudrais le consulter pour mon projet.`))
                  return (
                    <li key={x.supplier_id} className="ah-card" data-sp={x.specialties.join(' ')} data-int={isInterior(x) ? '1' : '0'} data-zone={x.governorate_code ?? ''} hidden={!shown.includes(x)}>
                      <div className="ah-media">
                        {photo ? (
                          <span className="ah-ph">
                            {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور */}
                            <img
                              src={sizedFile(photo, 640)}
                              srcSet={`${sizedFile(photo, 320)} 320w, ${sizedFile(photo, 640)} 640w`}
                              sizes="(max-width: 640px) 46vw, (max-width: 1100px) 31vw, 290px"
                              alt={L(`من خدمة ${name}`, `Un travail de ${name}`)}
                              width={640}
                              height={400}
                              loading="lazy"
                              decoding="async"
                            />
                          </span>
                        ) : (
                          <span className="ah-ph ah-ph--none">
                            <span className="ah-mono" dir="ltr" aria-hidden="true">
                              {name.trim().charAt(0)}
                            </span>
                            <small>{L('ما زال ما نزّلش تصاميمو', 'Pas encore de conceptions')}</small>
                          </span>
                        )}
                        {x.logo_media_id && (
                          <span className="ah-logo">
                            {/* eslint-disable-next-line @next/next/no-img-element -- الشعار يتقرا من /api/files بعد فحص الظهور */}
                            <img src={sizedFile(`/api/files/partner/${x.logo_media_id}`, 160)} sizes="56px" alt="" width={160} height={160} loading="lazy" decoding="async" />
                          </span>
                        )}
                        {x.example && (
                          <span className="ah-ex" title={L('مكتب مثال من عندنا، موش مكتب حقيقي', 'Bureau d’exemple créé par Al Labina, pas un vrai bureau')}>
                            {L('مثال', 'Exemple')}
                          </span>
                        )}
                      </div>
                      <div className="ah-body">
                        <h3 className="ah-name">
                          {locale === 'ar' && !arabic(name) ? (
                            <bdi lang="en" dir="ltr">
                              {name}
                            </bdi>
                          ) : (
                            name
                          )}
                        </h3>
                        {(where || x.experience_years !== null) && (
                          <p className="ah-meta">
                            {where && (
                              <span>
                                <Ico id="pin" />
                                {where}
                              </span>
                            )}
                            {x.experience_years !== null && (
                              <span>
                                <b>{x.experience_years}</b> {yearsWord(locale, x.experience_years)} {L('خبرة', 'd’expérience')}
                              </span>
                            )}
                          </p>
                        )}
                        {x.specialties.length > 0 && (
                          <ul className="ah-tags" aria-label={a.specialtiesLabel}>
                            {x.specialties.map((s) => (
                              <li key={s}>{specName(s)}</li>
                            ))}
                          </ul>
                        )}
                        {line && <p className="ah-d">{line}</p>}
                        <div className="ah-foot">
                          {count > 0 ? (
                            <span className="ah-n">
                              <b>{count}</b> {many(count, 'تصميم', 'تصاميم', 'conception', 'conceptions')}
                            </span>
                          ) : (
                            <span className="ah-n ah-n--zero">{L('بلا تصاميم للتوّ', 'Pas encore de conceptions')}</span>
                          )}
                          <div className="ah-acts">
                            {count > 0 || x.cover ? (
                              <>
                                <Link className="ah-go" href={`${page}#works`}>
                                  {L('شوف أعمالو', 'Voir ses travaux')}
                                  {ARROW}
                                </Link>
                                {/* «نماذجو»: تصاميمو المنشورة في صفحتو (النماذج ما عندهاش فرز بالمعماري) */}
                                {count > 0 && (
                                  <Link className="ah-alt" href={`${page}#designs`}>
                                    {L('نماذجو', 'Ses modèles')}
                                  </Link>
                                )}
                              </>
                            ) : (
                              <>
                                <Link className="ah-go" href={page}>
                                  {L('شوف صفحتو', 'Voir sa page')}
                                  {ARROW}
                                </Link>
                                <a className="ah-alt" href={wa} target="_blank" rel="noopener noreferrer" aria-label={L(`استشير ${name} عن طريق اللّبنة (واتساب)`, `Consulter ${name} via Al Labina (WhatsApp)`)}>
                                  {L('استشيرو', 'Le consulter')}
                                </a>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
              <div className="ah-empty" data-empty hidden={shown.length > 0}>
                <Ic3d name="blueprint" size={64} />
                <h3>{offices.length === 0 ? a.empty : L('حتّى مكتب في الاختصاص هذا للتوّ', 'Aucun bureau dans cette spécialité pour l’instant')}</h3>
                <p>{L('بدّل الاختصاص ولا رجّع الكلّ.', 'Changez de spécialité ou revenez à tous.')}</p>
                <button className="ah-btn ah-btn--dark" type="button" data-clear>
                  <span>{L('رجّع الكلّ', 'Tout afficher')}</span>
                </button>
              </div>
              {anyExample && (
                <p className="ah-note">
                  <span className="ah-note-tag">{L('مثال', 'Exemple')}</span>
                  <span>
                    {L(
                      'المكاتب اللي عليها العلامة هذي عملناها نحنا باش تشوف كيفاش تبان صفحة المعماري في اللّبنة. موش مكاتب حقيقية، وتصاميمها للفرجة.',
                      'Les bureaux portant ce badge ont été créés par nous pour montrer à quoi ressemble la page d’un architecte sur Al Labina. Ce ne sont pas de vrais bureaux, et leurs conceptions sont là pour l’exemple.',
                    )}
                  </span>
                </p>
              )}
              <ArchitectsFilter
                locale={locale}
                labels={{ interior: L('تصميم داخلي', 'Intérieur'), specialties: Object.fromEntries(SPECIALTIES.map((s) => [s, specName(s)])), zones: Object.fromEntries(zones.map((z) => [z.code, z.label])) }}
                initial={{ type, sp: specialty, zone }}
              />
            </div>
          </section>

          {/* ============ you are an architect? ============ */}
          <section className="ah-pro" aria-labelledby="ah-pro-title">
            <div className="container">
              <div className="ah-pro-card" data-reveal>
                <span className="ah-pro-ic" aria-hidden="true">
                  <Ic3d name="palette" size={80} />
                </span>
                <div className="ah-pro-txt">
                  <h2 id="ah-pro-title">{L('انت معماري؟ خوذ بلاصتك هنا', 'Architecte ? Prenez votre place ici')}</h2>
                  <p>{L('تصاميمك باسمك وشعارك، قدّام الناس اللي حاضرين يبنيو. يشوفو خدمتك ويختاروك.', 'Vos conceptions à votre nom et avec votre logo, devant ceux qui s’apprêtent à bâtir. Ils voient votre travail et vous choisissent.')}</p>
                </div>
                <div className="ah-pro-acts">
                  <Link className="ah-btn ah-btn--yellow magnetic" href={to('/packs?metier=architecte')}>
                    <span>{L('شوف الباكات', 'Voir les packs')}</span>
                    <span className="ah-btn-ar" aria-hidden="true">
                      {ARROW}
                    </span>
                  </Link>
                  <Link className="ah-btn ah-btn--ghost" href={companySignupPath(locale, undefined, 'architecte')}>
                    {L('أنشئ حسابك', 'Créez votre compte')}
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
