import { notFound, redirect } from 'next/navigation'
import { Card, Empty, Field, FormActions, Notice, PageHead, Submit, Textarea } from '@/components/admin/kit'
import { saveStoryTextAction } from '@/lib/actions/prospect-stories'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { isUuid } from '@/lib/form'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import { STORY_BODY_MAX, accountOpened, storyAuthorOf } from '@/lib/prospect-stories'
import { getProspectForStory, getStoryOfProspect } from '@/lib/prospect-stories-queries'
import '@/styles/v4/prospection-board.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: prospectionBoardDict(toLocale((await params).locale)).story.write }
}

/**
 * «وثّق قصّة النجاح» — الشاشة الأولى (11/12/2026): السطرين. كي القصّة موجودة تتحلّ هي (التصاور، الفيديو، والبعث).
 * للعون اللي عندو الشركة، وكي الشركة حلّت حسابها.
 */
export default async function WriteStoryPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ p?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const session = await requireStaff(locale, 'suppliers.read')
  const t = getDict(locale)
  const d = prospectionBoardDict(locale)
  const s = d.story
  const base = `/${locale}/admin/prospection`
  if (!sp.p || !isUuid(sp.p)) notFound()

  const [company, existing] = await Promise.all([getProspectForStory(sp.p), getStoryOfProspect(sp.p)])
  if (!company) notFound()
  if (existing) redirect(`${base}/histoires/${existing.id}`)
  const mine = storyAuthorOf(company) === session.userId
  const back = `/${locale}/tache/commercial?p=${company.id}`

  return (
    <>
      <PageHead back={{ href: back, label: d.agent.back }} kicker={s.kicker} title={s.write} sub={s.writeHint} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      {!mine || !accountOpened(company) ? (
        <Empty ai="trophy" title={!mine ? s.notYours : s.noAccount} />
      ) : (
        <Card
          title={<bdi>{company.company_name}</bdi>}
          sub={
            <span className="num">
              {ltr(company.ref)}
              {company.phone ? ` · ${ltr(displayPhone(company.phone))}` : ''}
            </span>
          }
          ai="trophy"
        >
          <form action={saveStoryTextAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="prospect" value={company.id} />
            <Field label={s.bodyLabel} htmlFor="story-body" hint={s.bodyHint} wide>
              <Textarea id="story-body" name="body" rows={4} maxLength={STORY_BODY_MAX} placeholder={s.bodyPlaceholder} dir="auto" required />
            </Field>
            <FormActions>
              <Submit kind="gold">{s.save}</Submit>
            </FormActions>
          </form>
        </Card>
      )}
    </>
  )
}
