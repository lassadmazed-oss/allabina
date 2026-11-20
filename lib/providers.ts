/**
 * «مخابر ومكاتب مراقبة» — صاحب المشروع (20/11/2026): «والمخابر قائمة وحدهم». مخابر التربة ومكاتب
 * المراقبة تخدم مشاريع الشركة: ليست شركاء ولا باكات، ولا يظهر منها شيء للعموم.
 */

/**
 * مخبر تربة · مكتب مراقبة — بهذا الترتيب في الصفحة. مكاتب الدراسات والطوبوغرافيون كانوا هنا ساعةً
 * (20/11/2026) ثمّ نقلهم صاحب المشروع إلى «من نتّصل بهم»، كلٌّ في بابه (lib/prospects.ts).
 */
export const PROVIDER_KINDS = ['labo_sol', 'controle'] as const
export type ProviderKind = (typeof PROVIDER_KINDS)[number]
export const isProviderKind = (v: string): v is ProviderKind => (PROVIDER_KINDS as readonly string[]).includes(v)

/** لم نتّصل به · اتّصلنا به · نخدم معه · لا يناسبنا */
export const PROVIDER_STATUSES = ['new', 'contacted', 'agreed', 'refused'] as const
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number]
export const isProviderStatus = (v: string): v is ProviderStatus => (PROVIDER_STATUSES as readonly string[]).includes(v)

/** أطوال الخانات — نفس قيود الجدول */
export const PROVIDER_LIMITS = { name: 160, speciality: 600, address: 300, website: 200, note: 500 } as const
