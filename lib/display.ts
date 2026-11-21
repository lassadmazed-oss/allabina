/**
 * اختيارات العرض في فضاء الإدارة (صاحب المشروع، 21/11/2026): «نحبّ التصميم متاع هالفضاء يكون أكثر مرونة …
 * نتحكّم في عرض القائمة، حجم الكتابة … وما نحبّش كلام مقصوص خارج البوات متاعو».
 *
 * ثلاث قيم تتسجّل في حساب صاحبها (users.display_prefs) لا في المتصفّح: سياسة الخصوصية تقول إنّ المنصّة ما
 * تحفظ في المتصفّح كان كعكة الجلسة. الصفحة تجي من الخادم بالقيم مطبّقة: لا «نقزة» عند التحميل.
 *
 *   حجم الكتابة ← data-scale على .space-shell، وقاعدة CSS لكلّ درجة (app/globals.css) تكبّر <html>
 *   عرض القائمة ← --side-w      عرض الصفحة ← --page-max
 */

export const SCALES = [0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3] as const
export const SIDE_MIN = 200
export const SIDE_MAX = 440
export const SIDE_DEFAULT = 240
export const PAGES = { normal: '72rem', wide: '96rem', full: 'none' } as const
export type PageWidth = keyof typeof PAGES
export type Display = { scale: number; side: number; page: PageWidth }
export const DEFAULT_DISPLAY: Display = { scale: 1, side: SIDE_DEFAULT, page: 'normal' }

/** ما يجي من القاعدة ولّا من المتصفّح، منظّف: قيمة غريبة ترجع للأصل */
export function cleanDisplay(raw: unknown): Display {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Display, unknown>>
  const scale = typeof d.scale === 'number' && (SCALES as readonly number[]).includes(d.scale) ? d.scale : DEFAULT_DISPLAY.scale
  const side = typeof d.side === 'number' && Number.isFinite(d.side) ? Math.round(Math.min(SIDE_MAX, Math.max(SIDE_MIN, d.side))) : DEFAULT_DISPLAY.side
  const page = typeof d.page === 'string' && Object.hasOwn(PAGES, d.page) ? (d.page as PageWidth) : DEFAULT_DISPLAY.page
  return { scale, side, page }
}

/** ما يتحطّ على .space-shell: الخادم عند الرسم، والمتصفّح عند كلّ تبديل */
export const shellVars = (d: Display): Record<string, string> => ({ '--side-w': `${d.side}px`, '--page-max': PAGES[d.page] })
