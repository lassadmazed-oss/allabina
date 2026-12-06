/**
 * التثبّت من الملفّات المرفوعة — كرّاس الشروط §10.3
 * («Validation des fichiers téléversés»).
 *
 * ثلاث قواعد:
 * 1. النوع يُقرأ من **بايتات الملفّ الأولى**، لا من اسمه ولا ممّا يقوله
 *    المتصفّح: «virus.exe» المسمّى «photo.jpg» يُرفض.
 * 2. قائمة مسموحات قصيرة: صور JPEG/PNG/WebP، ووثائق PDF/JPEG/PNG. لا SVG
 *    (يحمل شفرة) ولا HTML ولا أرشيف. وثائق المطلب والمشروع (البلانات) تقبل زادة
 *    Excel (.xlsx بلا ماكرو) و3D (.glb) — سيف، 30/11/2026: «صلّح تهبيط الـ3D والإكسال».
 *    هاذوما يتهبّطو للتحميل، ما يتحلّوش في المتصفّح.
 * 3. اسم الملفّ في التخزين يُولَّد هنا (معرّف عشوائي + امتداد النوع
 *    الحقيقي). اسم الرافع لا يدخل أيّ مسار.
 */

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const GLB_MIME = 'model/gltf-binary'
export type FileMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | typeof XLSX_MIME | typeof GLB_MIME
export type UploadKind = 'photo' | 'document' | 'project' | 'citizen' | 'offer' | 'model' | 'partner' | 'site' | 'candidature' | 'ad'
export type UploadError = 'file_missing' | 'file_too_big' | 'file_type'

const MIB = 1024 * 1024

// الحدّان تحت سقف جسم الطلب في next.config (10 ميغا)
export const UPLOAD_RULES: Record<UploadKind, { maxBytes: number; accept: readonly FileMime[] }> = {
  photo: { maxBytes: 5 * MIB, accept: ['image/jpeg', 'image/png', 'image/webp'] },
  document: { maxBytes: 8 * MIB, accept: ['application/pdf', 'image/jpeg', 'image/png'] },
  // وثائق المشروع وعملياته: مخطّط (وزادة ميتري Excel ومجسّم 3D)، وصل تسليم، فاتورة، إثبات دفع (§8.3)
  project: { maxBytes: 8 * MIB, accept: ['application/pdf', 'image/jpeg', 'image/png', XLSX_MIME, GLB_MIME] },
  // وثائق مطلب السكن: هويّة، مداخيل، ملكية، مخطّط (وزادة Excel و3D) (§9)
  citizen: { maxBytes: 8 * MIB, accept: ['application/pdf', 'image/jpeg', 'image/png', XLSX_MIME, GLB_MIME] },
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
  [XLSX_MIME]: 'xlsx',
  [GLB_MIME]: 'glb',
}

export const extensionOf = (mime: FileMime): string => EXTENSION[mime]

/** الصورة والـPDF يتحلّو في المتصفّح؛ Excel و3D يتهبّطو للتحميل */
export const opensInBrowser = (mime: string): boolean => mime === 'application/pdf' || /^image\/(jpeg|png|webp)$/.test(mime)

/** الكلمة الصغيرة حذا اسم الوثيقة */
export function fileTypeLabel(mime: string): string {
  if (mime === 'application/pdf') return 'PDF'
  if (mime === XLSX_MIME) return 'Excel'
  if (mime === GLB_MIME) return '3D'
  return 'IMG'
}

/**
 * الملفّات الكبار (30/11/2026، سيف: «كمّل الملفّات الكبار»): وثائق المطلب والمشروع فوق حدّ الطلب (4 ميغا) تطلع من
 * المتصفّح مباشرة للتخزين بعنوان موقّع، حتّى 50 ميغا (حدّ التخزين)، والخادم يفحصها من بايتاتها قبل ما تتسجّل.
 */
export const LARGE_KINDS = ['citizen', 'project'] as const
export type LargeKind = (typeof LARGE_KINDS)[number]
export const LARGE_MAX_BYTES = 50 * MIB
/** فوق هذا الحجم الملفّ ما يتعدّاش من الموقع (حدّ الجواب على الاستضافة): رابط موقّع قصير */
export const SERVE_DIRECT_ABOVE = 4 * MIB
export const isLargeKind = (kind: string): kind is LargeKind => (LARGE_KINDS as readonly string[]).includes(kind)

/** الملفّ اللي طلع وما تسجّلش: «pending/<معرّف>.<امتداد>» */
export const PENDING_PATH = /^pending\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png|webp|xlsx|glb)$/

const BY_EXTENSION: Record<string, FileMime> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  xlsx: XLSX_MIME,
  glb: GLB_MIME,
}

/** النوع اللي يعلنو المتصفّح قبل الرفع (من الامتداد ولّا من نوع الملفّ) — الخادم يتثبّت منو من البايتات بعد */
export function declaredMime(kind: UploadKind, name: string, type: string): FileMime | null {
  const accept = UPLOAD_RULES[kind].accept
  if ((accept as readonly string[]).includes(type)) return type as FileMime
  const ext = (name.split('.').pop() ?? '').toLowerCase()
  const mime = BY_EXTENSION[ext]
  return mime && accept.includes(mime) ? mime : null
}

export const mimeOfPendingPath = (path: string): FileMime | null => {
  const m = PENDING_PATH.exec(path)
  return m ? BY_EXTENSION[m[1]] ?? null : null
}

/** عمر الملفّ اللي طلع لـ«pending/» وما تسجّلش قبل ما يتفسخ (أوديت 06/12/2026): نهار كامل يكفي لأيّ فورم */
export const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000

/**
 * أسماء الملفّات اليتيمة في «pending/» (أوديت 06/12/2026): ملفّ يطلع بالرابط الموقّع وما تسجّلش يقعد في التخزين
 * للأبد. الملفّ أقدم من نهار يتفسخ. الدوسيات (بلا معرّف) واللي ما عندوش تاريخ يتخلّاو.
 */
export function stalePendingNames(items: readonly { name: string; id?: string | null; created_at?: string | null }[], now: Date, maxAgeMs = PENDING_MAX_AGE_MS): string[] {
  return items
    .filter((x) => !!x.id && !!x.created_at && now.getTime() - new Date(x.created_at).getTime() > maxAgeMs)
    .map((x) => x.name)
}

/** خانة accept في نموذج الرفع: الأنواع، وزادة الامتداد (ويندوز ما يعرفش نوع .glb) */
export function acceptOf(kind: UploadKind): string {
  return UPLOAD_RULES[kind].accept.flatMap((m) => (m === XLSX_MIME || m === GLB_MIME ? [m, `.${EXTENSION[m]}`] : [m])).join(',')
}

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b)

const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0))
const CONTENT_TYPES = ascii('[Content_Types].xml')
const WORKBOOK = ascii('xl/workbook.xml')
const MACROS = ascii('vbaProject.bin')

function contains(bytes: Uint8Array, needle: readonly number[]): boolean {
  const first = needle[0]
  for (let i = bytes.indexOf(first); i >= 0 && i <= bytes.length - needle.length; i = bytes.indexOf(first, i + 1)) {
    if (startsWith(bytes, needle, i)) return true
  }
  return false
}

/**
 * Excel (.xlsx): أرشيف ZIP فيه [Content_Types].xml وxl/workbook.xml (أسماء الملفّات في الأرشيف موش
 * مضغوطة). فيه vbaProject.bin = ماكرو (xlsm): يترفض. Word ولّا أرشيف عادي ما فيهمش xl/workbook.xml.
 */
function isXlsx(bytes: Uint8Array): boolean {
  return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) && contains(bytes, CONTENT_TYPES) && contains(bytes, WORKBOOK) && !contains(bytes, MACROS)
}

/**
 * النوع الحقيقي من التوقيع في رأس الملفّ — null لما لا نعرفه. Excel يحتاج الملفّ الكامل (فهرس الأرشيف)،
 * البقيّة يكفيهم الرأس.
 */
export function sniffMime(bytes: Uint8Array): FileMime | null {
  const head = bytes
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  // RIFF....WEBP
  if (startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp'
  // %PDF-
  if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'
  // glTF، والإصدار 2 (عدد صحيح من أربع بايتات، الصغير في الأوّل)
  if (startsWith(head, ascii('glTF')) && startsWith(head, [2, 0, 0, 0], 4)) return GLB_MIME
  if (isXlsx(bytes)) return XLSX_MIME
  return null
}

export function checkUpload(
  kind: UploadKind,
  size: number,
  bytes: Uint8Array
): { ok: true; mime: FileMime; extension: string } | { ok: false; error: UploadError } {
  const rule = UPLOAD_RULES[kind]
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: 'file_missing' }
  if (size > rule.maxBytes) return { ok: false, error: 'file_too_big' }
  const mime = sniffMime(bytes)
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
