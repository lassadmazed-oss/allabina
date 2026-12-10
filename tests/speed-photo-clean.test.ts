import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const { MAX_SIDE, cleanPhoto } = await import('@/lib/photo-clean')

/**
 * السرعة U2 (المدير 10/12/2026): «الـGPS ما يتخزّن أبداً». صورة خام (المتصفّح ما صغّرهاش) تتعاود تتكتب بلا EXIF، تدور
 * كيما تتشاف، وفي 1600 بكسل على الأكثر (U4). الصورة النظيفة اللي صغّرها المتصفّح تقعد كيما هي.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const base = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: { r: 90, g: 140, b: 200 } } })
// بلاصة في تونس، كيما يحطّها تليفون في الصورة
const GPS = { IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '36/1 48/1 30/1', GPSLongitudeRef: 'E', GPSLongitude: '10/1 10/1 45/1' } }

describe('U2: صورة الحضيرة قبل ما تتخزّن', () => {
  it('صورة خام من تليفون (GPS، مدوّرة، 4000 بكسل): بلا EXIF، مدوّرة كيما تتشاف، 1600 على الأكثر', async () => {
    const raw = await base(4000, 3000).jpeg().withExif(GPS).withMetadata({ orientation: 6 }).toBuffer()
    const before = await sharp(raw).metadata()
    expect(before.exif).toBeDefined()
    expect(before.orientation).toBe(6)
    const clean = await cleanPhoto(new Uint8Array(raw), 'image/jpeg')
    const after = await sharp(Buffer.from(clean!)).metadata()
    expect(after.exif).toBeUndefined()
    expect(after.xmp).toBeUndefined()
    expect(after.iptc).toBeUndefined()
    expect(after.orientation).toBeUndefined()
    expect(after.format).toBe('jpeg')
    expect([after.width, after.height]).toEqual([1200, MAX_SIDE])
  })

  it('صورة صغيرة فيها GPS برك: تتعاود تتكتب، بنفس المقاس', async () => {
    const raw = await base(800, 600).jpeg().withExif(GPS).toBuffer()
    const clean = await cleanPhoto(new Uint8Array(raw), 'image/jpeg')
    const after = await sharp(Buffer.from(clean!)).metadata()
    expect(after.exif).toBeUndefined()
    expect([after.width, after.height]).toEqual([800, 600])
  })

  it('PNG وWebP يقعدو في نوعهم (الامتداد والنوع ما يتبدّلوش)', async () => {
    const png = await cleanPhoto(new Uint8Array(await base(2400, 1200).png().withExif(GPS).toBuffer()), 'image/png')
    expect((await sharp(Buffer.from(png!)).metadata()).format).toBe('png')
    const webp = await cleanPhoto(new Uint8Array(await base(2400, 1200).webp().withExif(GPS).toBuffer()), 'image/webp')
    const w = await sharp(Buffer.from(webp!)).metadata()
    expect(w.format).toBe('webp')
    expect(w.exif).toBeUndefined()
    expect(w.width).toBe(MAX_SIDE)
  })

  it('اللي صغّرها المتصفّح (1600، بلا EXIF): نفس البايتات، بلا ما تتعاود تتكتب', async () => {
    const shrunk = new Uint8Array(await base(1600, 1200).jpeg({ quality: 80 }).toBuffer())
    expect(await cleanPhoto(shrunk, 'image/jpeg')).toBe(shrunk)
  })

  it('ملفّ ما يتقراش كصورة: ما يتخزّنش', async () => {
    expect(await cleanPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0x00, 1, 2, 3]), 'image/jpeg')).toBeNull()
  })

  it('storeUpload: صور الحضائر تتنظّف قبل التخزين، والمقاس من اللي تخزّن', () => {
    const storage = read('lib/storage.ts')
    const clean = storage.indexOf("const body = kind === 'site' ? await cleanPhoto(bytes, checked.mime) : bytes")
    expect(clean).toBeGreaterThan(-1)
    expect(storage).toContain("if (!body) return { ok: false, error: 'file_type' }")
    expect(clean).toBeLessThan(storage.indexOf('.upload(path, body, {'))
    expect(storage).not.toContain('.upload(path, bytes, {')
  })
})
