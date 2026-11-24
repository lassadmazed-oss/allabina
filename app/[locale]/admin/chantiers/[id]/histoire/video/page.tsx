import { notFound } from 'next/navigation'
import StoryVideoInput from '@/components/StoryVideoInput'
import { Banner, Card, PageHeader } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPhaseRows, getPhases, getSiteProject, getStory, getStoryAccess } from '@/lib/site-queries'
import { currentPhase } from '@/lib/sites'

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
  const session = await requireStaff(locale, 'sites.work')
  if (!isUuid(id)) notFound()
  const access = await getStoryAccess(session, id)
  if (!access?.prepare) notFound()

  const [project, story, phases, phaseRows] = await Promise.all([getSiteProject(id), getStory(id), getPhases(), getPhaseRows(id)])
  if (!project) notFound()
  const locked = story?.status === 'published' && !access.validator

  return (
    <>
      <PageHeader title={c.storyVideoTitle} lede={`${project.name} · ${project.ref}`} />
      <Card>
        <p className="mb-4 text-sm leading-7 text-muted">{c.storyVideoHint}</p>
        {locked ? (
          <Banner tone="info">{t.err.story_published}</Banner>
        ) : (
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
        )}
      </Card>
    </>
  )
}
