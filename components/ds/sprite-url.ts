/**
 * شريحة الأيقونات متاع التصميم ملفّ واحد مخبّي (public/ds/sprite.svg، من components/ds/sprite.generated.ts) عوض ما
 * تتحطّ كاملة في كلّ صفحة: 359 عنصر وقرابة 32 KB أقلّ في كلّ صفحة عمومية (جولة المقارنة، 08/12/2026).
 * `?v=` يتبدّل كي تتبدّل الشريحة؛ tests/v4-sprite.test.ts يثبّت إنّ الملفّ = الشريحة والنسخة = بصمته.
 */
export const SPRITE_URL = '/ds/sprite.svg?v=e22a833aa0'

/** نفس البصمة لملفّات الأيقونات وحدة وحدة (public/ds/i/، scripts/split-sprite.mjs) */
const ICONS_V = SPRITE_URL.slice(SPRITE_URL.indexOf('?v=') + 3)

/**
 * `<use href={iconHref('arrow')} />` ← الرمز i-arrow من ملفّو وحدو (السرعة 18، 21/12/2026): Chrome يقرا
 * `<use href="ملف.svg#id">` كوثيقة SVG كاملة، مرّة لكلّ #id — صفحة فيها 17 أيقونة كانت تقرا الشريحة (29 KB) 17 مرّة،
 * قرابة 9 ms كلّ مرّة في تليفون. ملفّ لكلّ أيقونة = 300 بايت.
 */
export const iconHref = (id: string): string => `/ds/i/${id}.svg?v=${ICONS_V}#i-${id}`
