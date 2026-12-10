/**
 * صورة من /api/files بالمقاس اللي تتعرض بيه (السرعة، 25/11/2026).
 *
 * الصور تتخزّن كيما رفعوها (1200 بيكسل، قرابة 100 كيلو)، وأغلبها يتعرض صغير: شعار 56 بيكسل، بطاقة 300.
 * الخادم يصغّرها مرّة (?w=…، webp)، والـCDN يحفظ النسخة الصغيرة (lib/cdn-cache.ts). المتصفّح ياخو المقاس اللي
 * يلزمو من srcSet حسب الشاشة. الصورة الأصلية تقعد على نفس الرابط بلا ?w (للفتح كاملة).
 *
 * المقاسات محدودة (IMAGE_WIDTHS): حتّى واحد ما ينجّم يخدّم الخادم بمقاسات على كيفو.
 */

export const IMAGE_WIDTHS = [160, 320, 640, 960, 1280] as const
export type ImageWidth = (typeof IMAGE_WIDTHS)[number]

export function isImageWidth(value: number): value is ImageWidth {
  return (IMAGE_WIDTHS as readonly number[]).includes(value)
}

/**
 * - thumb: شعار ولّا صورة صغيرة (حتّى 80 بيكسل)
 * - small: صورة صغيرة في قائمة (حتّى 160 بيكسل)
 * - card: بطاقة في شبكة (ثلث الشاشة على الحاسوب، الشاشة كاملة على التليفون)
 * - half: نصّ الشاشة على الحاسوب
 * - wide: الشاشة كاملة
 */
const PRESETS = {
  thumb: { src: 160, set: [] as ImageWidth[], sizes: undefined },
  small: { src: 320, set: [] as ImageWidth[], sizes: undefined },
  card: { src: 640, set: [320, 640, 960] as ImageWidth[], sizes: '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw' },
  half: { src: 960, set: [640, 960, 1280] as ImageWidth[], sizes: '(min-width: 1024px) 50vw, 100vw' },
  wide: { src: 1280, set: [640, 960, 1280] as ImageWidth[], sizes: '(min-width: 1280px) 1200px, 100vw' },
} satisfies Record<string, { src: ImageWidth; set: ImageWidth[]; sizes: string | undefined }>

export type ImagePreset = keyof typeof PRESETS

/**
 * بطاقة في سطر يدور (الإشهارات والنماذج في الصفحة الرئيسية): عرضها ثابت `w-64 sm:w-72 lg:w-[22rem]`، موش الشاشة كاملة.
 * بلاش هذا، تليفون 375 ياخو 960 بيكسل لبطاقة عرضها 256 (04/12/2026، السرعة): بيه ياخو 640، قرابة النصّ في الوزن.
 *
 * في التليفون 13rem موش 16rem (السرعة 12، 04/12/2026): البطاقة عرضها 16rem (256)، أمّا التليفونات اللي شاشتها أدقّ
 * (2.625 و3 بيكسل في النقطة) كانت تاخو 960 (256 × 3 = 768). بـ13rem تاخو 640: 2.5 بيكسل في النقطة، ما يبانش الفرق
 * والوزن قرابة النصّ. تليفون بـ2 بيكسل ياخو 640 كيما قبل.
 */
export const ROLL_CARD_SIZES = '(min-width: 1024px) 22rem, (min-width: 640px) 18rem, 13rem'

/** حدود Tailwind (sm 40rem … xl 80rem)، من الأعرض للأضيق: `sizes` ياخو أوّل شرط يصحّ */
const GRID_BREAKPOINTS = { xl: 1280, lg: 1024, md: 768, sm: 640 } as const

/**
 * `sizes` لشبكة صور حسب عدد الأعمدة في كلّ عرض (السرعة 12، 04/12/2026). الإعداد `card` يفرض الشاشة كاملة في
 * التليفون، والشبكات اللي فيها جوز صور في السطر كانت تاخو 960 لصورة عرضها 155 (صفحة قصّة نجاح: 23 صورة، 1.9 ميغا).
 * مثال: `gridSizes({ base: 2, md: 3 })` = «(min-width: 768px) 33vw, 50vw» لـ`grid-cols-2 md:grid-cols-3`.
 */
export function gridSizes(cols: { base: number } & Partial<Record<keyof typeof GRID_BREAKPOINTS, number>>): string {
  const wide = (Object.keys(GRID_BREAKPOINTS) as (keyof typeof GRID_BREAKPOINTS)[])
    .filter((k) => cols[k])
    .map((k) => `(min-width: ${GRID_BREAKPOINTS[k]}px) ${Math.round(100 / (cols[k] as number))}vw`)
  return [...wide, `${Math.round(100 / cols.base)}vw`].join(', ')
}

/** بطاقة في `.rail` (قصص النجاح في الصفحة الرئيسية): 78 في المية على التليفون، ومن بعد جوز ولّا ثلاثة في السطر */
export const RAIL_CARD_SIZES = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 78vw'

/** «أفكار» في الصفحة الرئيسية: شبكة بجوز على التليفون وأربعة على الحاسوب؛ الكبيرة تاخو جوز خانات */
export const IDEA_SIZES = { big: '(min-width: 1024px) 50vw, 100vw', small: '(min-width: 1024px) 25vw, 50vw' }

/**
 * «اختار ما يدخل دارك» (/choix) — السرعة 15 (05/12/2026): الشبكة جنب عمود الترشيح (17rem) في حاوية 72rem، ثلاثة في
 * السطر بـ265 بيكسل. `card` يقول «33vw» (475 في شاشة 1440) فكانت تتحمّل 640 لبطاقة 265: 735 كيلو تصاور في الحاسوب.
 * عمود واحد ← جوز من sm ← عمود الترشيح يطلع على الجنب من lg ← ثلاثة من xl (الحاوية مسكّرة على 1120).
 */
export const CATALOGUE_CARD_SIZES = '(min-width: 1280px) 17rem, (min-width: 1024px) calc(50vw - 10.5rem), (min-width: 640px) calc(50vw - 1.5rem), calc(100vw - 2rem)'

/** «العروض» (/offres، بلبنات التصميم 07/12/2026): حاوية التصميم (1240، حواشي 28 ثمّ 18 في التليفون)، ثلاثة في السطر من 1000 (383 بيكسل)، زوز من 641 */
export const OFFER_CARD_SIZES = '(min-width: 1296px) 24rem, (min-width: 1000px) calc(34vw - 2rem), (min-width: 641px) calc(50vw - 2.25rem), calc(100vw - 2.25rem)'

/** نفس الرابط بالمقاس — كان موش من /api/files يرجع كيما هو */
export function sizedFile(url: string, width: ImageWidth): string {
  if (!url.startsWith('/api/files/')) return url
  return `${url}${url.includes('?') ? '&' : '?'}w=${width}`
}

/**
 * نفس الروابط بنسخة AVIF (السرعة S2، 10/12/2026): «…?w=640 640w, …» ← «…?w=640&f=avif 640w, …»، لـ<source type="image/avif">
 * قدّام نفس الـ<img> (WebP). رابط موش من /api/files ولّا بلا ?w يقعد كيما هو.
 */
export function avifSet(set: string): string {
  return set.replace(/(\/api\/files\/[^\s,?]+\?[^\s,]*?\bw=\d+)(?![^\s,]*\bf=)/g, '$1&f=avif')
}

/** src وsrcSet وsizes لصورة <img>. `sizes`: كان الصورة تتعرض بعرض آخر من متاع المقاس (صورة حذا النصّ…) */
export function fileImage(url: string, preset: ImagePreset, sizes?: string): { src: string; srcSet?: string; sizes?: string } {
  const p = PRESETS[preset]
  if (!url.startsWith('/api/files/')) return { src: url }
  return {
    src: sizedFile(url, p.src),
    ...(p.set.length ? { srcSet: p.set.map((w) => `${sizedFile(url, w)} ${w}w`).join(', '), sizes: sizes ?? p.sizes } : {}),
  }
}
