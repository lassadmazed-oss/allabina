/**
 * «الضغطة الجاية على النسخة الجديدة» (السرعة 10، 04/12/2026): كي التطبيق يعرف إلّي تنشرت نسخة جديدة وهو محلول، الرابط
 * اللي يضغط عليه من بعد يتحلّ كامل (من النسخة الحيّة السخونة) عوض تنقّل داخلي يقعد على النسخة القديمة (components/
 * FreshOnResume.tsx).
 *
 * هذا يقول آما ضغطة تنجم تولّي تحليلة كاملة: ضغطة عادية (الزرّ الأيسر، بلا Ctrl/⌘/Shift/Alt، موش ممنوعة من
 * قبل) على رابط في نفس الموقع، في نفس الإطار، موش تحميل، وموش علامة في نفس الصفحة (#…) ولا /api/… (ملفّات). يرجّع
 * العنوان الكامل، ولّا null: الضغطة تمشي كيف العادة.
 */
export type ClickLike = { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean }
export type AnchorLike = { href: string; target: string; hasAttribute: (name: string) => boolean }
export type Here = { origin: string; pathname: string; search: string }

export function freshHref(click: ClickLike, anchor: AnchorLike | null, here: Here): string | null {
  if (!anchor || click.defaultPrevented || click.button !== 0) return null
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null
  if ((anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return null
  let url: URL
  try {
    url = new URL(anchor.href, here.origin)
  } catch {
    return null
  }
  if (url.origin !== here.origin || !/^https?:$/.test(url.protocol)) return null
  if (url.pathname.startsWith('/api/')) return null
  if (url.hash && url.pathname === here.pathname && url.search === here.search) return null
  return url.href
}
