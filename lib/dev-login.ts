import 'server-only'

/**
 * دخول سريع بحسابات التجربة — على جهاز التطوير وحده.
 *
 * صاحب المشروع يجرّب المنصّة على حاسوبه ويتنقّل بين الفضاءات (المدير، المشتريات،
 * المزوّد، المواطن…). بلا هذا يلزمه أن يحفظ بريد كلّ حساب وكلمة سرّه.
 *
 * ثلاثة أقفال، كلّها لازمة:
 *   1. NODE_ENV = development — `next build` و Vercel يضعانها production دائماً
 *   2. قاعدة البيانات محلّية (127.0.0.1 / localhost) — لا مشروع Supabase مستضاف
 *   3. الطلب نفسه جاء على localhost — لا من جهاز آخر على الشبكة
 * وكلمة السرّ DEMO_PASSWORD تُقرأ على الخادم ولا تصل المتصفّح.
 */

export type DevAccount = { id: string; login: string; ar: string; fr: string }

/** نفس حسابات scripts/seed-demo.mjs */
export const DEV_ACCOUNTS: readonly DevAccount[] = [
  { id: 'direction', login: 'direction@labina.test', ar: 'المدير العامّ', fr: 'Direction' },
  { id: 'admin', login: 'admin@labina.test', ar: 'مدير', fr: 'Administrateur' },
  { id: 'technique', login: 'technique@labina.test', ar: 'المسؤول التقني', fr: 'Resp. technique' },
  { id: 'achats', login: 'achats@labina.test', ar: 'المشتريات', fr: 'Achats' },
  { id: 'finance', login: 'finance@labina.test', ar: 'المالية', fr: 'Finance' },
  { id: 'ingenieur', login: 'ingenieur@labina.test', ar: 'المهندس', fr: 'Ingénieur' },
  { id: 'commercial', login: 'commercial@labina.test', ar: 'العون التجاري', fr: 'Commercial' },
  { id: 'chefprojet', login: 'chefprojet@labina.test', ar: 'رئيس مشروع', fr: 'Chef de projet' },
  { id: 'chantier', login: 'chantier@labina.test', ar: 'رئيس حضيرة', fr: 'Chef de chantier' },
  { id: 'architecte', login: 'architecte@labina.test', ar: 'المعمارية', fr: 'Architecte' },
  { id: 'fournisseur', login: 'fournisseur@labina.test', ar: 'مزوّد', fr: 'Fournisseur' },
  { id: 'cabinet', login: 'cabinet@labina.test', ar: 'مكتب معماري', fr: 'Cabinet d’architecte' },
  // المعماريون «المثال» (scripts/seed-examples.mjs): حساب تجربة لكلّ واحد، ليُرى فضاؤه وأعماله
  { id: 'archi1', login: 'archi1@labina.test', ar: 'معماري مثال: فيلات', fr: 'Archi exemple : villas' },
  { id: 'archi2', login: 'archi2@labina.test', ar: 'معماري مثال: عمارات', fr: 'Archi exemple : immeubles' },
  { id: 'archi3', login: 'archi3@labina.test', ar: 'معماري مثال: ترميم', fr: 'Archi exemple : rénovation' },
  { id: 'interieur1', login: 'interieur1@labina.test', ar: 'داخلي مثال: ديار', fr: 'Intérieur exemple : maisons' },
  { id: 'interieur2', login: 'interieur2@labina.test', ar: 'داخلي مثال: محلّات', fr: 'Intérieur exemple : commerces' },
  { id: 'interieur3', login: 'interieur3@labina.test', ar: 'داخلي مثال: ترميم', fr: 'Intérieur exemple : rénovation' },
  { id: 'banque', login: 'banque@labina.test', ar: 'بنك', fr: 'Banque' },
  { id: 'citoyen', login: '29000001', ar: 'مواطن', fr: 'Citoyen' },
]

const LOCAL_NAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

/** «localhost:3300» ← localhost */
const hostName = (host: string): string => host.trim().toLowerCase().replace(/:\d+$/, '')

export function devLoginEnabled(requestHost: string | null | undefined): boolean {
  if (process.env.NODE_ENV !== 'development') return false
  if (!process.env.DEMO_PASSWORD) return false
  if (!requestHost || !LOCAL_NAMES.has(hostName(requestHost))) return false
  try {
    return LOCAL_NAMES.has(new URL(process.env.SUPABASE_URL ?? '').hostname.toLowerCase())
  } catch {
    return false
  }
}
