/**
 * شريحة الأيقونات متاع التصميم ملفّ واحد مخبّي (public/ds/sprite.svg، من components/ds/sprite.generated.ts) عوض ما
 * تتحطّ كاملة في كلّ صفحة: 359 عنصر وقرابة 32 KB أقلّ في كلّ صفحة عمومية (جولة المقارنة، 08/12/2026).
 * `?v=` يتبدّل كي تتبدّل الشريحة؛ tests/v4-sprite.test.ts يثبّت إنّ الملفّ = الشريحة والنسخة = بصمته.
 */
export const SPRITE_URL = '/ds/sprite.svg?v=e22a833aa0'

/** `<use href={iconHref('arrow')} />` ← الرمز i-arrow من الملفّ */
export const iconHref = (id: string): string => `${SPRITE_URL}#i-${id}`
