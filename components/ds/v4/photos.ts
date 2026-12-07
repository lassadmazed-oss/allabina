/**
 * تصاور التصميم في public/ds/images (avif + webp بعروض مختلفة، كيما allabina-desing/images). V4، 07/12/2026: كلّ
 * صفحة من غير توأم تاخذ تصاورها من هوني، بالعروض اللي موجودة فعلاً (الاختبار يتثبّت اللي الملفّات موجودة).
 * w/h: قياس أكبر نسخة (للنسبة برك، الـCSS يعطي الحجم).
 */
export const PHOTOS = {
  'chantier-hero': { widths: [640, 960, 1440, 2000], w: 2000, h: 1125, avif: true },
  'chantier-3': { widths: [640, 1000], w: 1000, h: 563, avif: true },
  apropos: { widths: [640, 960, 1300], w: 1300, h: 813, avif: true },
  immeuble: { widths: [640, 900], w: 900, h: 563, avif: true },
  maison: { widths: [640, 1100, 1800], w: 1800, h: 771, avif: true },
  'phase-equip': { widths: [520, 800, 1200], w: 1200, h: 800, avif: true },
  'phase-finish': { widths: [520, 800, 1200], w: 1200, h: 900, avif: true },
  'phase-structure': { widths: [520, 800, 1200], w: 1200, h: 800, avif: true },
  'proj-building': { widths: [480, 800, 1200], w: 1200, h: 800, avif: true },
  'proj-cafe': { widths: [480, 800], w: 800, h: 1200, avif: true },
  'proj-extension': { widths: [480, 800], w: 800, h: 665, avif: true },
  'proj-house': { widths: [480, 800, 1200], w: 1200, h: 800, avif: true },
  'proj-immeuble': { widths: [480, 800, 1200], w: 1200, h: 800, avif: true },
  'proj-renovation': { widths: [480, 800], w: 800, h: 665, avif: true },
  'proj-shop': { widths: [480, 800], w: 800, h: 1200, avif: true },
  'proj-villa': { widths: [480, 800, 1200], w: 1200, h: 1800, avif: true },
  'tile-garden': { widths: [560], w: 560, h: 700, avif: false },
  'tile-interior': { widths: [450], w: 450, h: 563, avif: false },
} as const satisfies Record<string, { widths: readonly number[]; w: number; h: number; avif: boolean }>

export type PhotoName = keyof typeof PHOTOS

export const photoFile = (name: PhotoName, width: number, ext: 'webp' | 'avif'): string => `/ds/images/${name}-${width}.${ext}`
