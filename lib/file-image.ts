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
 */
export const ROLL_CARD_SIZES = '(min-width: 1024px) 22rem, (min-width: 640px) 18rem, 16rem'

/** بطاقة في `.rail` (قصص النجاح في الصفحة الرئيسية): 78 في المية على التليفون، ومن بعد جوز ولّا ثلاثة في السطر */
export const RAIL_CARD_SIZES = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 78vw'

/** «أفكار» في الصفحة الرئيسية: شبكة بجوز على التليفون وأربعة على الحاسوب؛ الكبيرة تاخو جوز خانات */
export const IDEA_SIZES = { big: '(min-width: 1024px) 50vw, 100vw', small: '(min-width: 1024px) 25vw, 50vw' }

/** نفس الرابط بالمقاس — كان موش من /api/files يرجع كيما هو */
export function sizedFile(url: string, width: ImageWidth): string {
  if (!url.startsWith('/api/files/')) return url
  return `${url}${url.includes('?') ? '&' : '?'}w=${width}`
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
