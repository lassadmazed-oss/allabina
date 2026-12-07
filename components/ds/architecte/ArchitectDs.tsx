import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'
import AmountWords from '@/components/AmountWords'
import PartnersMap from '@/components/PartnersMap'
import PublicHeader from '@/components/PublicHeader'
import { WhenParam } from '@/components/UrlFlash'
import ArchitectAsk from '@/components/ds/architecte/ArchitectAsk'
import ArchitectLive, { type DsGalleryItem } from '@/components/ds/architecte/ArchitectLive'
import ArchitectPick from '@/components/ds/architecte/ArchitectPick'
import { ArchitectPortfolio, ArchitectServices, type DsProject } from '@/components/ds/architecte/ArchitectPortfolio'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { displayPhone } from '@/lib/citizens'
import { COMPANY, companyPhoneHref, companyPhoneLabel, companyWhatsappHref } from '@/lib/company'
import { pickMethod } from '@/lib/construction'
import { sizedFile, type ImageWidth } from '@/lib/file-image'
import { flashTexts } from '@/lib/form'
import { currencyLabel, formatNumber } from '@/lib/format'
import { hasArabic, partnerIn, tagsIn } from '@/lib/french-text'
import { regionSpread } from '@/lib/hasiba'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { firstModels, type HouseModel } from '@/lib/model-queries'
import { galleryOrder } from '@/lib/models'
import { isExampleName } from '@/lib/opening'
import { taglineOf } from '@/lib/partner-profile'
import { partnerSlug, refFromSlug } from '@/lib/partners'
import { publicDirectory, publicGovernorates, publicHasiba, publicLbina, publicMethods, publicModelSettings, publicModels, publicModelsOf, publicPartner, publicPartnerMeta, publicSimulatorConfig } from '@/lib/public-cache'
import { directionsHref, localDigits, perkIn, stageList, stagesForTrade, whatsappOf, type MapPin } from '@/lib/shuraka'
import { readyStages, runSimulation } from '@/lib/simulator-data'
import '@/styles/ds/architecte.css'
import '@/styles/ds/gallery.css'
import '@/styles/ds-b2/architecte.css'

/**
 * صفحة المعماري = architecte.html متاع التصميم كيما هو (07/12/2026، «use every design I made exactly… a full remake»):
 * نفس الأقسام بنفس الترتيب ونفس الكلاسات — بطاقة التعريف والمربّعات، التبويبات اللاصقة، «تصاميمو»، «من خدمتو» و«يرسم في»،
 * «وين تلقاه» و«الثقة»، «استشيرو»، «معماريين آخرين» وشريط التليفون. التصميم يبنيها في المتصفّح من معطيات مكتوبة
 * (architecte.js)؛ هنا تترسم في الخادم من القاعدة، والحركة (architecte.js + gallery.js) في ArchitectLive وgallery.ts.
 *
 * المعطيات: الشريك الظاهر (الشعار، الولاية، الخبرة، الاختصاصات، سطرو، صور خدمتو بتعاليقها، «مثال»، «موثّق»)، تصاميمو
 * المنشورة (العدد من الإدارة، «شوف الكلّ» ?tous=1 في المتصفّح) وكلفة هيكل كلّ تصميم (نفس حساب صفحة النموذج، بأرخص جهة)،
 * مراحل «لبنة بلبنة» اللي يخدم فيها المعماري، ومعماريين آخرين من الدليل (ثلاثة معماريين ومعماري داخلي، كيما التصميم).
 *
 * زدنا (كانت في الصفحة القديمة، بلغة التصميم): الامتياز، «مميّز»، الكلمات، «على المكتب»، العنوان والأوقات والموقع والفروع،
 * الخريطة الحقيقية (Leaflet/OSM، PartnersMap) والطريق، «اختارو لمشروعي» بقواعد الحريف (ArchitectPick)، الفورم على
 * الفعل الحقيقي مع Turnstile و?modele= و?ok/?err (ArchitectAsk)، المبلغ بالحروف تحت كلّ كلفة، والفرنسية بالمراية.
 * تبدّل على التصميم: صور الاختصاصات من public/ds (التصميم ياخذ بعضها من Unsplash، والـCSP ما يسمحش)، والخريطة
 * Leaflet عوض iframe (نفس السبب).
 *
 * الصفحة مخبّية لكلّ زائر: ما تقراش الجلسة؛ الحساب واللي اختارو و?… يجيو في المتصفّح.
 */

type Photo = { stem: string; ws: number[]; w: number; h: number }
/** صور «يرسم في» (توضيحية برك، كيما التصميم) وأيقونة كلّ اختصاص */
const SPEC: Record<string, { ic: string; ph: Photo }> = {
  villa: { ic: 'house', ph: { stem: '/ds/images/proj-villa', ws: [480, 800], w: 480, h: 720 } },
  maison: { ic: 'key', ph: { stem: '/ds/images/px/proj-house', ws: [480, 1200], w: 480, h: 320 } },
  immeuble: { ic: 'crane', ph: { stem: '/ds/images/immeuble', ws: [640, 900], w: 640, h: 400 } },
  sante: { ic: 'shield', ph: { stem: '/ds/images/proj-building', ws: [480, 800], w: 480, h: 320 } },
  commerce: { ic: 'shop', ph: { stem: '/ds/images/proj-shop', ws: [480, 800], w: 480, h: 720 } },
  tourisme: { ic: 'globe', ph: { stem: '/ds/images/proj-cafe', ws: [480, 800], w: 480, h: 720 } },
  renovation: { ic: 'extension', ph: { stem: '/ds/images/px/proj-extension', ws: [480, 1600], w: 480, h: 399 } },
  interieur: { ic: 'sofa', ph: { stem: '/ds/images/tile-interior', ws: [450], w: 450, h: 563 } },
}
const SPEC_KEYS = Object.keys(SPEC)

/** صورة محلّية من public/ds بنسخها */
function Local({ ph, sizes, eager = false, alt = '' }: { ph: Photo; sizes: string; eager?: boolean; alt?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي
    <img src={`${ph.stem}-${ph.ws[0]}.webp`} srcSet={ph.ws.map((x) => `${ph.stem}-${x}.webp ${x}w`).join(', ')} sizes={eager ? sizes : `auto, ${sizes}`} alt={alt} width={ph.w} height={ph.h} loading={eager ? 'eager' : 'lazy'} decoding="async" />
  )
}

/** صورة من /api/files بنسخها (التصميم: ?w=160|320|640|960|1280) */
function Api({ kind, id, ws = [320, 640], sizes, eager = false, alt = '', className }: { kind: 'partner' | 'model'; id: string; ws?: ImageWidth[]; sizes: string; eager?: boolean; alt?: string; className?: string }) {
  const url = `/api/files/${kind}/${id}`
  return (
    // eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور
    <img className={className} src={sizedFile(url, ws[ws.length - 1])} srcSet={ws.map((x) => `${sizedFile(url, x)} ${x}w`).join(', ')} sizes={eager ? sizes : `auto, ${sizes}`} alt={alt} width={640} height={480} loading={eager ? 'eager' : 'lazy'} decoding="async" />
  )
}

/** «مكتب مثال» (صنعناه للتجربة): الاسم بلا «(مثال)»، والعلامة «مثال» ظاهرة كيما التصميم */
const withoutExample = (name: string): string => name.replace(/\s*\((مثال|exemple)\)\s*$/i, '')
const arabic = (s: string) => /[؀-ۿ]/.test(s)

const SWAP = (
  <span className="arrow-swap" aria-hidden="true">
    <Ico id="arrow" className="i" />
    <Ico id="arrow" className="i" />
  </span>
)
const TICK = (
  <svg className="aq-tick" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 12.5 4 4 8-9" />
  </svg>
)
const WA = (
  <svg className="aq-wa-ic" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2Zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6a2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .1-1.2c0-.2-.2-.2-.5-.4Z" />
  </svg>
)

type Who = { name: string; latin: boolean; slug: string; logo: string | null }
/** تصميم كيما يتعرض: واجهاتو (الواجهة، البلان 3D، البلان 2D، الداخل — والشقّة من الداخل قبل)، الباقي للعارض، وكلفة الهيكل */
type Dz = { m: HouseModel; views: { id: string; kind: string }[]; rest: { id: string; kind: string }[]; cost: number | null; who: Who | null }

export default async function ArchitectDs({ locale, slug }: { locale: Locale; slug: string }) {
  const t = getDict(locale)
  const L = pick(locale)
  const fr = locale === 'fr'
  const to = (p: string) => `/${locale}${p}`
  const ref = refFromSlug(slug)
  if (!ref) notFound()
  const [raw, governorates, lbina, modelSettings, architects, interiors, config, methods, hasiba] = await Promise.all([
    publicPartner(ref),
    publicGovernorates(),
    publicLbina(),
    publicModelSettings(),
    publicDirectory('architecte', undefined, undefined),
    publicDirectory('architecteinterieur', undefined, undefined),
    publicSimulatorConfig(),
    publicMethods(),
    publicHasiba(),
  ])
  if (!raw) notFound()

  // الصفحة الفرنسية والنصّ مازال بالعربي: قارئ الشاشة يقراه بالعربي، والتعاليق العربية ما تبانش
  const textLang = (text: string | null) => (fr && hasArabic(text) ? 'ar' : undefined)
  const arText = (text: string | null) => (textLang(text) ? { lang: 'ar', dir: 'rtl' as const } : {})
  const localized = partnerIn(locale, raw)
  const partner = fr ? { ...localized, tags: tagsIn(locale, localized.tags), media: localized.media.map((m) => ({ ...m, caption: textLang(m.caption) ? null : m.caption })) } : localized
  const example = isExampleName(raw.company_name)
  const name = withoutExample(partner.company_name)
  const latin = !fr && !arabic(name)
  const nameNode: ReactNode = latin ? (
    <bdi lang="en" dir="ltr">
      {name}
    </bdi>
  ) : (
    <span {...arText(name)}>{name}</span>
  )
  const here = to(`/partenaires/${partnerSlug(partner.ref)}`)
  const zoneOf = (code: string | null) => {
    const n = nameOf(locale, governorates.find((g) => g.code === code))
    return n === '—' ? '' : n
  }
  const zone = zoneOf(partner.governorate_code)
  const specName = (s: string) => (t.archi.specialties as Record<string, string>)[s] ?? s
  const specs = partner.specialties.filter((s) => SPEC[s])
  const [allDesigns, meta] = await Promise.all([publicModelsOf(partner.supplier_id), publicPartnerMeta([partner.supplier_id])])
  const verified = meta.get(partner.supplier_id)?.verified ?? false
  const tagline = taglineOf(partner)
  const perk = perkIn(locale, partner)
  const logo = partner.logo_media_id
  const years = partner.experience_years

  // الهاتف: رقمو كي يكون (والمثال ما عندوش رقم حقيقي: اللّبنة)؛ واتساب للجوّال برك
  const phone = example ? null : localDigits(partner.phone)
  const wa = example ? null : whatsappOf(partner.phone)
  const waText = L(`السلام، لقيت المعماري «${name}» في اللّبنة ونحبّ نستشيرو على مشروعي.`, `Bonjour, j’ai trouvé l’architecte « ${name} » sur Al Labina et je voudrais le consulter pour mon projet.`)
  const waHref = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(waText)}` : companyWhatsappHref(waText)
  const telHref = phone ? `tel:+216${phone}` : companyPhoneHref()

  // «لبنة بلبنة»: المراحل اللي يخدم فيها المعماري (كي البرنامج محلول)
  const stages = lbina.enabled ? lbina.params.stages : []
  const stageIds = stagesForTrade(partner.trade, stages)
  const firstStage = stages.find((s) => s.id === stageIds[0]) ?? null

  // كلفة الهيكل لكلّ تصميم: نفس حساب صفحة النموذج (runSimulation)، «من» بأرخص جهة وبالطريقة الأولى — ما نوريوش «تشطيب كامل»
  const spread = hasiba.enabled ? regionSpread(hasiba.params) : null
  const method = pickMethod(methods, undefined)?.code ?? ''
  const structureReady = config.settings.published && readyStages(config, true, hasiba).includes('gros_oeuvre')
  const costOf = async (m: HouseModel): Promise<number | null> => {
    if (!structureReady) return null
    const run = await runSimulation({ type: m.housing_type, stage: '', area: m.area_m2, floors: m.floors, choices: spread ? { h_wil: spread.low.wilaya } : {}, method })
    if (!run.ok) return null
    const low = run.result.stages.find((x) => x.stage === 'gros_oeuvre')?.low ?? 0
    return low > 0 ? Math.round(low) : null
  }
  const KINDS = ['exterior', 'plan3d', 'plan2d', 'interior']
  const dzOf = async (m: HouseModel, who: Who | null): Promise<Dz> => {
    const all = galleryOrder(m.images)
    const views = KINDS.map((k) => all.find((x) => x.kind === k)).filter((x): x is (typeof all)[number] => !!x)
    // بلا واجهة (الشقّة): الداخل الأوّل كيما التصميم
    if (views.length && views[0].kind !== 'exterior') views.sort((a, b) => Number(b.kind === 'interior') - Number(a.kind === 'interior'))
    return { m, views, rest: all.filter((x) => !views.includes(x)), cost: await costOf(m), who }
  }

  // تصاميمو: العدد من الإدارة (0 = الكلّ)، و«شوف الكلّ» (?tous=1) يحلّ الباقي في المتصفّح
  const shownDesigns = firstModels(allDesigns, modelSettings.architect_designs_count)
  const moreDesigns = allDesigns.slice(shownDesigns.length)
  const designs = await Promise.all(allDesigns.map((m) => dzOf(m, null)))

  // «معماريين آخرين»: ثلاثة معماريين (نفس الولاية قبل) ومعماري داخلي، كيما التصميم؛ وإلّا نكمّلو للأربعة
  const near = (x: { governorate_code: string | null }) => (x.governorate_code && x.governorate_code === partner.governorate_code ? 0 : 1)
  const otherArchs = architects.filter((x) => x.supplier_id !== partner.supplier_id).sort((a, b) => near(a) - near(b))
  const otherInts = interiors.filter((x) => x.supplier_id !== partner.supplier_id).sort((a, b) => near(a) - near(b))
  const others = [...otherArchs.slice(0, 3), ...otherInts.slice(0, 1), ...otherArchs.slice(3), ...otherInts.slice(1)].slice(0, 4)

  // بلا تصاميم منشورة: نماذج جاهزين من معماريين آخرين (الأوّل متاع كلّ واحد، ثمّ الثاني…)، أربعة على الأكثر
  let ready: Dz[] = []
  if (allDesigns.length === 0) {
    const visible = new Map(otherArchs.map((x) => [x.supplier_id, x]))
    const byArch = new Map<string, HouseModel[]>()
    for (const m of await publicModels()) if (m.architect_id && visible.has(m.architect_id)) byArch.set(m.architect_id, [...(byArch.get(m.architect_id) ?? []), m])
    const lists = [...byArch.values()]
    const rounds: HouseModel[] = []
    for (let k = 0; rounds.length < 4 && lists.some((l) => l.length > k); k++) for (const l of lists) if (l[k] && rounds.length < 4) rounds.push(l[k])
    ready = await Promise.all(
      rounds.map((m) => {
        const a = partnerIn(locale, visible.get(m.architect_id as string)!)
        const n = withoutExample(a.company_name)
        return dzOf(m, { name: n, latin: !fr && !arabic(n), slug: partnerSlug(a.ref), logo: a.logo_media_id })
      }),
    )
  }
  const dzList = designs.length ? designs : ready

  // العارض: كلّ تصميم بواجهاتو (تبويب لكلّ تصميم)، و«من خدمتو»
  const VIEW: Record<string, string> = { exterior: L('الواجهة', 'La façade'), plan3d: L('البلان 3D', 'Le plan 3D'), plan2d: L('البلان 2D', 'Le plan 2D'), interior: L('من الداخل', 'L’intérieur') }
  const m2 = L('م²', 'm²')
  const titleOf = (m: HouseModel) => (fr ? m.title_fr : m.title_ar)
  const gDesigns: DsGalleryItem[] = []
  const firstOf: number[] = []
  for (const d of dzList) {
    firstOf.push(gDesigns.length)
    for (const x of [...d.views, ...d.rest]) gDesigns.push({ src: sizedFile(`/api/files/model/${x.id}`, 1280), thumb: sizedFile(`/api/files/model/${x.id}`, 320), cap: `${VIEW[x.kind] ?? ''} · ${formatNumber(d.m.area_m2)} ${m2}`, group: titleOf(d.m), alt: `${titleOf(d.m)}: ${VIEW[x.kind] ?? ''}` })
  }
  const works = partner.media
  const workAlt = (caption: string | null) => caption || L(`من خدمة ${name}`, `Un travail de ${name}`)
  const gWorks: DsGalleryItem[] = works.map((m) => ({ src: sizedFile(`/api/files/partner/${m.id}`, 1280), thumb: sizedFile(`/api/files/partner/${m.id}`, 320), cap: m.caption ?? '', alt: workAlt(m.caption) }))

  const TYPES: Record<string, string> = { villa: L('فيلا', 'Villa'), maison: L('دار', 'Maison'), duplex: L('دوبلكس', 'Duplex'), appartement: L('شقّة', 'Appartement'), autre: L('نوع آخر', 'Autre') }
  const rooms = (n: number) => (fr ? `${n} chambre${n > 1 ? 's' : ''}` : `${n} ${n === 1 ? 'غرفة' : 'غرف'}`)
  const levels = (n: number) => (fr ? (n === 1 ? 'Un niveau' : `${n} niveaux`) : n === 1 ? 'طابق واحد' : `${n} طوابق`)
  const designsWord = (n: number) => (fr ? (n === 1 ? 'conception' : 'conceptions') : n === 1 ? 'تصميم' : 'تصاميم')
  const yearsWord = L('سنين خبرة', 'ans d’expérience')
  const cur = currencyLabel(locale)

  const dzCard = (d: Dz, i: number) => {
    const title = titleOf(d.m)
    const names = d.views.map((x) => VIEW[x.kind] ?? '')
    return (
      <li key={d.m.id} className="aq-dz-card" style={v({ '--k': i })} data-views={names.join('|')}>
        <button className="aq-dz-ph" type="button" data-dz={i} data-gtitle={d.who ? L('نماذج جاهزين', 'Modèles prêts') : undefined} aria-label={L(`شوف «${title}» من كلّ جيهة`, `Voir « ${title} » sous tous les angles`)}>
          <span className="aq-dz-views">
            {d.views.length ? (
              d.views.map((x, j) => <Api key={x.id} kind="model" id={x.id} sizes="(max-width: 760px) 46vw, 290px" alt={j ? '' : title} className={j ? undefined : 'is-on'} />)
            ) : (
              <span className="ds-aq-ph-none">
                <Ic3d name="blueprint" size={64} />
              </span>
            )}
          </span>
          <span className="aq-dz-m2">
            <b dir="ltr">{formatNumber(d.m.area_m2)}</b> {m2}
          </span>
          {names[0] && (
            <span className="aq-dz-view" data-vname>
              {names[0]}
            </span>
          )}
          {names.length > 1 && (
            <span className="aq-dz-dots" aria-hidden="true">
              {names.map((_, j) => (
                <i key={j} className={j ? undefined : 'is-on'} />
              ))}
            </span>
          )}
        </button>
        <div className="aq-dz-b">
          <h3>{title}</h3>
          <p className="aq-dz-meta">
            {TYPES[d.m.housing_type] ?? d.m.housing_type}
            {d.m.bedrooms !== null && (
              <>
                <i>·</i>
                {rooms(d.m.bedrooms)}
              </>
            )}
            <i>·</i>
            {levels(d.m.floors)}
          </p>
          {d.cost !== null && (
            <p className="aq-dz-cost">
              {L('الهيكل من ', 'Le gros œuvre dès ')}
              <b dir="ltr">{formatNumber(d.cost)}</b> {cur}
              <AmountWords amount={d.cost} locale={locale} className="ds-words" />
            </p>
          )}
          {d.who ? (
            <Link className="aq-dz-who" href={to(`/partenaires/${d.who.slug}`)}>
              <span>{d.who.logo && <Api kind="partner" id={d.who.logo} ws={[160]} sizes="22px" />}</span>
              {d.who.latin ? (
                <bdi lang="en" dir="ltr">
                  {d.who.name}
                </bdi>
              ) : (
                d.who.name
              )}
            </Link>
          ) : (
            <Link className="aq-dz-go" href={to(`/modeles/${d.m.slug}`)}>
              {L('في النماذج', 'Dans les modèles')}
              <Ico id="arrow" className="i" />
            </Link>
          )}
        </div>
      </li>
    )
  }
  const seeAll =
    moreDesigns.length > 0 ? (
      <p className="ds-aq-all">
        <Link id="architect-designs-all" className="aq-textlink" href={`${here}?tous=1#designs`}>
          {L('شوف الكلّ', 'Tout voir')} · <b dir="ltr">{formatNumber(allDesigns.length)}</b>
          <Ico id="arrow" className="i" />
        </Link>
      </p>
    ) : null

  // صور «من خدمتو»: المربّعات الفوق (ثلاثة، والباقي «+N»)، وكي ما فمّاش: الاختصاصات (صور توضيحية)
  const fill = [...specs, ...SPEC_KEYS.filter((k) => !specs.includes(k))]
  const d0 = designs[0]
  const directions = directionsHref(partner)
  const pin: MapPin[] =
    partner.lat !== null && partner.lng !== null
      ? [{ slug: partnerSlug(partner.ref), name, trade: t.partners.trades[partner.trade], icon: 'plan', lat: partner.lat, lng: partner.lng, place: zone, address: partner.address, phone: phone ? displayPhone(phone) : null, href: directions ?? `${here}#where` }]
      : []
  const coverage = [...new Set([zone, ...partner.branches.map((b) => zoneOf(b.governorate_code))].filter(Boolean))]
  const askPhoto = works.length ? { kind: 'partner' as const, id: works[works.length - 1].id } : null
  // الأقسام اللي جات مع main afcd229 (الخدمات وملفّ الأعمال): البلايص جاهزين، فارغين حتّى يتدمج — ArchitectPortfolio.tsx
  // TODO عند الدمج: services ← أسامي partner.mission_types باللغة · collections ← getArchitectCollections(partner.supplier_id, max_collections)
  // · projects ← getPartnerProjects(partner.supplier_id, 'portfolio', { maxProjects, maxPhotosPerProject }) في شكل DsProject
  const services: string[] = []
  const collections: string[] = []
  const projects: DsProject[] = []

  return (
    <>
      <PublicHeader locale={locale} t={t} path={`/partenaires/${partnerSlug(partner.ref)}`} overlay solid />
      <div className="ds ds-c-architecte">
        <main id="main" className="aq" data-aq>
          {/* ============ ARCHITECT: who they are, and their work at a glance ============ */}
          <section className="aq-hero" aria-labelledby="aq-name">
            <span className="pt-sun" aria-hidden="true" />
            <span className="pt-dotgrid" aria-hidden="true" />
            <div className="container">
              <nav className="aq-crumb" aria-label={L('وين إنت', 'Vous êtes ici')}>
                <Link href={to('/architectes')}>{L('كلّ المعماريين', 'Tous les architectes')}</Link>
                <i aria-hidden="true">/</i>
                <span>{L('معماري', 'Architecte')}</span>
                <i aria-hidden="true">/</i>
                <b data-crumb>{nameNode}</b>
              </nav>
              <div className="aq-hero-in">
                <div className="aq-id" data-id-card>
                  <div className="aq-id-top">
                    <span className="aq-logo">
                      {logo ? (
                        <Api kind="partner" id={logo} ws={[160, 320]} sizes="76px" eager />
                      ) : (
                        <span className="ds-aq-mono" aria-hidden="true">
                          {name.trim().charAt(0)}
                        </span>
                      )}
                    </span>
                    <div className="aq-tags">
                      <span className="aq-tag">
                        <Ic3d name="compass" size={22} eager />
                        {L('معماري', 'Architecte')}
                      </span>
                      <span className="aq-tag aq-tag--id" dir="ltr">
                        {partner.ref}
                      </span>
                      {example ? (
                        <span className="aq-tag aq-tag--ex" title={L('مكتب مثال عملناه نحنا، موش مكتب حقيقي', 'Bureau d’exemple créé par Al Labina, pas un vrai bureau')}>
                          {L('مثال', 'Exemple')}
                        </span>
                      ) : (
                        <span id={verified ? 'partner-verified' : undefined} className="aq-tag aq-tag--live" title={verified ? t.cat.verifiedHint : undefined}>
                          <i />
                          {verified ? L('موثّق', 'Vérifié') : L('ناشط', 'Actif')}
                        </span>
                      )}
                      {partner.featured && (
                        <span className="aq-tag ds-aq-tag-star">
                          <Ico id="star" className="i" />
                          {L('مميّز', 'À la une')}
                        </span>
                      )}
                    </div>
                  </div>
                  <h1 id="aq-name">{nameNode}</h1>
                  <p className="aq-meta">
                    {zone && (
                      <>
                        <Ico id="pin" />
                        {zone}
                        <i>·</i>
                      </>
                    )}
                    {L('شريك في اللّبنة', 'Partenaire Al Labina')}
                  </p>
                  {tagline && (
                    <p className="aq-line" id="partner-tagline" {...arText(tagline)}>
                      {tagline}
                    </p>
                  )}
                  {partner.tags.length > 0 && (
                    <ul className="ds-aq-kw" id="partner-tags" aria-label={t.fiche.keywords}>
                      {partner.tags.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  )}
                  <ul className="aq-stats">
                    <li>
                      {years !== null ? (
                        <b data-count={years} dir="ltr">
                          {years}
                        </b>
                      ) : (
                        <b>—</b>
                      )}
                      <span>{yearsWord}</span>
                    </li>
                    <li>
                      <b data-count={allDesigns.length} dir="ltr">
                        {allDesigns.length}
                      </b>
                      <span>{designsWord(allDesigns.length)}</span>
                    </li>
                    <li>
                      <b data-count={specs.length} dir="ltr">
                        {specs.length}
                      </b>
                      <span>{L('اختصاصات', 'spécialités')}</span>
                    </li>
                  </ul>
                  {specs.length > 0 && (
                    <ul className="aq-sp" aria-label={t.archi.specialtiesLabel}>
                      {specs.map((k) => (
                        <li key={k}>
                          <Link href={to(`/architectes?specialite=${k}`)}>
                            <span className="aq-sp-ic">
                              <Ic3d name={SPEC[k].ic} size={26} eager />
                            </span>
                            {specName(k)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {(perk.label || perk.text) && (
                    <p className="ds-aq-perk" id="partner-perk">
                      <b dir="auto">{perk.label || L('امتياز لحرفاء اللّبنة', 'Avantage clients Al Labina')}</b>
                      {perk.text && <span dir="auto">{perk.text}</span>}
                    </p>
                  )}
                  <div className="aq-acts" data-acts>
                    <a className="aq-btn aq-btn--y magnetic" href="#ask" data-ask>
                      <span>{L('استشيرو', 'Le consulter')}</span>
                      {SWAP}
                    </a>
                    {phone ? (
                      <>
                        <a className="aq-pill" href={telHref}>
                          <span>
                            <Ic3d name="phone" size={30} eager />
                          </span>
                          <bdi dir="ltr">{displayPhone(phone)}</bdi>
                        </a>
                        {wa && (
                          <a className="aq-pill aq-pill--wa" href={waHref} target="_blank" rel="noopener noreferrer" aria-label={L(`واتساب ${name}`, `WhatsApp ${name}`)}>
                            <span>{WA}</span>
                            {L('واتساب', 'WhatsApp')}
                          </a>
                        )}
                      </>
                    ) : (
                      <a className="aq-pill" href={companyPhoneHref()} aria-label={L('اسأل فريق اللّبنة', 'Demandez à l’équipe Al Labina')}>
                        <span>
                          <Ic3d name="phone" size={30} eager />
                        </span>
                        <bdi dir="ltr">{companyPhoneLabel()}</bdi>
                      </a>
                    )}
                  </div>
                  <div className="aq-acts2">
                    <ArchitectPick locale={locale} architectId={partner.supplier_id} back={here} name={name} latin={latin} logo={logo ? sizedFile(`/api/files/partner/${logo}`, 160) : null} />
                    {firstStage && (
                      <Link className="aq-mini" id="partner-stages" href={to('/brique-par-brique')}>
                        <Ic3d name="bricks" size={24} eager />
                        {L('«لبنة بلبنة» · ', '« Brique par brique » · ')}
                        {stageIds.length === 1 ? L('المرحلة ', 'étape ') : L('المراحل ', 'étapes ')}
                        <b dir="ltr">{stageList(stageIds)}</b>
                      </Link>
                    )}
                    <button className="aq-mini aq-mini--print" type="button" data-print>
                      <Ic3d name="laptop" size={24} eager />
                      {L('اطبع بطاقتو', 'Imprimer sa fiche')}
                    </button>
                  </div>
                  {example && (
                    <p className="aq-ex-note">
                      <b>{L('مثال', 'Exemple')}</b>
                      {L('المكتب هذا عملناه نحنا باش تشوف كيفاش تبان صفحة المعماري. الصور للفرجة، والطلبات توصل لفريق اللّبنة.', 'Nous avons créé ce bureau pour montrer à quoi ressemble la page d’un architecte. Les photos sont là pour l’exemple, et les demandes arrivent à l’équipe Al Labina.')}
                    </p>
                  )}
                </div>

                {/* the mosaic: their works, or what they draw when there are none yet */}
                {works.length > 0 ? (
                  <div className="aq-mosaic" data-mosaic>
                    {works.slice(0, 3).map((m, i) => (
                      <button key={m.id} className={`aq-tile${i === 0 ? ' aq-tile--big' : ''}`} type="button" data-gallery="works" data-index={i} style={v({ '--k': i })} aria-label={workAlt(m.caption)}>
                        <Api kind="partner" id={m.id} ws={i === 0 ? [640, 960, 1280] : [320, 640]} sizes={i === 0 ? '(max-width: 980px) 92vw, 560px' : '(max-width: 980px) 45vw, 270px'} eager alt={workAlt(m.caption)} />
                        {m.caption && <span className="aq-cap">{m.caption}</span>}
                        {i === 2 && works.length > 3 && (
                          <span className="aq-more" dir="ltr">
                            +{works.length - 3}
                          </span>
                        )}
                      </button>
                    ))}
                    {/* صورة وحدة ولّا زوز: نكمّلو المربّعات باختصاصاتو (صور توضيحية) */}
                    {fill.slice(0, Math.max(0, 3 - works.length)).map((k, j) => (
                      <a key={k} className="aq-tile" href="#works" style={v({ '--k': works.length + j })}>
                        <Local ph={SPEC[k].ph} sizes="(max-width: 980px) 45vw, 270px" eager />
                        <span className="aq-cap">
                          <span className="aq-cap-ic">
                            <Ic3d name={SPEC[k].ic} size={22} eager />
                          </span>
                          {specName(k)}
                        </span>
                      </a>
                    ))}
                    {d0 && (
                      <a className="aq-float aq-float--dz" href="#designs" style={v({ '--k': 3 })}>
                        <span className="aq-float-ph">{d0.views[0] && <Api kind="model" id={d0.views[0].id} ws={[160, 320]} sizes="64px" eager />}</span>
                        <span>
                          <b>
                            <span dir="ltr">{allDesigns.length}</span> {designsWord(allDesigns.length)}
                          </b>
                          <small>{L('جاهزين للفرجة', 'prêtes à voir')}</small>
                        </span>
                      </a>
                    )}
                    <span className="aq-float aq-float--ic" aria-hidden="true">
                      <Ic3d name="compass" size={58} eager />
                    </span>
                  </div>
                ) : (
                  <div className="aq-mosaic aq-mosaic--spec" data-mosaic>
                    {fill.slice(0, 4).map((k, i) => (
                      <a key={k} className="aq-tile" href="#works" style={v({ '--k': i })}>
                        <Local ph={SPEC[k].ph} sizes="(max-width: 980px) 45vw, 280px" eager />
                        <span className="aq-cap">
                          <span className="aq-cap-ic">
                            <Ic3d name={SPEC[k].ic} size={22} eager />
                          </span>
                          {specName(k)}
                        </span>
                      </a>
                    ))}
                    <span className="aq-ribbon">{L('صور توضيحية: هاذي الحاجات اللي يرسمها', 'Photos d’illustration : ce qu’il dessine')}</span>
                    {d0 ? (
                      <a className="aq-float aq-float--soon" href="#designs" style={v({ '--k': 4 })}>
                        <span className="aq-float-ic">
                          <Ic3d name="blueprint" size={40} eager />
                        </span>
                        <span>
                          <b>
                            <span dir="ltr">{allDesigns.length}</span> {designsWord(allDesigns.length)}
                          </b>
                          <small>{L('جاهزين للفرجة', 'prêtes à voir')}</small>
                        </span>
                      </a>
                    ) : (
                      <a className="aq-float aq-float--soon" href="#designs" style={v({ '--k': 4 })}>
                        <span className="aq-float-ic">
                          <Ic3d name="blueprint" size={40} eager />
                        </span>
                        <span>
                          <b>{L('تصاميمو جايين', 'Ses conceptions arrivent')}</b>
                          <small>{L('ما نشرش للتوّ', 'Rien de publié pour l’instant')}</small>
                        </span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          <nav className="aq-tabs" aria-label={L('أقسام صفحة المعماري', 'Sections de la page de l’architecte')}>
            <div className="container">
              <div className="aq-tabs-in">
                <a href="#designs" data-tab="designs">
                  <Ic3d name="blueprint" size={22} />
                  {L('التصاميم', 'Conceptions')}
                  <em>{allDesigns.length || ''}</em>
                </a>
                <a href="#works" data-tab="works">
                  <Ic3d name="trophy" size={22} />
                  {L('الخدمة', 'Travaux')}
                  <em>{works.length || ''}</em>
                </a>
                <a href="#where" data-tab="where">
                  <Ic3d name="pin" size={22} />
                  {L('وين تلقاه', 'Où le trouver')}
                </a>
                <a href="#trust" data-tab="trust">
                  <Ic3d name="shield" size={22} />
                  {L('الثقة', 'Confiance')}
                </a>
                <a className="aq-tab-cta" href="#ask" data-tab="ask">
                  <Ic3d name="headset" size={22} />
                  {L('استشيرو', 'Le consulter')}
                </a>
              </div>
            </div>
          </nav>

          <section className="aq-sec aq-designs" id="designs" aria-labelledby="aq-designs-t" data-animate>
            <div className="container">
              <header className="aq-sec-h">
                <h2 id="aq-designs-t">{L('تصاميمو', 'Ses conceptions')}</h2>
                {designs.length ? (
                  <p data-designs-sub>{L('كلّ تصميم بواجهتو، البلان متاعو ومن الداخل. حطّ الماوس ولا اضغط تشوفو من كلّ جيهة.', 'Chaque conception avec sa façade, son plan et son intérieur. Survolez ou touchez pour la voir sous tous les angles.')}</p>
                ) : (
                  <p data-designs-sub>{fr ? <>{nameNode} n’a pas encore publié ses conceptions. Dès qu’il les ajoute, elles apparaissent ici.</> : <>{nameNode} ما نشرش تصاميمو للتوّ. كي يزيدهم، يبانو هنا.</>}</p>
                )}
              </header>
              <div data-designs>
                {designs.length ? (
                  <>
                    <ul className="aq-dz" id="architect-designs">
                      {designs.slice(0, shownDesigns.length).map((d, i) => dzCard(d, i))}
                      {moreDesigns.length > 0 && (
                        <Suspense fallback={null}>
                          <WhenParam name="tous" value="1">
                            {designs.slice(shownDesigns.length).map((d, i) => dzCard(d, shownDesigns.length + i))}
                          </WhenParam>
                        </Suspense>
                      )}
                    </ul>
                    {/* «شوف الكلّ» يتحضّر مع الصفحة، ويتخبّى في المتصفّح كي يكون ?tous=1 */}
                    {seeAll && (
                      <Suspense fallback={seeAll}>
                        <WhenParam name="tous" value="1" otherwise={seeAll}>
                          {null}
                        </WhenParam>
                      </Suspense>
                    )}
                  </>
                ) : (
                  <>
                    <div className="aq-blank">
                      <div className="aq-blank-sheet" aria-hidden="true">
                        <ul>
                          {fill.slice(0, 4).map((k, i) => (
                            <li key={k} style={v({ '--k': i })}>
                              <span>
                                <Ic3d name={SPEC[k].ic} size={44} />
                              </span>
                              <b>{specName(k)}</b>
                            </li>
                          ))}
                        </ul>
                        <span className="aq-pencil">
                          <Ic3d name="compass" size={54} />
                        </span>
                      </div>
                      <div className="aq-blank-txt">
                        <h3>{L('تحبّ تصميم على قدّ أرضك؟', 'Une conception à la mesure de votre terrain ?')}</h3>
                        <p>{L('قلّو قدّاش أرضك، شنوّة تحبّ تبني وقدّاش عندك، وهو يرسملك. ولا تفرّج في نماذج جاهزين من معماريين آخرين.', 'Dites-lui la taille de votre terrain, ce que vous voulez bâtir et votre budget : il dessine pour vous. Ou regardez les modèles prêts d’autres architectes.')}</p>
                        <div className="aq-blank-acts">
                          <a className="aq-btn aq-btn--dark" href="#ask" data-ask="plan">
                            <span>{L('اطلب منو مخطّط', 'Lui demander un plan')}</span>
                            {SWAP}
                          </a>
                          <Link className="aq-textlink" href={to('/modeles')}>
                            {L('كلّ النماذج', 'Tous les modèles')}
                            <Ico id="arrow" className="i" />
                          </Link>
                        </div>
                      </div>
                    </div>
                    {ready.length > 0 && (
                      <>
                        <h3 className="aq-sub-h">{L('نماذج جاهزين من معماريين آخرين', 'Des modèles prêts d’autres architectes')}</h3>
                        <ul className="aq-dz aq-dz--others">{ready.map((d, i) => dzCard(d, i))}</ul>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>

          <section className="aq-sec aq-works" id="works" aria-labelledby="aq-works-t" data-animate>
            <div className="container">
              <header className="aq-sec-h">
                <h2 id="aq-works-t">{L('من خدمتو', 'Ses travaux')}</h2>
                {works.length ? (
                  <p data-works-sub>{example ? L('صور مثال، باش تشوف كيفاش تبان خدمة المعماري هنا.', 'Des photos d’exemple, pour voir à quoi ressemble le travail d’un architecte ici.') : L('صور من مشاريع كمّلهم.', 'Des photos de projets qu’il a terminés.')}</p>
                ) : (
                  <p data-works-sub>{fr ? <>{nameNode} n’a pas encore ajouté de photos de ses travaux. Dès qu’il en ajoute, vous les trouverez ici.</> : <>{nameNode} ما زادش تصاور من خدمتو للتوّ. كي يزيدهم، تلقاهم هنا.</>}</p>
                )}
              </header>
              <div data-works>
                {works.length > 0 && (
                  <ul className="aq-wk" id="partner-photos">
                    {works.map((m, i) => (
                      <li key={m.id} style={v({ '--k': i })}>
                        <button type="button" data-gallery="works" data-index={i}>
                          <Api kind="partner" id={m.id} sizes="(max-width: 760px) 46vw, 290px" alt={workAlt(m.caption)} />
                          {m.caption && <span className="aq-cap">{m.caption}</span>}
                          {example && <span className="aq-wk-ex">{L('مثال', 'Exemple')}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <ArchitectPortfolio locale={locale} collections={collections} projects={projects} />
              {specs.length > 0 && (
                <>
                  <h3 className="aq-sub-h">
                    {L('يرسم في', 'Il dessine')} <small>{L('صور توضيحية للاختصاص', 'Photos d’illustration de la spécialité')}</small>
                  </h3>
                  <ul className="aq-spec" data-spec>
                    {specs.map((k, i) => (
                      <li key={k} style={v({ '--k': i })}>
                        <Link href={to(`/architectes?specialite=${k}`)}>
                          <Local ph={SPEC[k].ph} sizes="(max-width: 760px) 46vw, 290px" />
                          <span className="aq-spec-t">
                            <span className="aq-cap-ic">
                              <Ic3d name={SPEC[k].ic} size={26} />
                            </span>
                            {specName(k)}
                          </span>
                          <small>
                            {L('معماريين آخرين', 'D’autres architectes')}
                            <span className="aq-spec-in">{` ${L('في', 'en')} ${specName(k)}`}</span>
                            <Ico id="arrow" className="i" />
                          </small>
                        </Link>
                      </li>
                    ))}
                    {specs.length % 2 === 1 && (
                      <li className="aq-spec-cta" style={v({ '--k': specs.length })}>
                        <a href="#ask" data-ask>
                          <Ic3d name="headset" size={64} />
                          <b>{L('مشروعك موش هوني؟', 'Votre projet n’est pas là ?')}</b>
                          <small>
                            {L('إسألو، يقلّك إذا يخدمو', 'Demandez-lui s’il le fait')}
                            <Ico id="arrow" className="i" />
                          </small>
                        </a>
                      </li>
                    )}
                  </ul>
                </>
              )}
              <ArchitectServices locale={locale} services={services} />
              {partner.presentation && partner.presentation !== tagline && (
                <div id="partner-about" className="ds-aq-about">
                  <h3 className="aq-sub-h">{L('على المكتب', 'À propos du bureau')}</h3>
                  <p {...arText(partner.presentation)}>{partner.presentation}</p>
                </div>
              )}
            </div>
          </section>

          <section className="aq-sec aq-info" aria-label={L('وين تلقاه، والثقة', 'Où le trouver, et la confiance')} data-animate>
            <div className="container aq-info-in">
              <article className="aq-where" id="where" aria-labelledby="aq-where-t">
                <header className="aq-card-h">
                  <span className="aq-card-ic">
                    <Ic3d name="pin" size={34} />
                  </span>
                  <h2 id="aq-where-t">{L('وين تلقاه', 'Où le trouver')}</h2>
                </header>
                {pin.length > 0 ? (
                  <div className="aq-map ds-aq-map-live" id="location">
                    <PartnersMap pins={pin} mode="single" className="ds-aq-leaflet" labels={{ open: t.shuraka.location.directions, loading: t.shuraka.map.loading, empty: t.shuraka.map.notOnMap }} />
                    {directions && (
                      <a className="aq-map-open" href={directions} target="_blank" rel="noopener noreferrer nofollow">
                        {L('حلّ الخريطة', 'Ouvrir la carte')}
                        <Ico id="external" className="i" />
                      </a>
                    )}
                  </div>
                ) : (
                  zone && (
                    <a className="aq-map ds-aq-map-none" id="location" href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${zone}, ${fr ? 'Tunisie' : 'تونس'}`)}`} target="_blank" rel="noopener noreferrer" aria-label={L('حلّ الخريطة في OpenStreetMap', 'Ouvrir la carte dans OpenStreetMap')}>
                      <span className="aq-map-pin">
                        <Ic3d name="pin" size={30} />
                        <b data-city>{zone}</b>
                      </span>
                      <span className="aq-map-open">
                        {L('حلّ الخريطة', 'Ouvrir la carte')}
                        <Ico id="external" className="i" />
                      </span>
                    </a>
                  )
                )}
                <ul className="aq-rows" data-where-rows>
                  {zone && (
                    <li>
                      <span>{L('المقرّ', 'Le siège')}</span>
                      <b>{zone}</b>
                    </li>
                  )}
                  {partner.address && (
                    <li>
                      <span>{L('العنوان', 'L’adresse')}</span>
                      <b {...arText(partner.address)}>{partner.address}</b>
                    </li>
                  )}
                  <li>
                    <span>{L('الهاتف', 'Le téléphone')}</span>
                    {phone ? (
                      <a href={telHref} dir="ltr">
                        {displayPhone(phone)}
                      </a>
                    ) : example ? (
                      <b>{L('مكتب مثال، ما عندوش نمرة', 'Bureau d’exemple, sans numéro')}</b>
                    ) : (
                      <a href={companyPhoneHref()}>
                        <bdi dir="ltr">{companyPhoneLabel()}</bdi> · {L('اللّبنة', 'Al Labina')}
                      </a>
                    )}
                  </li>
                  {coverage.length > 0 && (
                    <li>
                      <span>{L('يخدم في', 'Il travaille à')}</span>
                      <b>{coverage.map((c) => L(`ولاية ${c}`, c)).join(L('، ', ', '))}</b>
                    </li>
                  )}
                  {partner.opening_hours && (
                    <li>
                      <span>{t.fiche.hours}</span>
                      <b {...arText(partner.opening_hours)}>{partner.opening_hours}</b>
                    </li>
                  )}
                  {partner.website && (
                    <li>
                      <span>{L('الموقع', 'Le site')}</span>
                      <a href={partner.website} target="_blank" rel="noopener noreferrer nofollow" dir="ltr">
                        {partner.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                      </a>
                    </li>
                  )}
                  {partner.branches.map((b) => (
                    <li key={b.id}>
                      <span>{L('فرع', 'Une agence')}</span>
                      <b>
                        {[b.label, zoneOf(b.governorate_code), b.address].filter(Boolean).join(' · ')}
                        {b.phone && (
                          <>
                            {' · '}
                            <a href={`tel:+216${localDigits(b.phone) ?? ''}`} dir="ltr">
                              {displayPhone(localDigits(b.phone) ?? b.phone)}
                            </a>
                          </>
                        )}
                        {b.maps_url && (
                          <>
                            {' · '}
                            <a href={b.maps_url} target="_blank" rel="noopener noreferrer nofollow">
                              {t.fiche.map}
                            </a>
                          </>
                        )}
                      </b>
                    </li>
                  ))}
                </ul>
                {pin.length === 0 && zone && <p className="aq-note">{L('ما حطّش بلاصتو بالضبط على الخريطة للتوّ، هذي المدينة متاعو.', 'Il n’a pas encore placé son adresse exacte sur la carte : voici sa ville.')}</p>}
              </article>

              <article className="aq-trust" id="trust" aria-labelledby="aq-trust-t">
                <header className="aq-card-h">
                  <span className="aq-card-ic">
                    <Ic3d name="shield" size={34} />
                  </span>
                  <h2 id="aq-trust-t">{L('الثقة', 'La confiance')}</h2>
                </header>
                <ol className="aq-verify" aria-label={L('التوثيق مع اللّبنة', 'La vérification avec Al Labina')}>
                  <li className="is-done">
                    <span>{TICK}</span>
                    <b>{L('سجّل في اللّبنة', 'Inscrit sur Al Labina')}</b>
                  </li>
                  <li className={verified ? 'is-done' : 'is-now'}>
                    <span>{verified ? TICK : <i />}</span>
                    <b>{L('نثبّتو في الوثائق', 'Nous vérifions ses documents')}</b>
                  </li>
                  <li className={verified ? 'is-done' : undefined}>
                    <span>{verified && TICK}</span>
                    <b>{L('موثّق', 'Vérifié')}</b>
                  </li>
                </ol>
                <p className="aq-verify-t">
                  {verified
                    ? L('فريق اللّبنة ثبّت من الوثائق متاعو: العلامة «موثّق» على صفحتو.', 'L’équipe Al Labina a vérifié ses documents : sa page porte le badge « Vérifié ».')
                    : L('فريق اللّبنة ما ثبّتش من الوثائق متاعو للتوّ. كي يكمّل، تتبدّل العلامة لـ«موثّق».', 'L’équipe Al Labina n’a pas encore vérifié ses documents. Une fois fait, le badge passe à « Vérifié ».')}
                </p>
                <dl className="aq-facts">
                  <div>
                    <dt>{L('رقم الترسيم في هيئة المعماريين', 'N° d’inscription à l’Ordre des architectes')}</dt>
                    <dd>{partner.order_number ? <bdi dir="ltr">{partner.order_number}</bdi> : L('ما تعطاش للتوّ', 'Pas encore fourni')}</dd>
                  </div>
                  {firstStage && (
                    <div>
                      <dt>{L('في «لبنة بلبنة»', 'Dans « Brique par brique »')}</dt>
                      <dd>
                        <Link href={to('/brique-par-brique')}>
                          {stageIds.length === 1 ? L('المرحلة ', 'Étape ') : L('المراحل ', 'Étapes ')}
                          <b dir="ltr">{stageList(stageIds)}</b>
                          {stageIds.length === 1 && `${L(': ', ' : ')}${fr ? firstStage.title_fr : firstStage.title_ar}`}
                        </Link>
                      </dd>
                    </div>
                  )}
                  <div className="aq-facts-rev">
                    <dt>{L('تقييمات الحرفاء', 'Avis des clients')}</dt>
                    <dd>
                      <span className="aq-stars" aria-label={L('ما فمّاش تقييمات للتوّ', 'Pas encore d’avis')}>
                        {[0, 1, 2, 3, 4].map((k) => (
                          <svg key={k} className="aq-star" aria-hidden="true">
                            <use href="#i-star" />
                          </svg>
                        ))}
                      </span>
                      <small>{L('تجي كي يكمّلو الحرفاء مشاريعهم معاه. ما نكتبو حتّى تقييم قبل.', 'Ils viendront quand des clients auront terminé leur projet avec lui. Nous n’écrivons aucun avis avant.')}</small>
                    </dd>
                  </div>
                </dl>
              </article>
            </div>
          </section>

          {/* ============ consult the architect ============ */}
          <section className="aq-sec aq-ask" id="ask" aria-labelledby="aq-ask-t" data-animate>
            <div className="container">
              <div className="aq-ask-card">
                <figure className="aq-ask-ph">
                  <span className="aq-ask-img" data-ask-ph>
                    {askPhoto ? (
                      <Api kind={askPhoto.kind} id={askPhoto.id} ws={[640, 960]} sizes="(max-width: 980px) 100vw, 480px" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- صورة التصميم بنسخها
                      <img src="/ds/images/maison-640.webp" srcSet="/ds/images/maison-640.webp 640w, /ds/images/maison-1100.webp 1100w" sizes="auto, (max-width: 980px) 100vw, 480px" alt="" width={640} height={274} loading="lazy" decoding="async" />
                    )}
                  </span>
                  <figcaption>
                    <span className="aq-ask-logo" data-ask-logo>
                      {logo ? <Api kind="partner" id={logo} ws={[160]} sizes="52px" /> : <span className="ds-aq-mono">{name.trim().charAt(0)}</span>}
                    </span>
                    <span>
                      <b data-name>{nameNode}</b>
                      <small data-ask-meta>
                        {zone}
                        {zone && years !== null && <i>·</i>}
                        {years !== null && (
                          <>
                            <span dir="ltr">{years}</span> {yearsWord}
                          </>
                        )}
                      </small>
                    </span>
                    {specs.length > 0 && (
                      <ul data-ask-sp>
                        {specs.map((k) => (
                          <li key={k}>{specName(k)}</li>
                        ))}
                      </ul>
                    )}
                  </figcaption>
                  <span className="aq-ask-ic" aria-hidden="true">
                    <Ic3d name="blueprint" size={64} />
                  </span>
                </figure>
                <ArchitectAsk
                  locale={locale}
                  partner={partnerSlug(partner.ref)}
                  name={name}
                  latin={latin}
                  example={example}
                  wa={wa ?? `216${COMPANY.phone}`}
                  designs={allDesigns.map((m) => ({ slug: m.slug, title: titleOf(m) }))}
                  texts={flashTexts(t, ['consult_sent', 'architect_chosen'], ['choice_client_only', 'not_found', 'architect_gone', 'citizen_name', 'phone_invalid', 'human_check', 'form_busy', 'form_too_many', 'generic'])}
                />
              </div>
            </div>
          </section>

          {others.length > 0 && (
            <section className="aq-sec aq-others" aria-labelledby="aq-others-t" data-animate>
              <div className="container">
                <header className="aq-sec-h aq-sec-h--row">
                  <h2 id="aq-others-t">{L('معماريين آخرين', 'D’autres architectes')}</h2>
                  <Link className="aq-textlink" href={to('/architectes')}>
                    {L('الكلّ', 'Tous')}
                    <Ico id="arrow" className="i" />
                  </Link>
                </header>
                <ul className="aq-others-grid" data-others>
                  {others.map((row) => {
                    const x = partnerIn(locale, row)
                    const n = withoutExample(x.company_name)
                    const sp = x.specialties.filter((s) => SPEC[s])
                    const inner = x.trade !== 'architecte'
                    const what = sp.length ? sp.map(specName).join(' · ') : inner ? L('تصميم داخلي', 'Design intérieur') : ''
                    const place = zoneOf(x.governorate_code)
                    return (
                      <li key={x.supplier_id}>
                        <Link className="aq-oc" href={to(`/partenaires/${partnerSlug(x.ref)}`)}>
                          <span className="aq-oc-ph">
                            {x.cover ? <Api kind="partner" id={x.cover} sizes="(max-width: 760px) 46vw, 290px" /> : <Local ph={SPEC[sp[0] ?? (inner ? 'interieur' : 'maison')].ph} sizes="(max-width: 760px) 46vw, 290px" />}
                            {isExampleName(row.company_name) && <span className="aq-wk-ex">{L('مثال', 'Exemple')}</span>}
                          </span>
                          <span className="aq-oc-logo">{x.logo_media_id ? <Api kind="partner" id={x.logo_media_id} ws={[160]} sizes="48px" /> : <span className="ds-aq-mono">{n.trim().charAt(0)}</span>}</span>
                          <span className="aq-oc-b">
                            <b>
                              {!fr && !arabic(n) ? (
                                <bdi lang="en" dir="ltr">
                                  {n}
                                </bdi>
                              ) : (
                                n
                              )}
                            </b>
                            <small>
                              {inner ? L('معماري داخلي', 'Architecte d’intérieur') : L('معماري', 'Architecte')}
                              {place && (
                                <>
                                  <i>·</i>
                                  {place}
                                </>
                              )}
                            </small>
                            {what && <em>{what}</em>}
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </section>
          )}

          {/* the phone dock */}
          <div className="aq-dock" data-dock>
            <a className="aq-dock-ask" href="#ask" data-ask>
              <Ic3d name="blueprint" size={26} />
              {L('استشيرو', 'Le consulter')}
            </a>
            <a className="aq-dock-b" href={telHref} aria-label={phone ? L(`اتّصل بـ${name}`, `Appeler ${name}`) : L('اتّصل بفريق اللّبنة', 'Appeler l’équipe Al Labina')}>
              <Ic3d name="phone" size={28} />
            </a>
            <a className="aq-dock-b aq-dock-wa" href={waHref} target="_blank" rel="noopener noreferrer" aria-label={L('واتساب', 'WhatsApp')}>
              {WA}
            </a>
          </div>
          <ArchitectLive title={name} works={gWorks} designs={gDesigns} firstOf={firstOf} />
        </main>
      </div>
    </>
  )
}
