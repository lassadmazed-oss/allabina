import { formatNumber, ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'

/**
 * هوية الشركة التي تشغّل المنصّة — كما في مضمون السجلّ الوطني للمؤسسات الذي بعثه صاحب المشروع
 * (19/11/2026): عدد المضمون ER20260827687، تاريخ الاستخراج 30/10/2026.
 *
 * تُكتب في أسفل كلّ صفحة عمومية، في صفحتي «اتّصل بنا» و«سياسة الخصوصية»، وعلى الفواتير (ما لم
 * يُكتب غيرها في إعدادات الباكات). اسم الوكيل لا يُنشر: لا حاجة له في الموقع.
 *
 * الأرقام والحروف اللاتينية داخل النصّ العربي معزولة (`ltr`): «مكتب B02» و«3027» لا يتبادلان مكانهما.
 */
/**
 * تصويرة أوّل شاشة و«من نحن؟» — «نحطّو تصويرة حقيقية لفريق اللبنة في الورشة» (صاحب المشروع، 24/11/2026).
 *
 * التصويرة الحقيقية لم تصل بعد. ما في مكانها اليوم صورة حضيرة مصنوعة بـGemini (نفس صورة الواجهة
 * على الحاسوب): `isTeam: false` ← لا يُكتب تحتها ولا في وصفها أنّها فريق اللَّبنة، فلا نقدّم صورة مصنوعة
 * على أنّها ناس حقيقيين. يوم توصل: الملفّ في public/accueil، المسار هنا، و`isTeam: true`.
 */
export const TEAM_PHOTO: { src: string; isTeam: boolean; phone?: string } = { src: '/accueil/chantier-hero.webp', isTeam: false, phone: '/accueil/chantier-hero-phone.webp' }
// `phone`: نفس التصويرة مقصوصة من الوسط (1040 على 1125) — هي اللي تتعرض على تليفون أقلّ من 480 (app/globals.css).
// يوم تتبدّل التصويرة: تتبدّل النسخة المقصوصة معاها، ولّا تتنحّى `phone`.

export const COMPANY = {
  /** الاسم الاجتماعي كما في السجلّ */
  legalName: { ar: 'اللبنة للبناء والإعمار', fr: 'LABINA pour la Construction et la Reconstitution' },
  form: { ar: 'شركة ذات المسؤولية المحدودة', fr: 'Société à responsabilité limitée (SARL)' },
  /** رأس المال بالدينار */
  capital: 150000,
  /** المعرّف الوحيد في السجلّ الوطني للمؤسسات */
  rne: '2005254J',
  activity: { ar: 'أشغال البناء — مقاولات بناء', fr: 'Travaux de construction — entreprise de bâtiment' },
  activityCode: '4521',
  /** المقرّ الاجتماعي (وهو عنوان النشاط) */
  address: {
    ar: `شارع الهادي نويرة، عمارة لكوران، الطابق ${ltr('6')}، مكتب ${ltr('B02')}، ${ltr('3027')} صفاقس المدينة، صفاقس`,
    fr: 'Avenue Hédi Nouira, Immeuble La Couronne, 6e étage, bureau B02, 3027 Sfax Ville, Sfax',
  },
  /** العنوان القصير (بطاقة «المكتب» في أسفل الصفحة)؛ الكامل في /contact والفواتير */
  addressShort: { ar: 'شارع الهادي نويرة، صفاقس', fr: 'Avenue Hédi Nouira, Sfax' },
  city: { ar: 'صفاقس', fr: 'Sfax' },
  /** هاتف الشركة — أعطاه صاحب المشروع (20/11/2026)، وتبدّل 15/12/2026 (Saif: «change the phone number in the whole website 98 120 630») */
  phone: '98120630',
  email: 'contact@allabina.site',
  website: 'www.allabina.site',
} as const

/**
 * مكاتب اللَّبنة الثلاثة (صاحب المشروع، 08/12/2026: «دونك نزيدوهم في الصفحات الكل»). من 21/12/2026: صفاقس الأولى
 * (المقرّ الاجتماعي، المفتوح الوحيد)، وتونس وسوسة «قريبا» بلا عنوان ظاهر. صفاقس = المقرّ الاجتماعي (نفس `COMPANY.address`، والفواتير والوثائق المطبوعة تبقى عليه).
 * `address` بلا المدينة (المدينة عنوان البطاقة)؛ `officeAddress()` يرجّع العنوان كامل. الأرقام في العربي معزولة (`ltr`).
 * `map`: ما يتبعث لخرائط Google (بالفرنسي، بلا الطابق).
 */
export type Office = {
  key: 'tunis' | 'sousse' | 'sfax'
  city: { ar: string; fr: string }
  address: { ar: string; fr: string }
  seat: boolean
  /** «قريبا» (21/12/2026): المكتب موش مفتوح بعد — العنوان والخريطة ما يبانوش، المدينة برك بـ«قريبا» */
  soon: boolean
  map: string
}
export const OFFICES: readonly Office[] = [
  {
    key: 'sfax',
    city: { ar: 'صفاقس', fr: 'Sfax' },
    address: {
      ar: `شارع الهادي نويرة، عمارة لكوران، الطابق ${ltr('6')}، مكتب ${ltr('B02')}، ${ltr('3027')} صفاقس المدينة`,
      fr: 'Avenue Hédi Nouira, Immeuble La Couronne, 6e étage, bureau B02, 3027 Sfax Ville',
    },
    seat: true,
    soon: false,
    map: 'Avenue Hédi Nouira, Immeuble La Couronne, Sfax',
  },
  {
    key: 'tunis',
    city: { ar: 'تونس', fr: 'Tunis' },
    address: { ar: `إقامة دار المغاربية، الطابق ${ltr('2')}، البحيرة ${ltr('1')}`, fr: 'Résidence Dar El Magharibya, 2e étage, Lac 1' },
    seat: false,
    soon: true,
    map: 'Résidence Dar El Magharibya, Les Berges du Lac 1, Tunis',
  },
  {
    key: 'sousse',
    city: { ar: 'سوسة', fr: 'Sousse' },
    address: { ar: `عمارة شيماء، الطابق ${ltr('5')}، شارع ياسر عرفات، سهلول`, fr: 'Immeuble Chaima, 5e étage, avenue Yasser Arafat, Sahloul' },
    seat: false,
    soon: true,
    map: 'Immeuble Chaima, Avenue Yasser Arafat, Sahloul, Sousse',
  },
]

/** العنوان كامل بالمدينة: «…، سهلول، سوسة» (صفاقس = `COMPANY.address`) */
export const officeAddress = (o: Office, locale: Locale): string => `${o.address[locale]}${locale === 'fr' ? ', ' : '، '}${o.city[locale]}`
/** المكتب على خرائط Google */
export const officeMapHref = (o: Office): string => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.map)}`
const joinCities = (c: string[], locale: Locale): string => {
  if (c.length < 2) return c.join('')
  const head = c.slice(0, -1).join(locale === 'fr' ? ', ' : '، ')
  return locale === 'fr' ? `${head} et ${c[c.length - 1]}` : `${head} و${c[c.length - 1]}`
}
/** المدن اللي «قريبا»: «تونس وسوسة» / «Tunis et Sousse» */
export const soonCities = (locale: Locale): string => joinCities(OFFICES.filter((o) => o.soon).map((o) => o.city[locale]), locale)
/**
 * سطر المكاتب (صاحب المشروع، 21/12/2026: «نخليو صفاقس المقر الاجتماعي ونعملو سوسة وتونس قريبا»):
 * «صفاقس · قريبا تونس وسوسة» / «Sfax · bientôt Tunis et Sousse»
 */
export const officeCities = (locale: Locale): string => {
  const open = joinCities(OFFICES.filter((o) => !o.soon).map((o) => o.city[locale]), locale)
  const soon = soonCities(locale)
  if (!soon) return open
  return locale === 'fr' ? `${open} · bientôt ${soon}` : `${open} · قريبا ${soon}`
}

/** الهاتف كما يُقرأ: «98 120 630»، ورابط الاتّصال به من الخارج */
export const companyPhoneLabel = (): string => `${COMPANY.phone.slice(0, 2)} ${COMPANY.phone.slice(2, 5)} ${COMPANY.phone.slice(5)}`
export const companyPhoneHref = (): string => `tel:+216${COMPANY.phone}`
/** واتساب الشركة (نفس الرقم، «فيه واتساب» — صاحب المشروع، 05/12/2026)، برسالة جاهزة */
export const companyWhatsappHref = (text = ''): string => `https://wa.me/216${COMPANY.phone}${text ? `?text=${encodeURIComponent(text)}` : ''}`

/** رأس المال مكتوباً: «150 000 دينار» */
export function capitalLabel(locale: Locale): string {
  const n = formatNumber(COMPANY.capital)
  return locale === 'fr' ? `${n} dinars` : `${n} دينار`
}

/**
 * البائع على فاتورة الباك: ما كُتب في إعدادات الباكات، وإلّا هوية الشركة.
 * «المعرّف الجبائي» = المعرّف الوحيد في السجلّ ما لم يُكتب المعرّف الجبائي الكامل.
 */
export function sellerOf(settings: { seller_name: string | null; seller_tax_id: string | null; seller_address: string | null }, locale: Locale) {
  return {
    name: settings.seller_name ?? COMPANY.legalName[locale],
    taxId: settings.seller_tax_id ?? COMPANY.rne,
    address: settings.seller_address ?? COMPANY.address[locale],
  }
}
