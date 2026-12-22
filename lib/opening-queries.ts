import 'server-only'
import { isExampleName, type OpeningPartner } from '@/lib/opening'
import { activationOf, isActivated, type ActivationInput } from '@/lib/prospects'
import { sb } from '@/lib/supabase'
import { tunisToday } from '@/lib/sites'

/** الأصناف الأساسية اللي اختارها المنسّق (سطر واحد) */
export async function getOpeningSettings(): Promise<{ basic_categories: string[]; updated_at: string | null }> {
  const { data } = await sb().from('opening_settings').select('basic_categories, updated_at').eq('id', true).maybeSingle()
  return { basic_categories: (data?.basic_categories as string[] | null) ?? [], updated_at: (data?.updated_at as string | null) ?? null }
}

type PartnerRow = Omit<ActivationInput, 'published_products'> & { id: string; company_name: string }

/**
 * كلّ الشركاء المقبولين، بشروط التفعيل متاعهم (نفس activationOf متاع الـCRM)، ولاياتهم (الولاية + مناطق التوصيل
 * + مناطق التدخّل)، والمهام اللي ياخذوها. مستقلّ على الـCRM: شريك سجّل وحدو يتحسب زادة.
 */
export async function getOpeningPartners(): Promise<(OpeningPartner & { id: string; company_name: string })[]> {
  const { data } = await sb()
    .from('suppliers')
    .select('id, company_name, trade, status, email_confirmed_at, coordinates_verified_at, presentation, governorate_code, phone, specialties, zones, mission_types, availability')
    .eq('status', 'active')
    .eq('is_house', false)
    .limit(5000)
  const rows = (data ?? []) as PartnerRow[]
  const ids = rows.map((r) => r.id)
  if (ids.length === 0) return []
  const [{ data: articles }, { data: zones }] = await Promise.all([
    sb().from('partner_articles').select('supplier_id').eq('status', 'published').in('supplier_id', ids).limit(50000),
    sb().from('supplier_zones').select('supplier_id, governorate_code').in('supplier_id', ids).limit(50000),
  ])
  const products = new Map<string, number>()
  for (const a of (articles ?? []) as { supplier_id: string }[]) products.set(a.supplier_id, (products.get(a.supplier_id) ?? 0) + 1)
  const delivery = new Map<string, string[]>()
  for (const z of (zones ?? []) as { supplier_id: string; governorate_code: string }[]) delivery.set(z.supplier_id, [...(delivery.get(z.supplier_id) ?? []), z.governorate_code])
  return rows.map((r) => {
    const input: ActivationInput = {
      ...r,
      specialties: r.specialties ?? [],
      zones: r.zones ?? [],
      mission_types: r.mission_types ?? [],
      published_products: products.get(r.id) ?? 0,
    }
    const governorates = [...new Set([r.governorate_code, ...(r.zones ?? []), ...(delivery.get(r.id) ?? [])].filter((g): g is string => !!g))]
    return {
      id: r.id,
      company_name: r.company_name,
      trade: r.trade,
      activated: isActivated(activationOf(input)),
      governorates,
      mission_types: r.mission_types ?? [],
      availability: r.availability,
    }
  })
}

/** «ما فيهش منتجات أو شركاء وهميين ظاهرين كعروض حقيقية»: شركاء «مثال» مقبولين، منتجاتهم المنشورة، وإشهارات التجربة اليوم */
export async function getVisibleExamples(): Promise<{ partners: { id: string; company_name: string }[]; articles: number; ads: number }> {
  const today = tunisToday()
  const [{ data: partners }, { data: ads }] = await Promise.all([
    sb().from('suppliers').select('id, company_name').eq('status', 'active').like('company_name', '%(مثال)%').limit(500),
    sb().from('ads').select('id, starts_on, ends_on').eq('is_test', true).eq('is_active', true).limit(500),
  ])
  const examples = ((partners ?? []) as { id: string; company_name: string }[]).filter((p) => isExampleName(p.company_name))
  const { count } = examples.length
    ? await sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('status', 'published').in('supplier_id', examples.map((p) => p.id))
    : { count: 0 }
  const shownAds = ((ads ?? []) as { starts_on: string | null; ends_on: string | null }[]).filter((a) => (!a.starts_on || a.starts_on <= today) && (!a.ends_on || a.ends_on >= today)).length
  return { partners: examples, articles: count ?? 0, ads: shownAds }
}

/** «نجرّبوا عمليًا طلب سعر لمزوّد ومهمة لمعماري … من الإسناد حتى الردّ واعتماد اللبنة» */
export async function getTrials(): Promise<{ acceptedQuotes: number; workedMissions: number }> {
  const [{ count: quotes }, { count: missions }] = await Promise.all([
    sb().from('supplier_quotes').select('id', { count: 'exact', head: true }).eq('status', 'accepted'),
    sb().from('architect_missions').select('id', { count: 'exact', head: true }).in('status', ['accepted', 'delivered', 'done']),
  ])
  return { acceptedQuotes: quotes ?? 0, workedMissions: missions ?? 0 }
}

/** الجهات اللي عرّفنا بيها الشريك هذا: الاسم، النهار، وكان ولّات شريك مفعّل */
export async function getPartnerReferrals(supplierId: string): Promise<{ ref: string; company_name: string; created_at: string; active: boolean }[]> {
  const { data } = await sb()
    .from('partner_prospects')
    .select('ref, company_name, created_at, status')
    .eq('referred_by', supplierId)
    .order('created_at', { ascending: false })
    .limit(200)
  return ((data ?? []) as { ref: string; company_name: string; created_at: string; status: string }[]).map((r) => ({ ...r, active: r.status === 'active' }))
}

/** قدّاش إحالة بعث الشريك اليوم (حدّ السبام) */
export async function countReferralsToday(supplierId: string): Promise<number> {
  const { count } = await sb()
    .from('partner_prospects')
    .select('id', { count: 'exact', head: true })
    .eq('referred_by', supplierId)
    .gte('created_at', `${tunisToday()}T00:00:00+01:00`)
  return count ?? 0
}

/** الشريك اللي جات منّو الإحالة (للبطاقة) */
export async function getReferrer(supplierId: string): Promise<{ id: string; ref: string; company_name: string } | null> {
  const { data } = await sb().from('suppliers').select('id, ref, company_name').eq('id', supplierId).maybeSingle()
  return (data as { id: string; ref: string; company_name: string } | null) ?? null
}
