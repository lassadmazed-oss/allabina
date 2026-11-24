/**
 * تصغير صورة الهاتف في المتصفّح قبل ما تتبعث (مشترك بين تقرير اليوم وقصّة النجاح، 24/11/2026).
 * صورة الهاتف خمسة ميغا وأكثر، وسقف الطلب على الاستضافة 4,5 ميغا: أطول ضلع 1600 نقطة، JPEG.
 * التصغير راحة، لا حراسة: الخادم يفحص كلّ صورة من جديد (النوع من بايتاتها، الحجم).
 */

/** رفعة صور واحدة ما تفوتش هذا (تحت سقف الاستضافة) */
export const MAX_BATCH_BYTES = 3_600_000

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void }

/** يفكّ الصورة باتّجاهها الصحيح (EXIF). createImageBitmap لا ينتظر رسم الصفحة؛ وإلّا عنصر صورة عادي. */
async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // نوع لا يفكّه هذا الطريق: نجرّب عنصر الصورة
    }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('image'))
    img.src = url
  })
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
}

async function shrinkNow(file: File, maxSide: number, quality: number): Promise<File> {
  let image: Decoded | null = null
  try {
    image = await decode(file)
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file
  } catch {
    // متصفّح لا يفكّ هذه الصورة: تُبعث كما هي، والخادم يحكم
    return file
  } finally {
    image?.close()
  }
}

/** التصغير راحة لا شرط: إن طال (هاتف ضعيف، صفحة في الخلفية) تُبعث الصورة كما هي */
export const shrink = (file: File, maxSide: number, quality: number): Promise<File> =>
  Promise.race([shrinkNow(file, maxSide, quality), new Promise<File>((resolve) => setTimeout(() => resolve(file), 20_000))])
