import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * السرعة، الدورة 9 (04/12/2026، «كمّل شوف شنوّة يثقّل»).
 *
 * 1) الصور: الـCDN متاع Vercel يتفرّغ مع كلّ نشر (مكتوب في وثائقهم: مفتاح الحفظ فيه رابط النشر). في أربعة سوايع، 62 %
 *    من طلبات /api/files تصغّرت من جديد — قرابة نصّ ثانية للواحدة، حتّى شعار 1 كيلو. توّا النسخة الصغيرة تتحفظ مرّة في
 *    نفس السلّة حذا الأصلية، والنشر الجاي ياخوها كما هي. الحماية ما تبدّلتش، وكي الصورة تتنحّى نسخها تتنحّى معاها.
 * 2) «اليوم» في الإدارة: كانت 8 موجات للقاعدة وحدة ورا وحدة. الخطوة الجاية متاع الملفّات تبدا كي توصل قائمة المشاريع،
 *    القصّة والفريق في getSites مع بعضهم، والعروض في نفس رحلة بقيّة معطيات الملفّ.
 */

const read = (f: string) => readFileSync(f, 'utf8')

describe('الصور: النسخة الصغيرة تتحفظ في التخزين', () => {
  const STORAGE = read('lib/storage.ts')
  const ROUTE = read('app/api/files/[kind]/[id]/route.ts')

  it('النسخة حذا الأصلية، في السلال اللي فيها تصاور برك', () => {
    expect(STORAGE).toContain("const RESIZED: readonly UploadKind[] = ['photo', 'offer', 'model', 'partner', 'site', 'ad']")
    expect(STORAGE).toContain('return `${path}.w${width}.${ext}`')
    // وAVIF زادة (السرعة S2، 10/12/2026)، كلّ نوع باسمو
    expect(STORAGE).toContain('upload(variantPath(path, width, ext), bytes, { contentType: VARIANT_MIME[ext], upsert: true })')
    expect(STORAGE).toContain("const VARIANT_MIME: Record<VariantExt, string> = { webp: 'image/webp', jpg: 'image/jpeg', avif: 'image/avif' }")
    // الوثائق (PDF، Excel، وثائق المطلب والمشروع) ما عندهمش نسخ
    for (const kind of ['document', 'project', 'citizen', 'candidature']) expect(STORAGE).not.toMatch(new RegExp(`RESIZED[^\\n]*'${kind}'`))
  })

  it('كي الصورة تتنحّى، نسخها الكلّ تتنحّى معاها (حتّى في سلّة المحذوفات والمسح النهائي)', () => {
    expect(STORAGE).toContain('const paths = RESIZED.includes(kind) ? [path, ...IMAGE_WIDTHS.flatMap((w) => VARIANT_EXTS.map((e) => variantPath(path, w, e)))] : [path]')
    expect(STORAGE).toContain('.remove(paths)')
    expect(STORAGE).toContain("const VARIANT_EXTS: readonly VariantExt[] = ['webp', 'jpg', 'avif']")
    // ما فمّاش حذف من التخزين يفوّت removeStored (غير سلّة الفيديوات، بلا نسخ)
    for (const f of ['lib/actions/corbeille.ts', 'lib/actions/ads.ts', 'lib/actions/architect-models.ts', 'lib/actions/articles.ts', 'lib/actions/media.ts']) {
      expect(read(f).replace(/storage\.from\(VIDEO_BUCKET\)\.remove/g, ''), f).not.toMatch(/storage\s*\.from\([^)]*\)\s*\.remove/)
    }
  })

  it('المسار يقرا النسخة قبل الأصلية، ويحفظها بعد ما يوصل الجواب', () => {
    expect(ROUTE).toContain('return want && RESIZABLE.test(mime) ? readVariant(kind, path, want.width, want.ext) : readStored(kind, path)')
    expect(ROUTE).toContain('if (kept) return fileResponse(kept, outMime, outName, cache)')
    expect(ROUTE).toContain('after(() => storeVariant(kind, path, want.width, want.ext, small))')
    // الأصلية بلا ?w تقعد كيما هي
    expect(ROUTE).toContain('if (!want || !RESIZABLE.test(mime)) {')
  })

  it('الفروع الستّة متاع التصاور تمرّ الكلّ بـimageResponse، بعد فحصها', () => {
    for (const kind of ['offer', 'model', 'partner', 'ad', 'photo']) {
      const start = ROUTE.indexOf(`if (kind === '${kind}') {`)
      const branch = ROUTE.slice(start, ROUTE.indexOf('\n  }\n', start))
      expect(branch, kind).toContain(`return imageResponse('${kind}', `)
      expect(branch, kind).not.toContain('readStored(')
    }
    const site = ROUTE.slice(ROUTE.indexOf("if (kind === 'site') {"), ROUTE.indexOf('  const session = await getSession()'))
    // الحضيرة: القراية تبدا مع فحص الفريق (كيما قبل)، والجواب بعد الفحص
    expect(site).toContain("const stored = firstRead('site', media.storage_path, mime, want)")
    expect(site.indexOf('if (!team && !client) return notFound()')).toBeLessThan(site.indexOf("return imageResponse('site', "))
  })
})

describe('«اليوم»: أقلّ موجات للقاعدة', () => {
  it('الخطوة الجاية متاع الملفّات تبدا كي توصل قائمة المشاريع', () => {
    const q = read('lib/today-queue.ts')
    // 09/12/2026 (tests/vitesse-touwa.test.ts): the files' facts come with the list itself (FILE_EMBED), so getFileStepsOf
    expect(q).toContain('const stepsRead = projectsRead.then((list) => (list.length > 0 ? getFileStepsOf(list.map(withContractPriced)) : new Map<string, FileStep>()))')
    expect(q).toContain('      projectsRead,\n      stepsRead,')
    expect(q).not.toContain('await getFileSteps(projects)')
  })

  it('getSites: القصّة والفريق مع بعضهم', () => {
    const s = read('lib/site-queries.ts')
    expect(s).toContain("const [{ data: storyRows }, { data: mine }] = await Promise.all([")
  })

  it('معطيات الملفّ: العروض في نفس الرحلة، بالمشروع عبر الإصدار والديفي', () => {
    const f = read('lib/project-file-queries.ts')
    expect(f).toContain(".select('version_id, status, sent_at, responded_at, estimate_versions!inner(cost_estimates!inner(project_id))')")
    expect(f).toContain(".in('estimate_versions.cost_estimates.project_id', ids)")
    expect(f).not.toContain(".in('version_id', versionIds)")
    // والتوزيع على المشاريع ما تبدّلش: بالإصدار
    expect(f).toContain('offers: offers.filter((o) => projectOf.get(o.version_id) === p.id),')
  })
})
