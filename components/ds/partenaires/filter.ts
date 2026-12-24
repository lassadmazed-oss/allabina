/**
 * «شركاء اللَّبنة»: الشريك كيف يوصل للمتصفّح، والفرز (match() في partenaires.js متاع التصميم). ملفّ بلا React باش
 * يتجرّب وحدو (tests/ds-b2-partenaires.test.ts).
 */

export type DirRow = {
  id: string
  slug: string
  name: string
  /** الشريك الحقيقي باسم لاتيني: الكلمة الأولى كبيرة والباقي صغير (pc-word في التصميم) */
  word: [string, string] | null
  example: boolean
  trade: string
  group: string
  /** ولاية المقرّ وولايات الفروع */
  zones: string[]
  hq: string | null
  city: string
  /** /api/files/… بلا ?w= */
  cover: string | null
  logo: string | null
  line: string
  count: number
  kind: 'items' | 'designs' | ''
  featured: boolean
  /** «شريك اللَّبنة» (24/12/2026): ثبّتو الفريق — الأوّل في القائمة (ترتيب getDirectory)، وبطاقتو بشريطة */
  top: boolean
  verified: boolean
  perk: string | null
  /** كلمات البحث، مطبّعة (normalizeSearch) وبلا تكرار */
  hay: string
  pin: { lat: number; lng: number; icon: string; address: string | null; phone: string | null } | null
}

export type DirState = { groupe: string; metier: string; zone: string; q: string; avantage: boolean; vedette: boolean }

/** الشريك يوافق الفرز؟ (`skipMetier`: لأعداد الأصناف، كيف match() في partenaires.js) */
export const fits = (p: DirRow, F: DirState, words: readonly string[], skipMetier = false): boolean =>
  (!F.groupe || p.group === F.groupe) &&
  (skipMetier || !F.metier || p.trade === F.metier) &&
  (!F.zone || p.zones.includes(F.zone)) &&
  (!F.avantage || !!p.perk) &&
  (!F.vedette || p.featured) &&
  words.every((x) => p.hay.includes(x))
