import { DS_SPRITE } from '@/components/ds/sprite.generated'

/**
 * قطع التصميم الجديد (06/12/2026، مستودع allabina-desing): نفس الوسوم ونفس الأقسام اللي في صفحاته.
 * الـCSS متاعهم في styles/ds (scripts/ds-sync.mjs) والحركات في lib/ds/runtime.ts.
 * الخفاف في components/ds/light (ملفّات المتصفّح تستوردهم من غادي، موش من هوني: الشريحة 32 KB).
 */
export { pick, BRAND_AR, v, Ico, Arrow, Ic3d } from '@/components/ds/light'

/** شريحة الأيقونات (svg.sprite في كلّ صفحة من التصميم): الرموز i-… والـpattern/gradient */
export function DsSprite() {
  return <svg className="sprite" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: DS_SPRITE }} />
}
