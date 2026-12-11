import { notFound } from 'next/navigation'
import SiteVideoInput from '@/components/SiteVideoInput'
import { Card } from '@/components/ui'
import { PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { formatDate } from '@/lib/format'
import { isUuid, withFlash } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getReport, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { isIsoDate, reportDateOk, tunisToday } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.reportVideoTitle }
}

/**
 * «زيد فيديو» لتقرير اليوم (28/11/2026، سيف: «خليه يهز تصاور الكل والفيديوهات الكل ونقص انت في الكبر نتاعهم»).
 * شاشة وحدها: يتصوّر هنا ولّا يتختار من التليفون، يتصغّر كان كبير، وبعد الإرسال يرجع لخطوة الصور والنتيجة فوق.
 * الكاميرا والميكرو مسموحين في هذه الصفحة (next.config.mjs).
 */
export default async function ReportVideoPage({ params }: { params: Promise<{ locale: string; id: string; date: string }> }) {
  const { locale: rawLocale, id, date } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const c = t.chantier
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id) && isIsoDate(date)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getReport(id, date)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const [project, report] = (await dataRead)!
  if (!project) notFound()
  // نفس القاعدة متاع تقرير اليوم: يومٌ بلا تقرير يتحلّ كان يتكتبلو واحد
  if (!report && !reportDateOk(date, tunisToday(), access.all)) notFound()

  const photosStep = `/${locale}/admin/chantiers/${id}/rapport/${date}?step=photos`

  return (
    <>
      <PageHead title={c.reportVideoTitle} sub={`${project.name} · ${formatDate(date)}`} />
      <Card>
        <p className="mb-4 text-sm leading-7 text-muted">{c.reportVideoHint}</p>
        <SiteVideoInput
          locale={locale}
          projectId={id}
          date={date}
          donePath={withFlash(photosStep, 'ok', 'video_added')}
          labels={{
            caption: c.reportVideoCaption,
            record: c.recordHere,
            recordHint: c.recordHereHint,
            pick: c.pickVideo,
            pickHint: c.reportPickVideoHint,
            start: c.recordStart,
            stop: c.recordStop,
            switchCamera: c.switchCamera,
            retake: c.retake,
            send: c.reportVideoSend,
            shrinking: c.videoShrinking,
            keepOpen: c.videoKeepOpen,
            uploading: c.uploadingVideo,
            saving: c.reportVideoSaving,
            cameraBlocked: c.cameraBlocked,
            tooBig: c.reportVideoTooBig,
            tooLong: c.videoTooLong,
            limit: c.recordLimit,
            sizeNote: c.videoSizeNote,
          }}
          errors={t.err}
        />
      </Card>
    </>
  )
}
