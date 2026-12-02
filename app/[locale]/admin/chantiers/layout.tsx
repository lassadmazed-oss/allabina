/**
 * الشكل الجديد V2، المرحلة الرابعة (صاحب المشروع، 02/12/2026): شاشات الحضيرة والخلاص والعهدة وكشف الحساب
 * تلبس شكل «شيف الحضيرة» و«المالية» في النموذج — كلاس واحد يجمعها (app/globals.css، «.v2-site»).
 * الشكل وحدو: نفس الكلام، الأرقام والروابط.
 */
export default function SiteScreensLayout({ children }: { children: React.ReactNode }) {
  return <div className="v2-site">{children}</div>
}
