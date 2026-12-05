import 'server-only'
import { cache } from 'react'
import { HASIBA_DEFAULTS, normalizeParams, type HasibaParams } from '@/lib/hasiba'
import { sb } from '@/lib/supabase'

/**
 * إعداد «الحاسبة الذكية» من القاعدة (hasiba_settings، صفّ واحد): مفتاحها، وأرقامها اللي تتبدّل من الإدارة.
 * بلا صفّ (قاعدة قبل الترحيل): الحاسبة مسكّرة وأرقام ملفّو تقعد للعرض في الإدارة برك — المحاكي القديم يخدم كيف قبل.
 */
export type HasibaConfig = {
  enabled: boolean
  params: HasibaParams
  updatedAt: string | null
  /** القاعدة ما جاوبتش (أوديت 05/12/2026): الإدارة ما تكتب شيء فوقها، والزائر ما يتحفظلوش */
  failed?: boolean
}

/** كي القراءة تفشل: الحاسبة مسكّرة للطلب هذا برك (المحاكي القديم)، وأرقام ملفّو للعرض */
export const HASIBA_FALLBACK: HasibaConfig = { enabled: false, params: HASIBA_DEFAULTS, updatedAt: null, failed: true }

/** ترمي كي القاعدة ما تجاوبش — باش الفشل ما يتحفظش (lib/public-cache.ts) وما يتكتبش فوقو (lib/actions/hasiba.ts) */
export async function loadHasiba(): Promise<HasibaConfig> {
  const { data, error } = await sb().from('hasiba_settings').select('enabled, params, updated_at').eq('id', true).maybeSingle()
  if (error) throw new Error(`hasiba_settings: ${error.code ?? 'read failed'}`)
  if (!data) return { enabled: false, params: HASIBA_DEFAULTS, updatedAt: null }
  return { enabled: !!data.enabled, params: normalizeParams(data.params), updatedAt: (data.updated_at as string | null) ?? null }
}

export async function readHasiba(): Promise<HasibaConfig> {
  try {
    return await loadHasiba()
  } catch {
    return HASIBA_FALLBACK
  }
}

// للزوّار والحساب: publicHasiba في lib/public-cache.ts (محفوظ، ويتفرّغ كي الإدارة تسجّل — revalidatePublic)

/** للإدارة: ديما آخر حالة */
export const getHasibaFresh = cache(readHasiba)

// ── «مرصد الأسعار» (price_watch): الجدول العمومي، يتبدّل من الإدارة ──

export const PRICE_WATCH_CATS = ['gros', 'tech', 'fin', 'mo'] as const
export type PriceWatchCat = (typeof PRICE_WATCH_CATS)[number]
export type PriceWatchRow = {
  id: string
  cat: PriceWatchCat
  name_ar: string
  name_fr: string | null
  spec_ar: string | null
  spec_fr: string | null
  unit_ar: string | null
  unit_fr: string | null
  price_ar: string
  price_fr: string | null
  note_ar: string | null
  note_fr: string | null
  material_id: string | null
  sort: number
  is_active: boolean
  updated_at: string
}

const PRICE_WATCH_COLUMNS =
  'id, cat, name_ar, name_fr, spec_ar, spec_fr, unit_ar, unit_fr, price_ar, price_fr, note_ar, note_fr, material_id, sort, is_active, updated_at'

/** ترمي كي القاعدة ما تجاوبش (للحافظة العمومية: الفشل ما يتحفظش) */
export async function loadPriceWatch(all: boolean): Promise<PriceWatchRow[]> {
  let q = sb().from('price_watch').select(PRICE_WATCH_COLUMNS).order('cat').order('sort').order('created_at')
  if (!all) q = q.eq('is_active', true)
  const { data, error } = await q
  if (error) throw new Error(`price_watch: ${error.code ?? 'read failed'}`)
  const order = (c: string) => PRICE_WATCH_CATS.indexOf(c as PriceWatchCat)
  return ((data ?? []) as PriceWatchRow[]).sort((a, b) => order(a.cat) - order(b.cat) || a.sort - b.sort)
}

/** قاعدة قبل الترحيل ولّا ما جاوبتش: الصفحة تقول «ما فمّاش أسوام» عوض ما تطيح */
export async function readPriceWatch(all: boolean): Promise<PriceWatchRow[]> {
  try {
    return await loadPriceWatch(all)
  } catch {
    return []
  }
}

// للزوّار (السطور الظاهرة برك): publicPriceWatch في lib/public-cache.ts
/** للإدارة: الكلّ، حتّى المخبّي */
export const getPriceWatchAll = cache(() => readPriceWatch(true))

// ── «دليل الشركات»: الجهات اللي الإدارة حطّتها في الدليل (partner_prospects.in_directory) ──
// للعموم: الاسم العمومي، النشاط، الاختصاص، الولاية والعنوان — لا تليفون، لا إيميل، لا اسم شخص، لا سوم.

export const DIRECTORY_CATS = ['beton_gros', 'sanitaire_finition', 'menuiserie_verre', 'ingenierie'] as const
export type DirectoryCat = (typeof DIRECTORY_CATS)[number]
export type DirectoryEntry = {
  id: string
  name: string
  badge_ar: string | null
  badge_fr: string | null
  category: DirectoryCat
  governorate_code: string | null
  address: string | null
  /** الصفحة الفرنسية (20270323090000_annuaire_fr): فارغ ← الاسم العمومي / الولاية بالفرنسي برك */
  name_fr: string | null
  address_fr: string | null
  /** كي الشركة ولّات شريك ظاهر: مرجع صفحتها /partenaires/[ref] */
  partner_ref: string | null
}

/** ترمي كي القاعدة ما تجاوبش (للحافظة العمومية: الفشل ما يتحفظش) */
export async function loadDirectory(): Promise<DirectoryEntry[]> {
  const { data, error } = await sb()
    .from('partner_prospects')
    .select('id, directory_name, directory_name_fr, directory_badge_ar, directory_badge_fr, directory_category, directory_address, directory_address_fr, governorate_code, supplier_id')
    .eq('in_directory', true)
    .order('directory_name')
  if (error) throw new Error(`partner_prospects: ${error.code ?? 'read failed'}`)
  if (!data) return []
  const supplierIds = data.map((r) => r.supplier_id as string | null).filter((id): id is string => !!id)
  const refs = new Map<string, string>()
  if (supplierIds.length) {
    // partner_directory = الشركاء الظاهرين (حساب مفعّل): الحساب المسكّر ما يتربطش
    const { data: partners } = await sb().from('partner_directory').select('supplier_id, ref').in('supplier_id', supplierIds)
    for (const p of partners ?? []) refs.set(p.supplier_id as string, p.ref as string)
  }
  return data
    .filter((r) => r.directory_name && DIRECTORY_CATS.includes(r.directory_category as DirectoryCat))
    .map((r) => ({
      id: r.id as string,
      name: r.directory_name as string,
      badge_ar: (r.directory_badge_ar as string | null) ?? null,
      badge_fr: (r.directory_badge_fr as string | null) ?? null,
      category: r.directory_category as DirectoryCat,
      governorate_code: (r.governorate_code as string | null) ?? null,
      address: (r.directory_address as string | null) ?? null,
      name_fr: (r.directory_name_fr as string | null) ?? null,
      address_fr: (r.directory_address_fr as string | null) ?? null,
      partner_ref: r.supplier_id ? (refs.get(r.supplier_id as string) ?? null) : null,
    }))
}

// للزوّار: publicDirectoryEntries في lib/public-cache.ts

// ── «المرجع» تحت مرصد الأسوام في الإدارة: الـ47 مادّة من مرجعه (N° dans le référentiel) وسومها التقريبي ──

export type ReferentialRow = {
  n: number
  material_id: string
  ref: string
  name_ar: string
  name_fr: string
  unit_code: string
  price: { amount: number; min: number | null; max: number | null; unit_code: string; tax_mode: 'HT' | 'TTC' } | null
}

/** للإدارة برك (ديما آخر حالة): المادّة، رقمها في المرجع، وسومها الاسترشادي الجاري كان عندها */
export const getReferential = cache(async (): Promise<ReferentialRow[]> => {
  const { data: specs } = await sb().from('material_specifications').select('material_id, value').eq('label_fr', 'N° dans le référentiel')
  const byMaterial = new Map<string, number>()
  for (const s of specs ?? []) {
    const n = Number(s.value)
    if (Number.isInteger(n) && !byMaterial.has(s.material_id as string)) byMaterial.set(s.material_id as string, n)
  }
  const ids = [...byMaterial.keys()]
  if (ids.length === 0) return []
  const [{ data: materials }, { data: prices }] = await Promise.all([
    sb().from('materials').select('id, ref, name_ar, name_fr, unit_code').in('id', ids),
    sb()
      .from('material_prices')
      .select('material_id, amount, amount_min, amount_max, unit_code, tax_mode, valid_from')
      .in('material_id', ids)
      .eq('price_type', 'indicatif')
      .eq('status', 'validated')
      .order('valid_from', { ascending: false }),
  ])
  const priceOf = new Map<string, ReferentialRow['price']>()
  for (const p of prices ?? []) {
    if (priceOf.has(p.material_id as string)) continue
    priceOf.set(p.material_id as string, {
      amount: Number(p.amount),
      min: p.amount_min === null ? null : Number(p.amount_min),
      max: p.amount_max === null ? null : Number(p.amount_max),
      unit_code: p.unit_code as string,
      tax_mode: p.tax_mode as 'HT' | 'TTC',
    })
  }
  return (materials ?? [])
    .map((m) => ({
      n: byMaterial.get(m.id as string) ?? 0,
      material_id: m.id as string,
      ref: m.ref as string,
      name_ar: m.name_ar as string,
      name_fr: m.name_fr as string,
      unit_code: m.unit_code as string,
      price: priceOf.get(m.id as string) ?? null,
    }))
    .sort((a, b) => a.n - b.n)
})

/** خانات الدليل في بطاقة الجهة (الإدارة): قراءة وحدها، باش قائمة «الشركات المنتظرة» ما تتقلش */
export type ProspectDirectory = {
  in_directory: boolean
  directory_name: string | null
  directory_badge_ar: string | null
  directory_badge_fr: string | null
  directory_category: DirectoryCat | null
  directory_address: string | null
  directory_name_fr: string | null
  directory_address_fr: string | null
}

export async function getProspectDirectory(id: string): Promise<ProspectDirectory | null> {
  const { data, error } = await sb()
    .from('partner_prospects')
    .select('in_directory, directory_name, directory_name_fr, directory_badge_ar, directory_badge_fr, directory_category, directory_address, directory_address_fr')
    .eq('id', id)
    .maybeSingle()
  // قاعدة قبل الترحيل: البطاقة تتعرض بلا خانة الدليل
  if (error || !data) return null
  return data as ProspectDirectory
}
