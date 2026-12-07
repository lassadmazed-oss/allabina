import type { PriceWatchCat } from '@/lib/hasiba-data'

/**
 * «مرصد الأسوام»: اللي في التصميم (prix.html) وما هوش في القاعدة — تصويرة كلّ مادّة، اسمها القصير في الشريط اللي يدور،
 * البطاقات الثلاثة فوق الصور، وتصويرة وجملة كلّ قسم. المادّة تتعرف باسمها العربي الأصلي (اللي جا مع البرنامج): كي الإدارة
 * تزيد مادّة ولّا تبدّل اسمها، تاخذ تصويرة قسمها واسمها هي (قبل القوس).
 *
 * التصاور: سياسة الأمان متاع الموقع (CSP، img-src 'self') ما تخلّيش تصاور Unsplash ولا تصاور الإنتاج
 * (www.allabina.site/api/files/…) اللي في التصميم — كلّ وحدة منهم تبدّلت بأقرب تصويرة من تصاور التصميم المحلّية (public/ds).
 */

export type PxPhoto = { src: string; srcSet: string; w: number; h: number }

const px = (name: string, widths: number[], src: number, w: number, h: number, dir = '/ds/images/px'): PxPhoto => ({
  src: `${dir}/${name}-${src}.webp`,
  srcSet: widths.map((x) => `${dir}/${name}-${x}.webp ${x}w`).join(', '),
  w,
  h,
})

export const PX_PHOTOS = {
  chantierHero: px('chantier-hero', [240, 480, 900, 1600], 480, 480, 270),
  chantierHeroWide: px('chantier-hero', [240, 900, 1600], 900, 900, 506),
  chantierHeroTab: px('chantier-hero', [240, 480], 480, 480, 270),
  concretePour: px('concrete-pour', [240, 480, 900], 480, 480, 720),
  calcHaykal: px('calc-haykal', [240, 308], 308, 308, 308),
  chantier1: px('chantier-1', [240, 480, 900], 480, 480, 360),
  chantier2: px('chantier-2', [240, 480, 700], 480, 480, 640),
  chantier2Tab: px('chantier-2', [240, 480], 480, 480, 640),
  chantier3: px('chantier-3', [240, 480, 1000], 480, 480, 270),
  chantier4: px('chantier-4', [240, 480, 700], 480, 480, 480),
  breakerPanel: px('breaker-panel', [240, 480, 900], 480, 480, 360),
  breakerPanelTab: px('breaker-panel', [240, 480], 480, 480, 360),
  phaseEquip: px('phase-equip', [240, 480, 1600], 480, 480, 320),
  phaseFinish: px('phase-finish', [240, 480, 900], 480, 480, 360),
  phaseStructure: px('phase-structure', [240, 480, 900], 480, 480, 320),
  tilesTrad: px('tiles-trad', [240, 480, 1200], 480, 480, 320),
  tilesTradTab: px('tiles-trad', [240, 480], 480, 480, 320),
  projExtension: px('proj-extension', [240, 480, 1600], 480, 480, 399),
  maison: px('maison', [240, 900, 1800], 900, 900, 386),
  immeuble: px('immeuble', [640, 900], 640, 640, 400, '/ds/images'),
  projBuilding: px('proj-building', [480, 800, 1200], 480, 480, 320, '/ds/images'),
  projRenovation: px('proj-renovation', [480, 800], 480, 480, 399, '/ds/images'),
  tileInterior: px('tile-interior', [450], 450, 450, 563, '/ds/images'),
  apropos: px('apropos', [240, 480, 900, 1300], 480, 480, 300),
} satisfies Record<string, PxPhoto>
export type PxPhotoKey = keyof typeof PX_PHOTOS

export type PxRow = { photo: PxPhotoKey; pos?: string; short_ar: string; short_fr: string }

/** المادّة باسمها العربي الأصلي ← تصويرتها في التصميم واسمها القصير (الشريط). «*» = تبدّلت (CSP) */
export const PX_ROWS: Record<string, PxRow> = {
  'إسمنت رمادي عادي CEM II 32.5': { photo: 'projRenovation', short_ar: 'إسمنت CEM II', short_fr: 'Ciment CEM II' }, // * Unsplash
  'إسمنت عالي المقاومة ومقاوم للأملاح HRS': { photo: 'concretePour', pos: 'center 35%', short_ar: 'إسمنت HRS', short_fr: 'Ciment HRS' },
  'حديد البناء عالي الالتصاق (Rond à Béton)': { photo: 'calcHaykal', short_ar: 'حديد البناء', short_fr: 'Rond à béton' }, // * Unsplash
  'خرسانة جاهزة للإستعمال (Béton BPE)': { photo: 'chantier3', short_ar: 'خرسانة جاهزة', short_fr: 'Béton BPE' },
  'كالات الخرسانة (Cales à béton / Distanciers)': { photo: 'calcHaykal', short_ar: 'كالات الخرسانة', short_fr: 'Cales à béton' },
  'البلوك الإسمنتي المضغوط & الآجور الأحمر': { photo: 'chantier2', pos: 'center 40%', short_ar: 'بلوك وآجور', short_fr: 'Agglos et briques' },
  'الرمل المغسول والقرش (4/15 و 15/25)': { photo: 'projExtension', short_ar: 'رمل وقرش', short_fr: 'Sable et gravier' }, // * Unsplash
  'عزل مائي للأسطح Derbigum SP4 (4mm)': { photo: 'maison', short_ar: 'عزل السطح SP4', short_fr: 'Étanchéité SP4' }, // * Unsplash
  'أطقم صحية وخلاطات مياه (SOPAL / SANIMED)': { photo: 'phaseEquip', short_ar: 'الصحّي والخلّاطات', short_fr: 'Sanitaires et mitigeurs' }, // * صورة شريك
  'كوابل كهربائية (Chakira / Tunisie Câbles)': { photo: 'breakerPanel', short_ar: 'كوابل الضوء', short_fr: 'Câbles électriques' },
  'مكيفات Inverter وسخان شمسي PROSOL': { photo: 'projBuilding', short_ar: 'مكيّف وسخّان شمسي', short_fr: 'Clim et chauffe-eau' }, // * Unsplash
  'جليز بورسلان محلي ومستورد وفايونس': { photo: 'chantier4', short_ar: 'جليز بورسلان', short_fr: 'Grès cérame' },
  'رخام تالة التونسي وطاولات الكوارتز': { photo: 'tileInterior', short_ar: 'رخام وكوارتز', short_fr: 'Marbre et quartz' }, // * صورة شريك
  'نوافذ ألمنيوم TPR و PVC بالبلار المزدوج': { photo: 'immeuble', short_ar: 'شبابيك ألمنيوم', short_fr: 'Fenêtres alu' }, // * صورة شريك
  'الأبواب الداخلية، المصفحة والتونسية': { photo: 'tilesTrad', short_ar: 'الأبواب', short_fr: 'Portes' }, // * صورة شريك
  'أسقف جبس BA13 (Knauf) والدهن الكامل': { photo: 'phaseFinish', short_ar: 'جبس ودهن', short_fr: 'Plâtre et peinture' },
  'يومية معلّم بنّاي / كوفرجي وخدام حضيرة': { photo: 'chantier1', pos: 'center 30%', short_ar: 'يومية البنّاي', short_fr: 'Journée de maçon' },
  'يد عاملة هيكل أسود بالمتر المربع المسقف': { photo: 'phaseStructure', short_ar: 'يد عاملة هيكل', short_fr: 'Main-d’œuvre gros œuvre' },
  'أتعاب الدراسات، قيس الأراضي وسبر التربة': { photo: 'apropos', short_ar: 'الدراسات وسبر التربة', short_fr: 'Études et sondage de sol' },
}

/** كلّ قسم: تصويرتو الكبيرة، تصويرة التبويب، وجملتو (التصميم) */
export const PX_GROUPS: Record<PriceWatchCat, { photo: PxPhotoKey; tab: PxPhotoKey; ar: string; fr: string }> = {
  gros: { photo: 'chantierHeroWide', tab: 'chantierHeroTab', ar: 'الإسمنت، الحديد، الخرسانة والبلوك: العظم متاع الدار.', fr: 'Ciment, acier, béton et agglos : l’ossature de la maison.' },
  tech: { photo: 'phaseEquip', tab: 'breakerPanelTab', ar: 'الماء، الضوء، العزل والتكييف: الدار اللي تعيش.', fr: 'Eau, électricité, étanchéité et climatisation : la maison qui vit.' },
  fin: { photo: 'tilesTrad', tab: 'tilesTradTab', ar: 'الجليز، الرخام، النوافذ، الأبواب والدهن: الوجه اللي يتشاف.', fr: 'Carrelage, marbre, fenêtres, portes et peinture : ce qui se voit.' },
  mo: { photo: 'projExtension', tab: 'chantier2Tab', ar: 'يوميات الحضيرة، الهيكل بالمتر والدراسات قبل ما تبدأ.', fr: 'Journées de chantier, gros œuvre au m² et études avant de commencer.' },
}

/** حيط الصور في الواجهة: ستّة تصاور (التصميم: px-w1…px-w6) — w2، w3، w5 و w6 تبدّلو (CSP) */
export const PX_WALL: { photo: PxPhotoKey; pos?: string; eager: boolean }[] = [
  { photo: 'chantier3', pos: 'center 60%', eager: true },
  { photo: 'projRenovation', eager: true },
  { photo: 'calcHaykal', eager: true },
  { photo: 'tilesTrad', eager: false },
  { photo: 'phaseFinish', eager: false },
  { photo: 'projExtension', eager: false },
]

/** البطاقات الثلاثة فوق الصور: أوّل سوم متاع مادّة (باسمها الأصلي)، بوحدتها */
export const PX_TAGS: { cls: string; row: string; ar: string; fr: string; per_ar: string; per_fr: string }[] = [
  { cls: 'px-tag--a', row: 'إسمنت رمادي عادي CEM II 32.5', ar: 'إسمنت 50kg', fr: 'Ciment 50 kg', per_ar: '', per_fr: '' },
  { cls: 'px-tag--b', row: 'حديد البناء عالي الالتصاق (Rond à Béton)', ar: 'حديد البناء', fr: 'Rond à béton', per_ar: '/طن', per_fr: '/t' },
  { cls: 'px-tag--c', row: 'جليز بورسلان محلي ومستورد وفايونس', ar: 'جليز محلي', fr: 'Grès local', per_ar: '/م²', per_fr: '/m²' },
]

/** الاسم القصير لمادّة جديدة: قبل القوس، وثلاث كلمات على الأكثر */
export const shortName = (name: string): string => {
  const base = name.replace(/\s*\(.*$/, '').trim()
  const words = base.split(/\s+/)
  return words.length > 3 ? words.slice(0, 3).join(' ') : base
}
