import { notFound } from 'next/navigation'
import StoryPhotoInput from '@/components/StoryPhotoInput'
import { Card } from '@/components/ui'
import { PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPhaseRows, getPhases, getSiteProject, getStoryAccess } from '@/lib/site-queries'
import { PHOTOS_PER_UPLOAD, currentPhase } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.storyPhotosTitle }
}

/**
 * «زيد تصاور» لقصّة النجاح — «ما عندوش لا تحمل صور ولا عنده الكاميرا» (صاحب المشروع، 24/11/2026).
 * شاشة وحدها (كلّ بوطون يهزّ لانترفاس أخرى): الطور، الكاميرا ولّا التليفون، وبعد الإرسال يرجع للقصّة والنتيجة فوق.
 * التصاور تدخل القصّة طول.
 */
export default async function StoryPhotosPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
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
      <PageHead title={c.storyPhotosTitle} sub={`${project.name} · ${project.ref}`} />
      <Card>
        <p className="mb-4 text-sm leading-7 text-muted">{c.storyPhotosHint}</p>
        <StoryPhotoInput
          locale={locale}
          projectId={id}
          phases={phases.map((p) => ({ code: p.code, name: nameOf(locale, p) }))}
          defaultPhase={currentPhase(phases, phaseRows)?.code ?? ''}
          perUpload={PHOTOS_PER_UPLOAD}
          donePath={`/${locale}/admin/chantiers/${id}/histoire?ok=story_photos_added`}
          labels={{
            phase: c.mediaPhase,
            noPhase: c.noPhase,
            take: c.takePhoto,
            takeHint: c.takePhotoHint,
            pick: c.storyPickPhotos,
            pickHint: c.storyPickPhotosHint,
            chosen: c.storyPhotosChosen,
            clear: c.clearChosen,
            caption: c.photoCaption,
            send: c.sendToStory,
            preparing: c.preparing,
            sending: c.sending,
          }}
          errors={t.err}
        />
      </Card>
    </>
  )
}
