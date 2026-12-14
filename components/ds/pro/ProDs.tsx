import AmountWords from '@/components/AmountWords'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import ProLive from '@/components/ds/pro/ProLive'
import { PRO_TRADES, type ProPack, type ProPic, type ProTrade } from '@/components/ds/pro/pro-data'
import { articleIn, hasArabic } from '@/lib/french-text'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { currencyLabel, formatNumber, formatPercent, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { coverOf } from '@/lib/models'
import { isTrade, isUnlimited, launchLeft, launchOpen, packAudience, packFitsAudience, packPeriods, periodPrice, type Trade } from '@/lib/partners'
import { publicCatalogue, publicDirectory, publicLaunchOffer, publicModels, publicPackSettings, publicPacks, publicPartner, publicTrialOffer } from '@/lib/public-cache'

/**
 * «اللّبنة للشركاء» (/pro) = pro.html متاع التصميم كيما هو (07/12/2026، «use every design I made exactly… a full remake»):
 * نفس الأقسام بنفس الترتيب ونفس الكلاسات والحركة — الواجهة بالتليفون، «وين يلقاك اللي يبني؟»، الخطوات الثلاثة، الباكات
 * في سطر، حيط الأصناف والبطاقة الأخيرة. الحركة (pro.js) في ProLive.
 *
 * المربوط بالقاعدة: الباكات وأسوامها (بالشهر وبالعام، والتخفيض السنوي) من «الباكات والأثمان» حسب كلّ صنف، أرخص سوم
 * في «من … في الشهر»، عرض الانطلاق (يبان كان محلول، كيف LaunchOfferCard)، عدد الأصناف وأساميها (lib/partners.ts)، وتصاور
 * المثال: قطع الكاتالوج المنشورة بأسوامها، النماذج المنشورة بمساحتها، وتصاور المعماريين الداخليين — وكي ما فمّاش، تصاور
 * التصميم. زدنا: المبلغ بالحروف تحت كلّ سوم، «فضاء شركتي» للّي عندو شركة، عرض الانطلاق، والجملة كي ما فمّا حتّى باك.
 * الصفحة مخبّية (بلا جلسة): الحساب يجي في المتصفّح.
 */

/** أيقونات التصميم لكلّ صنف (ALB_METIERS في partners-data.js)، بترتيبو — حيط الأصناف يدور بيهم */
const WALL: [Trade, string][] = [
  ['architecteinterieur', 'palette'],
  ['architecte', 'blueprint'],
  ['revetement', 'floor'],
  ['materiaux', 'bricks'],
  ['menuiserie', 'door'],
  ['mobilier', 'house'],
  ['aluminium', 'door'],
  ['eclairage', 'bulb'],
  ['vitrerie', 'shop'],
  ['jardin', 'tree'],
  ['peinture', 'paint'],
  ['sanitaire', 'faucet'],
  ['cuisine', 'faucet'],
  ['briques', 'bricks'],
  ['salledebain', 'faucet'],
  ['ciment', 'bricks'],
  ['incendie', 'shield'],
  ['electromenager', 'laptop'],
  ['domotique', 'laptop'],
  ['parquet', 'floor'],
  ['solaire', 'bulb'],
  ['fauxplafond', 'paint'],
  ['banque', 'wallet'],
  ['portails', 'door'],
  ['blindees', 'shield'],
  ['beton', 'crane'],
  ['chauffage', 'faucet'],
  ['assainissement', 'faucet'],
  ['ventilation', 'house'],
  ['tuyauterie', 'faucet'],
  ['fer', 'toolbox'],
  ['gardecorps', 'wall'],
  ['dressing', 'door'],
  ['decoration', 'paint'],
  ['marbre', 'floor'],
  ['carriere', 'bricks'],
  ['resine', 'floor'],
  ['volets', 'door'],
  ['chauffeeau', 'faucet'],
  ['clotures', 'wall'],
  ['pvc', 'door'],
  ['isolation', 'wall'],
  ['etancheite', 'shield'],
  ['couverture', 'house'],
  ['securite', 'shield'],
  ['climatisation', 'house'],
  ['piscine', 'tree'],
  ['prefabrique', 'crane'],
  ['ascenseur', 'crane'],
  ['pompes', 'faucet'],
  ['electricite', 'bulb'],
  ['adjuvants', 'toolbox'],
]

/** تصاور التصميم (public/ds/images) كي القاعدة ما فيهاش مثال لصنف */
const local = (file: string, title: string): ProPic => ({ src: `/ds/images/${file}`, src2x: `/ds/images/${file}`, title, price: null, unit: null, area: null })
const fromFile = (url: string, title: string, extra: Partial<ProPic> = {}): ProPic => ({ src: sizedFile(url, 320), src2x: sizedFile(url, 640), title, price: null, unit: null, area: null, ...extra })

export default async function ProDs({ locale }: { locale: Locale }) {
  const t = getDict(locale)
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const [allPacks, settings, offer, catalogue, models, directory, trial] = await Promise.all([
    publicPacks(),
    publicPackSettings(),
    publicLaunchOffer(),
    publicCatalogue(undefined, undefined),
    publicModels(),
    publicDirectory(undefined, undefined, undefined),
    publicTrialOffer(),
  ])
  // تصاور المعماريين الداخليين: أعمال أوّل ثلاثة ظاهرين
  const interiors = await Promise.all(
    directory
      .filter((x) => x.trade === 'architecteinterieur')
      .slice(0, 3)
      .map((x) => publicPartner(x.ref)),
  )

  /* ---------- the phone's sample pictures (packs-data.js pics), from the database ---------- */
  const fallback: Record<ProTrade, ProPic[]> = {
    fournisseur: [local('px/tiles-trad-480.webp', L('جليز تقليدي', 'Carrelage traditionnel')), local('px/breaker-panel-480.webp', L('تابلو كهرباء', 'Tableau électrique')), local('px/concrete-pour-480.webp', L('بيطون جاهز', 'Béton prêt à l’emploi')), local('px/phase-finish-480.webp', L('تشطيب', 'Finitions'))],
    architecte: [local('px/proj-house-480.webp', L('دار بطابق', 'Maison à étage')), local('px/proj-extension-480.webp', L('توسعة', 'Extension')), local('px/immeuble-480.webp', L('عمارة', 'Immeuble')), local('px/maison-900.webp', L('فيلا', 'Villa'))],
    architecteinterieur: [local('px/phase-finish-480.webp', L('صالون', 'Salon')), local('px/tiles-trad-480.webp', L('بيت استحمام', 'Salle de bain')), local('px/apropos-480.webp', L('استقبال مكتب', 'Accueil de bureau')), local('proj-shop-480.webp', L('محلّ', 'Boutique'))],
    banque: [],
  }
  const withCover = catalogue.filter((a) => a.cover).slice(0, 6)
  const supplierPics = withCover.map((a) => {
    const x = articleIn(locale, a)
    return fromFile(`/api/files/partner/${a.cover}`, x.name, { price: a.price, unit: t.choices.unit[a.quantity_mode] })
  })
  const modelPics = models
    .map((m) => ({ m, cover: coverOf(m.images) }))
    .filter((x) => x.cover)
    .slice(0, 6)
    .map(({ m, cover }) => fromFile(`/api/files/model/${cover?.id}`, locale === 'fr' ? m.title_fr : m.title_ar, { area: m.area_m2 }))
  const interiorPics = interiors
    .flatMap((p) => (p ? p.media.map((m) => ({ m, name: p.company_name })) : []))
    .slice(0, 6)
    .map(({ m, name }) => fromFile(`/api/files/partner/${m.id}`, m.caption && !(locale === 'fr' && hasArabic(m.caption)) ? m.caption : name))
  const pics: Record<ProTrade, ProPic[]> = {
    fournisseur: supplierPics.length >= 4 ? supplierPics : [...supplierPics, ...fallback.fournisseur].slice(0, 6),
    architecte: modelPics.length >= 4 ? modelPics : [...modelPics, ...fallback.architecte].slice(0, 6),
    architecteinterieur: interiorPics.length >= 4 ? interiorPics : [...interiorPics, ...fallback.architecteinterieur].slice(0, 6),
    // البنك: تصاور التصميم (ما عندناش «عروض تمويل» في القاعدة)
    banque: [
      local('px/proj-house-480.webp', L('قرض بناء دار', 'Prêt construction')),
      local('px/maison-900.webp', L('شراء أرض وبناء', 'Terrain et construction')),
      local('px/proj-extension-480.webp', L('قرض توسعة', 'Prêt extension')),
      local('px/immeuble-480.webp', L('تمويل عمارة', 'Financer un immeuble')),
      local('px/apropos-480.webp', L('مرافقة المشروع', 'Accompagnement du projet')),
      local('px/proj-building-480.webp', L('قرض تهيئة', 'Prêt aménagement')),
    ],
  }

  /* ---------- the packs per trade, from «الباكات والأثمان» ---------- */
  // الباكات اللي تتباع (كيف «افتح شركتك»)؛ باك بسوم صفر (داخلي، موش للبيع) ما يتعرضش هنا
  const sold = allPacks.filter((p) => !p.is_free && packPeriods(p).length > 0 && (p.monthly_price > 0 || (p.annual_price ?? 0) > 0))
  const packs = Object.fromEntries(
    PRO_TRADES.map((k) => [
      k,
      sold
        .filter((p) => packFitsAudience(p, packAudience(k)))
        .map<ProPack>((p) => ({
          code: p.code,
          name: nameOf(locale, p),
          monthly: p.sells_monthly ? p.monthly_price : null,
          year: p.sells_annual ? periodPrice(p, 'year', settings.annual_discount_rate) : null,
          photos: Number.isFinite(p.max_photos) ? p.max_photos : -1,
          pieces: isUnlimited(p.max_articles) ? -1 : p.max_articles,
          featured: p.featured,
          extras: [
            ...((p.welcome_free_months ?? 0) > 0 ? [packOfferText(locale).welcome(p.welcome_free_months ?? 0)] : []),
            ...(k === 'fournisseur' || k === 'banque'
              ? [packOfferText(locale).branches(p.branches_included ?? 0, (p.branch_monthly_price ?? 0) > 0 ? `${formatNumber(p.branch_monthly_price ?? 0, Number.isInteger(p.branch_monthly_price ?? 0) ? 0 : 3)} ${currencyLabel(locale)}` : null)].filter((x): x is string => !!x)
              : []),
          ],
        })),
    ]),
  ) as Record<ProTrade, ProPack[]>
  const monthly = sold.filter((p) => p.sells_monthly && p.monthly_price > 0).map((p) => p.monthly_price)
  const from = monthly.length ? Math.min(...monthly) : null
  const cur = currencyLabel(locale)
  const rate = settings.annual_discount_rate

  // العناصر اللي تتعدّى لـProLive (facts، launch) بمفتاح: تجي من الخادم «lazy» وتتحطّ وسط أولاد بلاصة في المتصفّح، وبلا
  // مفتاح React يحسبها قائمة («Each child in a list should have a unique key»)
  const facts = (
    <ul key="facts" className="po-facts">
      <li data-up style={v({ '--d': '.3s' })}>
        <span className="po-fact-ic">
          <Ic3d name="shop" size={38} />
        </span>
        <b>{L('صفحة بإسمك', 'Une page à votre nom')}</b>
        <span>{L('قطعك، خدمتك وتصاورك', 'Vos articles, vos réalisations, vos photos')}</span>
      </li>
      <li data-up style={v({ '--d': '.36s' })}>
        <span className="po-fact-ic">
          <Ic3d name="shield" size={38} />
        </span>
        <b>{L('علامة «موثّق»', 'Le badge « Vérifiée »')}</b>
        <span>{L('فريق اللّبنة يثبّت شركتك', 'L’équipe Al Labina vérifie votre entreprise')}</span>
      </li>
      <li data-up style={v({ '--d': '.42s' })}>
        <span className="po-fact-ic">
          <Ic3d name="toolbox" size={38} />
        </span>
        <b>{L('قطع وأعمال', 'Articles et réalisations')}</b>
        <span>{L('الحريف يختار منهم ويطلبك', 'Le client choisit et vous contacte')}</span>
      </li>
      {from !== null && (
        <li id="pro-from" data-up style={v({ '--d': '.48s' })}>
          <span className="po-fact-ic">
            <Ic3d name="coins" size={38} />
          </span>
          <b>
            {L('من ', 'Dès ')}
            <bdi>{Number.isInteger(from) ? formatNumber(from) : formatNumber(from, 3)}</bdi> {L(`${cur} في الشهر`, `${cur} par mois`)}
          </b>
          <AmountWords amount={from} locale={locale} className="ds-words" />
          <span>{rate > 0 ? L(`وعام كامل بتخفيض ${formatPercent(rate)}`, `et ${formatPercent(rate)} de remise pour une année entière`) : L('بالشهر ولا بالعام', 'Au mois ou à l’année')}</span>
        </li>
      )}
      {/* «جرّب 3 شهور ببلاش» (Saif 14/12/2026): تعوّض شهور الترحيب — للمزوّدين برك */}
      {trial && (
        <li id="pro-trial" data-up style={v({ '--d': '.54s' })}>
          <span className="po-fact-ic">
            <Ic3d name="medal" size={38} />
          </span>
          <b>{packOfferText(locale).trialTitle(trial.months)}</b>
          <span>
            {L('للمزوّدين', 'Pour les fournisseurs')} · {packOfferText(locale).trialShort}
          </span>
        </li>
      )}
    </ul>
  )

  // عرض الانطلاق (كيف LaunchOfferCard): الشروط من «الباكات والأثمان»، ولا كلمة كان مسكّر. 100 % = «N أشهر بلاش»
  const s = t.proSpace
  const launch = launchOpen(offer) ? (
    <p key="launch" id="launch-offer" className="po-launch" data-up style={v({ '--d': '.21s' })}>
      <span className="po-launch-ic">
        <Ic3d name="trophy" size={30} eager />
      </span>
      <span>
        <b>{s.launchEyebrow}</b>
        <span>
          {offer.rate >= 100 ? (
            <>
              <bdi>{formatQuantity(offer.months)}</bdi> {s.freeMonths} <bdi>{formatQuantity(offer.slots)}</bdi> {s.partnersUnit}
            </>
          ) : (
            <>
              <bdi>{ltr(`−${formatQuantity(offer.rate)} %`)}</bdi> {s.discountOn} <bdi>{formatQuantity(offer.months)}</bdi> {s.monthsFor} <bdi>{formatQuantity(offer.slots)}</bdi> {s.partnersUnit}
            </>
          )}
        </span>
        <small>
          {s.leftA} <bdi>{formatQuantity(launchLeft(offer))}</bdi> {s.leftB} <bdi>{formatQuantity(offer.slots)}</bdi>
        </small>
      </span>
    </p>
  ) : null

  /* ---------- «وين يلقاك اللي يبني؟»: one big card + four per trade (data-for) ---------- */
  const img = (p: ProPic | undefined, file: string, big = false) => {
    const src = p ? (big ? p.src2x : p.src) : `/ds/images/${file}`
    // eslint-disable-next-line @next/next/no-img-element -- صورة مثال من /api/files ولّا صورة التصميم
    return <img className="po-wc-img" src={src} alt="" width={big ? 640 : 320} height={big ? 480 : 240} loading="lazy" decoding="async" />
  }
  type Card = { for: ProTrade; href?: string; pic: React.ReactNode; ic: string; b: string; small: string; big?: boolean }
  const P = pics
  const cards: Card[] = [
    { for: 'fournisseur', big: true, href: to('/choix'), pic: img(P.fournisseur[P.fournisseur.length - 1], 'px/tiles-trad-1200.webp', true), ic: 'toolbox', b: L('كتالوج الاختيارات', 'Le catalogue des choix'), small: L('قطعك بتصاورها وأسوامها، والحريف يختار منها اللي يدخل لدارو.', 'Vos articles avec photos et prix ; le client choisit ce qui entre dans sa maison.') },
    { for: 'fournisseur', href: to('/annuaire'), pic: img(undefined, 'proj-shop-480.webp'), ic: 'addressbook', b: L('دليل الشركات', 'L’annuaire des entreprises'), small: L('شعارك وغلافك مع شركات صنفك.', 'Votre logo et votre couverture avec les entreprises de votre activité.') },
    { for: 'fournisseur', href: to('/commencer'), pic: img(undefined, 'px/apropos-480.webp'), ic: 'calculator', b: L('«مشروعي» والديفي', '« Mon projet » et le devis'), small: L('القطعة اللي يختارها تدخل للديفي متاعو.', 'L’article choisi entre dans son devis.') },
    { for: 'fournisseur', pic: img(undefined, 'px/chantier-4-480.webp'), ic: 'mail', b: L('طلبات الحرفاء', 'Les demandes des clients'), small: L('توصل لفضاءك، مع شنوّة يحبّ.', 'Elles arrivent dans votre espace, avec ce qu’il veut.') },
    { for: 'fournisseur', href: to(''), pic: img(undefined, 'px/immeuble-480.webp'), ic: 'megaphone', b: L('الصفحة الأولى', 'La page d’accueil'), small: L('قطعك تدور في واجهة الشركاء.', 'Vos articles défilent dans la vitrine des partenaires.') },
    { for: 'architecte', big: true, href: to('/architectes'), pic: img(P.architecte[0], 'px/proj-house-1200.webp', true), ic: 'addressbook', b: L('«اختار معماريك»', '« Choisissez votre architecte »'), small: L('بلاصتك مع المعماريين، باختصاصاتك، قدّام اللي يلوّج على معماري لدارو.', 'Votre place parmi les architectes, avec vos spécialités, devant celui qui cherche un architecte pour sa maison.') },
    { for: 'architecte', href: to('/modeles'), pic: img(P.architecte[1], 'px/proj-extension-480.webp'), ic: 'blueprint', b: L('معرض النماذج', 'La galerie des modèles'), small: L('تصاميمك بإسمك وشعارك.', 'Vos plans à votre nom, avec votre logo.') },
    { for: 'architecte', pic: img(P.architecte[2], 'px/immeuble-480.webp'), ic: 'palette', b: L('تصاور مشاريعك', 'Les photos de vos projets'), small: L('خدمتك تتكلّم عليك في صفحتك.', 'Votre travail parle pour vous, sur votre page.') },
    { for: 'architecte', pic: img(undefined, 'px/apropos-480.webp'), ic: 'mail', b: L('طلبات الاستشارة', 'Les demandes de consultation'), small: L('توصل لفضاءك مباشرة.', 'Elles arrivent directement dans votre espace.') },
    { for: 'architecte', href: to(''), pic: img(undefined, 'px/immeuble-480.webp'), ic: 'megaphone', b: L('الصفحة الأولى', 'La page d’accueil'), small: L('تصاورك تدور في واجهة الشركاء.', 'Vos photos défilent dans la vitrine des partenaires.') },
    { for: 'architecteinterieur', big: true, href: to('/architectes?type=interieur'), pic: img(P.architecteinterieur[0], 'px/phase-finish-900.webp', true), ic: 'addressbook', b: L('«اختار معماريك»', '« Choisissez votre architecte »'), small: L('بلاصتك مع المعماريين الداخليين، قدّام اللي يحضّر لتهيئة دارو ولا محلّو.', 'Votre place parmi les architectes d’intérieur, devant celui qui aménage sa maison ou son local.') },
    { for: 'architecteinterieur', pic: img(P.architecteinterieur[1], 'px/tiles-trad-480.webp'), ic: 'palette', b: L('تصاور مشاريعك', 'Les photos de vos projets'), small: L('صالونات، كوجينات، محلّات…', 'Salons, cuisines, boutiques…') },
    { for: 'architecteinterieur', pic: img(P.architecteinterieur[2], 'px/apropos-480.webp'), ic: 'mail', b: L('طلبات الاستشارة', 'Les demandes de consultation'), small: L('توصل لفضاءك مباشرة.', 'Elles arrivent directement dans votre espace.') },
    { for: 'architecteinterieur', pic: img(P.architecteinterieur[3], 'proj-shop-480.webp'), ic: 'phone', b: L('نمرتك ظاهرة', 'Votre numéro visible'), small: L('الحريف يكلّمك من صفحتك.', 'Le client vous appelle depuis votre page.') },
    { for: 'architecteinterieur', href: to(''), pic: img(undefined, 'px/immeuble-480.webp'), ic: 'megaphone', b: L('الصفحة الأولى', 'La page d’accueil'), small: L('تصاورك تدور في واجهة الشركاء.', 'Vos photos défilent dans la vitrine des partenaires.') },
    { for: 'banque', big: true, href: to('/financement'), pic: img(undefined, 'px/maison-900.webp', true), ic: 'wallet', b: L('«موّل دارك»', '« Financez votre maison »'), small: L('بلاصتك في الصفحة اللي يجيها كلّ واحد يلوّج كيفاش يموّل بناية دارو.', 'Votre place sur la page de tous ceux qui cherchent comment financer leur maison.') },
    { for: 'banque', pic: img(undefined, 'px/proj-house-480.webp'), ic: 'mail', b: L('طلبات التمويل', 'Les demandes de financement'), small: L('توصل لفضاءك بالمبلغ والمدّة.', 'Elles arrivent dans votre espace, avec montant et durée.') },
    { for: 'banque', pic: img(undefined, 'px/proj-building-480.webp'), ic: 'palette', b: L('تصاور مؤسّستك', 'Les photos de votre établissement'), small: L('فروعك وعروضك في صفحتك.', 'Vos agences et vos offres sur votre page.') },
    { for: 'banque', pic: img(undefined, 'px/apropos-480.webp'), ic: 'phone', b: L('نمرتك ظاهرة', 'Votre numéro visible'), small: L('الحريف يكلّمك من صفحتك.', 'Le client vous appelle depuis votre page.') },
    { for: 'banque', href: to(''), pic: img(undefined, 'px/immeuble-480.webp'), ic: 'megaphone', b: L('الصفحة الأولى', 'La page d’accueil'), small: L('تصاورك تدور في واجهة الشركاء.', 'Vos photos défilent dans la vitrine des partenaires.') },
  ]
  let i = 0
  let last: ProTrade | null = null
  const where = cards.map((c, k) => {
    i = c.for === last ? i + 1 : 0
    last = c.for
    const body = (
      <>
        {c.pic}
        <span className="po-wc-ic">
          <Ic3d name={c.ic} size={52} />
        </span>
        <span className="po-wc-t">
          <b>{c.b}</b>
          <small>{c.small}</small>
        </span>
        {c.href && (
          <span className="po-wc-go" aria-hidden="true">
            <Ico id="arrow" className="i" />
          </span>
        )}
      </>
    )
    const cls = `po-wc${c.big ? ' po-wc--big' : ''}`
    return c.href ? (
      <a key={k} className={cls} href={c.href} data-for={c.for} style={v({ '--i': i })}>
        {body}
      </a>
    ) : (
      <div key={k} className={cls} data-for={c.for} style={v({ '--i': i })}>
        {body}
      </div>
    )
  })

  /* ---------- every trade that can open a company (a moving wall) ---------- */
  const wallTrades = WALL.filter(([k]) => isTrade(k))
  const half = Math.ceil(wallTrades.length / 2)
  const row = (list: [Trade, string][], copy: string) =>
    list.map(([k, ic]) => (
      <li key={`${copy}-${k}`}>
        <span className="po-mq-ic">
          <Ic3d name={ic} size={28} />
        </span>
        {t.partners.trades[k]}
      </li>
    ))
  const wall = (
    <>
      <p className="po-mq-t" data-up>
        <b>{wallTrades.length}</b> {L('صنف ينجمو يحلّو شركة في اللّبنة، من البيطون للإنارة', 'activités peuvent ouvrir une entreprise sur Al Labina, du béton à l’éclairage')}
      </p>
      <div className="po-mq" aria-label={L('الأصناف اللي تنجم تحلّ بيها شركتك', 'Les activités possibles pour votre entreprise')}>
        <ul className="po-mq-row" style={v({ '--s': '70s' })}>
          {row(wallTrades.slice(0, half), 'a')}
          {row(wallTrades.slice(0, half), 'a2')}
        </ul>
        <ul className="po-mq-row po-mq-row--b" style={v({ '--s': '80s' })} aria-hidden="true">
          {row(wallTrades.slice(half), 'b')}
          {row(wallTrades.slice(half), 'b2')}
        </ul>
      </div>
    </>
  )

  return (
    <div className="ds ds-c-pro">
      <main id="main" className="po">
        <ProLive locale={locale} pics={pics} packs={packs} where={<>{where}</>} facts={facts} launch={launch} wall={wall} phone={{ href: companyPhoneHref(), label: companyPhoneLabel() }} />
      </main>
    </div>
  )
}
