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

/** الشريحة بلا الرموز: الأيقونات تجي من public/ds/sprite.svg (components/ds/sprite-url)، وهنا يبقى كان
 *  اللي تستعملو الصفحة بـurl(#…) (حيط الياجور bricks-dark): 7 وسوم عوض 359 في كلّ صفحة */
const SPRITE_DEFS = DS_SPRITE.replace(/<symbol[\s\S]*?<\/symbol>\s*/g, '')
export function DsSpriteDefs() {
  return <svg className="sprite" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: SPRITE_DEFS }} />
}
