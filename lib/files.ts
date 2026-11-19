/**
 * التثبّت من الملفّات المرفوعة — كرّاس الشروط §10.3
 * («Validation des fichiers téléversés»).
 *
 * ثلاث قواعد:
 * 1. النوع يُقرأ من **بايتات الملفّ الأولى**، لا من اسمه ولا ممّا يقوله
 *    المتصفّح: «virus.exe» المسمّى «photo.jpg» يُرفض.
 * 2. قائمة مسموحات قصيرة: صور JPEG/PNG/WebP، ووثائق PDF/JPEG/PNG. لا SVG
 *    (يحمل شفرة) ولا HTML ولا أرشيف.
 * 3. اسم الملفّ في التخزين يُولَّد هنا (معرّف عشوائي + امتداد النوع
 *    الحقيقي). اسم الرافع لا يدخل أيّ مسار.
 */

export type FileMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'
export type UploadKind = 'photo' | 'document' | 'project' | 'citizen' | 'offer' | 'model' | 'partner' | 'site' | 'candidature' | 'ad'
export type UploadError = 'file_missing' | 'file_too_big' | 'file_type'

const MIB = 1024 * 1024

// الحدّان تحت سقف جسم الطلب في next.config (10 ميغا)
export const UPLOAD_RULES: Record<UploadKind, { maxBytes: number; accept: readonly FileMime[] }> = {
  photo: { maxBytes: 5 * MIB, accept: ['image/jpeg', 'image/png', 'image/webp'] },
  document: { maxBytes: 8 * MIB, accept: ['application/pdf', 'image/jpeg', 'image/png'] },
  // وثائق المشروع وعملياته: مخطّط، وصل تسليم، فاتورة، إثبات دفع (§8.3)
  project: { maxBytes: 8 * MIB, accept: ['application/pdf', 'image/jpeg', 'image/png'] },
  // وثائق مطلب السكن: هويّة، مداخيل، ملكية، مخطّط (§9)
  citizen: { maxBytes: 8 * MIB, accept: ['application/pdf', 'image/jpeg', 'image/png'] },
  // صورة عرض سكني (§12.1) — تُعرض للعموم متى نُشر العرض
  offer: { maxBytes: 5 * MIB, accept: ['image/jpeg', 'image/png', 'image/webp'] },
  // صور نماذج المساكن (واجهة 3D، مخطّط 3D و2D، داخل) — للعموم متى نُشر النموذج
  model: { maxBytes: 5 * MIB, accept: ['image/jpeg', 'image/png', 'image/webp'] },
  // صور الشريك: أعماله وقطعه — للعموم متى كان له باك جارٍ (والقطعة منشورة)
  partner: { maxBytes: 5 * MIB, accept: ['image/jpeg', 'image/png', 'image/webp'] },
  // صور الحضيرة: تُصغَّر في المتصفّح قبل الرفع، وعدّة منها في طلب واحد تحت سقف الاستضافة
  // (4,5 ميغا للطلب). للعموم متى اختيرت لقصّة نجاح منشورة.
  site: { maxBytes: 4 * MIB, accept: ['image/jpeg', 'image/png', 'image/webp'] },
  // طلب مهني («مهني تحبّ تخدم؟»): سيرته الذاتية أو صورة من عمله — من زائر بلا حساب، فالحدّ أصغر
  candidature: { maxBytes: 4 * MIB, accept: ['application/pdf', 'image/jpeg', 'image/png'] },
  // صورة إعلان (المساحات الإشهارية): أربعة ميغا — حدّ طلبٍ واحد على Vercel
  ad: { maxBytes: 4 * MIB, accept: ['image/jpeg', 'image/png', 'image/webp'] },
}

const EXTENSION: Record<FileMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

export const extensionOf = (mime: FileMime): string => EXTENSION[mime]

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b)

/** النوع الحقيقي من التوقيع في رأس الملفّ — null لما لا نعرفه */
export function sniffMime(head: Uint8Array): FileMime | null {
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  // RIFF....WEBP
  if (startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp'
  // %PDF-
  if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'
  return null
}

export function checkUpload(
  kind: UploadKind,
  size: number,
  head: Uint8Array
): { ok: true; mime: FileMime; extension: string } | { ok: false; error: UploadError } {
  const rule = UPLOAD_RULES[kind]
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: 'file_missing' }
  if (size > rule.maxBytes) return { ok: false, error: 'file_too_big' }
  const mime = sniffMime(head)
  if (!mime || !rule.accept.includes(mime)) return { ok: false, error: 'file_type' }
  return { ok: true, mime, extension: EXTENSION[mime] }
}

/**
 * عنوان وثيقة من اسم ملفّها: بلا مسار ولا امتداد ولا محارف تحكّم.
 * يُعرض للقراءة فقط — لا يدخل مساراً ولا رأس HTTP بلا ترميز.
 */
export function titleFromFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = base
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>"`]/g, ' ')
    .replace(/[_\s]+/g, ' ')
    .trim()
  return clean.slice(0, 120)
}

/** حجم يُقرأ: «412 Ko» تحت الميغا، «1,2 Mo» فوقها — لا «0 Mo» لملفّ صغير */
export function sizeLabel(bytes: number): string {
  if (bytes < MIB) return `${Math.max(1, Math.round(bytes / 1024))} Ko`
  return `${String(Math.round((bytes / MIB) * 10) / 10).replace('.', ',')} Mo`
}
