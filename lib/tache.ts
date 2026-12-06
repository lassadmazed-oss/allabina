import type { IconName } from '@/components/Icon'
import type { Permission } from '@/lib/rbac'

export type TacheKey = 'photo' | 'histoires' | 'commercial' | 'khlas' | 'besoins' | 'rapport' | 'achats' | 'devis'

export type TacheDef = {
  key: TacheKey
  icon: IconName
  /** الصلاحية الدنيا لفتح هذه الشاشة */
  required: readonly Permission[]
}

/**
 * خريطة المهام الفردية بالكعبة (مهمّة واحدة = شاشة واحدة صافية).
 * المدير يعطي أيّ مهمّة لأيّ شخص في الفريق؛ والموظّف يرى فقط الشاشات الموافقة لصلاحياته.
 */
export const TACHE_DEFS: readonly TacheDef[] = [
  { key: 'photo', icon: 'camera', required: ['sites.work', 'sites.story'] },
  { key: 'histoires', icon: 'megaphone', required: ['media.publish'] },
  { key: 'commercial', icon: 'store', required: ['suppliers.read'] },
  { key: 'khlas', icon: 'coins', required: ['sites.pay'] },
  { key: 'besoins', icon: 'box', required: ['sites.supply'] },
  { key: 'rapport', icon: 'file', required: ['sites.work', 'sites.tasks'] },
  { key: 'achats', icon: 'basket', required: ['purchases.read'] },
  { key: 'devis', icon: 'calc', required: ['estimates.read'] },
]

export function allowedTaches(permissions: ReadonlySet<string>): TacheDef[] {
  return TACHE_DEFS.filter((d) => d.required.every((p) => permissions.has(p)))
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}
