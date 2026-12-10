import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «حضيرتك» — فرجة الحريف على التقارير والتصاور (سيف، 29/11/2026): «الحريف يشوف التقارير والتصاور وما يصدقش
 * عليهم… يبعث لنا ملاحظاته بار ميل… واحنا نجاوبوها عليه. ما عندوش انترفونسيون باش يصادق».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const lib = read('lib/client-site.ts')
const page = read('app/[locale]/citoyen/(espace)/demandes/[id]/chantier/page.tsx')
const request = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
const route = read('app/api/files/[kind]/[id]/route.ts')

describe('شنوّة يوصل للحريف', () => {
  it('كان التقارير اللي صادقت عليها الإدارة', () => {
    const reports = lib.slice(lib.indexOf('export async function getClientReports'))
    expect(reports).toContain(".eq('status', 'validated')")
    expect(lib.slice(lib.indexOf('export async function clientSiteSummary'))).toContain(".eq('status', 'validated')")
    expect(lib).not.toMatch(/'submitted'|'draft'/)
  })

  it('من التقرير: شنوّة تخدم برك — لا المشاكل، لا المصاريف، لا الخدّامة، لا الأسماء', () => {
    expect(lib).toContain(".from('site_report_entries').select('report_id, body')")
    for (const hidden of ['issues', 'site_report_costs', 'site_report_workers', 'full_name', 'author_id', 'uploaded_by', 'weather', 'return_note'])
      expect(lib, hidden).not.toContain(hidden)
    for (const hidden of ['issues', 'costs', 'author', 'uploader']) expect(page, hidden).not.toContain(hidden)
  })

  it('التصاور: متاع التقارير المصادق عليها في مشروعو، واللي نحّاها مسؤول النشر لا', () => {
    expect(lib).toContain(".in('report_id', ids)")
    expect(lib).toContain(".eq('project_id', projectId)")
    expect(lib).toContain(".is('discarded_at', null)")
    const sees = lib.slice(lib.indexOf('export async function citizenSeesSiteMedia'), lib.indexOf('export async function clientSiteSummary'))
    expect(sees).toContain('media.discarded_at')
    expect(sees).toContain("report?.status === 'validated'")
    expect(sees).toContain('report.project_id === media.project_id')
    expect(sees).toContain('citizenOwnsProject(citizenId, media.project_id)')
  })

  it('المشروع مشروعُه: مطلب بمعرّفو وبملفّ صاحب الجلسة، ومربوط بمشروع', () => {
    // and neither in the bin (manager 10/12/2026, tests/client-bin-1012.test.ts)
    expect(lib).toMatch(/\.eq\('citizen_id', citizenId\)\s*\.eq\('project_id', projectId\)/)
    expect(page).toContain('requireCitizen(locale)')
    expect(page).toContain(".eq('id', id).eq('citizen_id', session.citizenId)")
    expect(page).toContain('if (!request || !projectId) notFound()')
  })
})

describe('يتفرّج برك، وملاحظاتو بالإيميل', () => {
  it('لا فورم، لا زرّ مصادقة، لا أكشن', () => {
    expect(page).not.toMatch(/<form|action=|'use client'|Action\b|validate|approve/)
    expect(page).not.toContain('@/lib/actions')
  })

  it('الإيميل لعنوان الشركة، بالموضوع ورقم المطلب، وواحد على كلّ نهار', () => {
    expect(page).toContain('mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}')
    expect(page).toContain('const subject = `${x.mailSubject} ${request.ref}`')
    // قائمة التقارير في components/client/ClientReports.tsx (07/12/2026)، نفسها في باب «صور الورشة»
    expect(read('components/client/ClientReports.tsx')).toContain('mailto(`${subject} — ${plainDay(r.date)}`)')
    expect(page).toContain('id="client-site-mail"')
  })

  it('الكلام: يتفرّج برك، ما عندو حتّى حاجة يصادق عليها، والتبديل يتحسب قبل', () => {
    expect(ar.clientSite.viewOnly).toContain('تتفرّج برك')
    expect(ar.clientSite.viewOnly).toContain('ما عندك حتّى حاجة تصادق عليها')
    expect(ar.clientSite.mailBody).toContain('نحسبولك قدّاش تتكلّف')
    expect(fr.clientSite.viewOnly).toContain('Vous n’avez rien à valider')
    expect(Object.keys(fr.clientSite).sort()).toEqual(Object.keys(ar.clientSite).sort())
  })
})

describe('الطريق للصفحة والتصاور', () => {
  it('صفحة المطلب: بطاقة «حضيرتك» متى المطلب مربوط بمشروع', () => {
    expect(request).toContain('architect_id, project_id')
    // its project, unless in the bin (lib/client-bin.ts liveProjectId)
    expect(request).toContain('projectId ? clientSiteSummary(projectId) : Promise.resolve(null)')
    expect(request).toContain('href={`/${locale}/citoyen/demandes/${id}/chantier`}')
    expect(request).toContain('id="client-site"')
  })

  it('/api/files/site: الحريف يوصل كان بعد ما الفريق والنشر ما عندهمش الحقّ، وغير ذلك «غير موجود»', () => {
    const site = route.slice(route.indexOf("if (kind === 'site')"), route.indexOf("if (kind === 'photo')"))
    expect(site).toContain("select('id, project_id, report_id, storage_path, mime, in_story, discarded_at')")
    expect(site).toContain('!!viewer.citizenId && (await citizenSeesSiteMedia(viewer.citizenId, media))')
    expect(site).toContain('if (!team && !client) return notFound()')
    // تصويرة الحريف ما تتخبّاش في الكاش العمومي
    // (تتحفظ في تليفون صاحبها برك، نهار — السرعة، 03/12/2026)
    // المنشورة: المتصفّح أسبوع والـCDN نهار (السرعة S3، 10/12/2026)
    expect(site).toContain("published ? SITE_PUBLIC_CACHE : 'private, max-age=86400, immutable'")
  })

  it('الفيديو المرفوع: رابط موقّع قصير، يتولّد بعد ما ثبتنا اللي المشروع مشروعُه', () => {
    expect(page.indexOf('if (!request?.project_id) notFound()')).toBeLessThan(page.indexOf('await videoLinks('))
    expect(page).toContain("m.kind === 'video' && m.storage_path")
  })
})
