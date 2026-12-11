import { notFound } from 'next/navigation'
import StoryVideoInput from '@/components/StoryVideoInput'
import { Card } from '@/components/ui'
import { PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPhaseRows, getPhases, getSiteProject, getStoryAccess } from '@/lib/site-queries'
import { currentPhase } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.storyVideoTitle }
}

/**
 * «زيد فيديو» لقصّة النجاح — «ينجّم يصوّر فيديو، في لقاء مع مول المحلّ ولّا في لقاء مع الحريف يحكي فيه القصّة متاعو …
 * في كلّ طور … والساتيسفاكسيون متاعو» (صاحب المشروع، 24/11/2026). شاشة وحدها؛ بعد الإرسال يرجع للقصّة والنتيجة فوق.
 * الكاميرا والميكرو مسموحين في هذه الصفحة وحدها (next.config.mjs).
 */
export default async function StoryVideoPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const c = t.chantier
  // باب القصّة (25/11/2026): مكلَّف بها، أو يحضّر القصص في حضيرة يدخلها
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getPhases(), getPhaseRows(id)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  const access = await getStoryAccess(session, id)
  if (!access?.prepare) notFound()

  const [project, phases, phaseRows] = (await dataRead)!
  if (!project) notFound()

  return (
    <>
      <PageHead title={c.storyVideoTitle} sub={`${project.name} · ${project.ref}`} />
      <Card>
        <p className="mb-4 text-sm leading-7 text-muted">{c.storyVideoHint}</p>
        <StoryVideoInput
          locale={locale}
          projectId={id}
          phases={phases.map((p) => ({ code: p.code, name: nameOf(locale, p) }))}
          defaultPhase={currentPhase(phases, phaseRows)?.code ?? ''}
          donePath={`/${locale}/admin/chantiers/${id}/histoire?ok=story_video_added`}
          labels={{
            speaker: c.speakerLabel,
            speakers: c.speakers,
            phase: c.mediaPhase,
            noPhase: c.noPhase,
            rating: c.satisfaction,
            ratingHint: c.satisfactionHint,
            caption: c.videoCaption,
            record: c.recordHere,
            recordHint: c.recordHereHint,
            pick: c.pickVideo,
            pickHint: c.pickVideoHint,
            start: c.recordStart,
            stop: c.recordStop,
            switchCamera: c.switchCamera,
            retake: c.retake,
            send: c.sendToStory,
            uploading: c.uploadingVideo,
            saving: c.savingVideo,
            cameraBlocked: c.cameraBlocked,
            tooBig: t.err.video_too_big,
            limit: c.recordLimit,
          }}
          errors={t.err}
        />
      </Card>
    </>
  )
}
