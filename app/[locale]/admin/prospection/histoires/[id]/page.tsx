import { notFound } from 'next/navigation'
import { Card, Field, FormActions, Notice, PageHead, Pill, Submit, Textarea, btn } from '@/components/admin/kit'
import { getOwnerNames } from '@/components/admin/areas/partners/data'
import StoryUpload from '@/components/admin/prospection/StoryUpload'
import { removeStoryMediaAction, reviewStoryAction, saveStoryTextAction, sendStoryAction } from '@/lib/actions/prospect-stories'
import { requireStaff } from '@/lib/auth'
import { fileImage } from '@/lib/file-image'
import { isUuid } from '@/lib/form'
import { fillText, formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import { STORY_BODY_MAX, STORY_NOTE_MAX, STORY_PHOTOS_MAX, STORY_TONE, STORY_VIDEOS_MAX, storyEditable, storyMissing, storyVisible } from '@/lib/prospect-stories'
import { getStoryFile } from '@/lib/prospect-stories-queries'
import { VIDEO_MAX_BYTES } from '@/lib/story-media'
import '@/styles/v4/prospection-board.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: prospectionBoardDict(toLocale((await params).locale)).story.kicker }
}

/**
 * ملفّ قصّة نجاح (11/12/2026). العون (صاحبها) يكتب، يهبّط التصاور والفيديو، ويبعثها كي مازالت عندو (مسودّة ولّا رجعتلو).
 * اللي يتابع الشركاء يقبلها ولّا يرجّعها بسبب كي تستنّى. المقبولة تبان للفريق الكلّ؛ الباقي لصاحبها وللمدير برك.
 */
export default async function StoryFilePage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ok?: string; err?: string; open?: string }> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const session = await requireStaff(locale, 'suppliers.read')
  if (!isUuid(id)) notFound()
  const file = await getStoryFile(id)
  if (!file) notFound()
  const { story, company, media, videos } = file
  const manager = session.permissions.has('suppliers.followup')
  if (!storyVisible(story, { userId: session.userId, followup: manager })) notFound()

  const t = getDict(locale)
  const d = prospectionBoardDict(locale)
  const s = d.story
  const u = s.upload
  const base = `/${locale}/admin/prospection`
  const author = story.agent_id === session.userId
  const editable = author && storyEditable(story.status)
  const photos = media.filter((m) => m.kind === 'photo')
  const clips = media.filter((m) => m.kind === 'video')
  const missing = storyMissing(story.body, media.length)
  const names = await getOwnerNames([story.agent_id, story.reviewed_by ?? ''])
  const reviewer = story.reviewed_by ? (names.get(story.reviewed_by) ?? '—') : '—'
  const errors = { ...(t.err as Record<string, string>) }

  return (
    <>
      <PageHead
        back={{ href: `${base}/histoires`, label: s.title }}
        kicker={s.kicker}
        title={<bdi>{company?.company_name ?? '—'}</bdi>}
        sub={
          <span className="num">
            {company ? ltr(company.ref) : ''} · {s.agent}
            {locale === 'fr' ? '\u202f' : ''}: <bdi>{names.get(story.agent_id) ?? '—'}</bdi>
            {story.sent_at ? ` · ${s.sentOn} ${formatDate(story.sent_at.slice(0, 10))}` : ''}
          </span>
        }
        action={<Pill tone={STORY_TONE[story.status]}>{s.statuses[story.status]}</Pill>}
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {story.status === 'returned' && story.review_note && (
        <p className="ak-notice ak-notice--bad" role="status">
          {fillText(s.returnedBy, { name: reviewer })} <span dir="auto">«{story.review_note}»</span>
        </p>
      )}
      {story.status === 'approved' && story.reviewed_at && <p className="ak-notice ak-notice--ok">{fillText(s.approvedBy, { name: reviewer, day: formatDate(story.reviewed_at.slice(0, 10)) })}</p>}
      {story.status === 'pending' && author && <p className="ak-notice">{s.waiting}</p>}

      <Card title={s.kicker} ai="trophy">
        {editable ? (
          <form action={saveStoryTextAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="prospect" value={story.prospect_id} />
            <Field label={s.bodyLabel} htmlFor="story-body" hint={s.bodyHint} wide>
              <Textarea id="story-body" name="body" rows={4} maxLength={STORY_BODY_MAX} defaultValue={story.body} placeholder={s.bodyPlaceholder} dir="auto" />
            </Field>
            <FormActions>
              <Submit kind="line" size="sm">
                {s.saveText}
              </Submit>
            </FormActions>
          </form>
        ) : (
          <p className="apz-story-body is-full" dir="auto">
            {story.body || '—'}
          </p>
        )}
      </Card>

      <Card title={s.media} ai="upload">
        {media.length === 0 ? (
          <p className="apz-empty">{s.noMedia}</p>
        ) : (
          <ul className="apz-story-media">
            {photos.map((m) => (
              <li key={m.id}>
                <a href={`/api/files/prospect-story/${m.id}`} target="_blank" rel="noopener">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private photo through /api/files, like the site photos */}
                  <img {...fileImage(`/api/files/prospect-story/${m.id}`, 'small')} alt="" loading="lazy" decoding="async" />
                </a>
                {editable && (
                  <form action={removeStoryMediaAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="media" value={m.id} />
                    <button type="submit" className={btn('quiet', 'sm')}>
                      {s.remove}
                    </button>
                  </form>
                )}
              </li>
            ))}
            {clips.map((m) => (
              <li key={m.id} className="is-video">
                {videos.get(m.storage_path) ? <video src={videos.get(m.storage_path)} controls preload="metadata" playsInline /> : <span className="apz-empty">—</span>}
                {editable && (
                  <form action={removeStoryMediaAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="media" value={m.id} />
                    <button type="submit" className={btn('quiet', 'sm')}>
                      {s.remove}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {editable && (
          <StoryUpload
            locale={locale}
            storyId={story.id}
            photosLeft={Math.max(0, STORY_PHOTOS_MAX - photos.length)}
            videoAllowed={clips.length < STORY_VIDEOS_MAX}
            maxVideoBytes={VIDEO_MAX_BYTES}
            labels={u}
            errors={errors}
          />
        )}
      </Card>

      {editable && (
        <Card title={s.send} ai="megaphone">
          <p className="apz-note">{missing ? errors[missing] : s.sendHint}</p>
          <form action={sendStoryAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="story" value={story.id} />
            <FormActions>
              <Submit kind="gold">{s.send}</Submit>
            </FormActions>
          </form>
        </Card>
      )}

      {manager && story.status === 'pending' && (
        <Card title={s.review} ai="handshake" tone="gold" id="story-review">
          <form action={reviewStoryAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="story" value={story.id} />
            <input type="hidden" name="decision" value="approved" />
            <p className="apz-note">{s.approveHint}</p>
            <FormActions>
              <Submit kind="gold">{s.approve}</Submit>
            </FormActions>
          </form>
          <form action={reviewStoryAction} className="apz-story-return">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="story" value={story.id} />
            <input type="hidden" name="decision" value="returned" />
            <Field label={s.reason} htmlFor="story-reason" wide>
              <Textarea id="story-reason" name="note" rows={2} maxLength={STORY_NOTE_MAX} placeholder={s.reasonPlaceholder} dir="auto" required autoFocus={sp.open === 'return'} />
            </Field>
            <FormActions>
              <Submit kind="line">{s.giveBack}</Submit>
            </FormActions>
          </form>
        </Card>
      )}
    </>
  )
}
