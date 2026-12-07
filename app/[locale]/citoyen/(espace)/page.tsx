import Link from 'next/link'
import IqtirahiCard from '@/components/IqtirahiCard'
import { HousingStatusPill } from '@/components/status'
import { ClientKpis, NextStepCard, StageStrip } from '@/components/client/ClientParts'
import { Card, Flash, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { currentStageNo } from '@/lib/client-space-calc'
import { getClientOverview } from '@/lib/client-space'
import { formatDate, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getCitizenFeedback } from '@/lib/iqtirahi-queries'
import { fill } from '@/lib/lbina-text'
import { emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSpace.doors.progress }
}

/**
 * C1 «تقدّم مشروعي» (07/12/2026، «استوديو التصميم»): أوّل شاشة للحريف — آخر خبر من الورشة في البطاقة الذهبية،
 * الأرقام الثلاثة (الميزانية · المدفوع · التقدّم)، شريط المراحل، و«اقتراحي وتجربتي» تحت. ما عندوش مشروع بعد: الخطوة
 * الجاية وحدها. المطالب والإشعارات والمحاكاة ولّاو في باب «الديفي والعقد».
 *
 * كلّ قراءة بمعرّف ملفّ صاحب الجلسة — لا شيء يُقرأ بمعرّف من العنوان.
 */
export default async function CitizenHome({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = t.clientSpace
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const [{ data: me }, overview, feedback] = await Promise.all([
    sb().from('citizens').select('email').eq('id', session.citizenId).maybeSingle(),
    getClientOverview(session.citizenId),
    getCitizenFeedback(session.citizenId),
  ])
  const { project, request, stages, news } = overview
  const stageNo = currentStageNo(stages)
  const stage = stages[Math.min(stageNo, stages.length) - 1]
  const allDone = stages.length > 0 && stages.every((s) => s.state === 'done')

  return (
    <>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {/* من ما كتبش إيميله نذكّروه: الديفي والمعاملة الكلّ بالإيميل (28/11/2026)، وبيه يرجّع حسابو وحدو (23/11/2026) */}
      {me && !me.email && (
        <div id="add-email" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-light bg-gold-soft px-4 py-3">
          <p className="min-w-0 text-sm leading-6 text-ink">
            <span className="display font-bold text-brand-deep">{t.space.addEmailTitle}:</span> {t.space.addEmailBody}
          </p>
          <Link id="add-email-open" href={emailStep(locale, base)} className={`${btnPrimary} ${btnSmall}`}>
            {t.space.addEmailCta}
          </Link>
        </div>
      )}

      {project ? (
        <div className="grid gap-4">
          <section id="client-news" className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-[1.5px] border-[#f2d77e] bg-gold-soft px-4 py-3">
            <div className="min-w-0">
              {stage && (
                <h1 className="display text-base leading-7 font-extrabold text-ink sm:text-lg">
                  {allDone ? fill(d.stageAllDone, { phase: nameOf(locale, stage) }) : fill(d.stageLine, { n: stageNo, total: stages.length, phase: nameOf(locale, stage) })}
                </h1>
              )}
              <p className="text-sm leading-6 text-ink-soft">
                <span className="num me-1 font-bold text-brand">{ltr(project.ref)}</span>
                {news ? fill(d.newsLine, { date: formatDate(news.date), media: news.media }) : d.newsNone}
              </p>
              {news?.text && <p className="text-sm leading-6 text-ink">{news.text}</p>}
            </div>
            <Link id="client-news-photos" href={`${base}/chantier`} className={`${btnGold} ${btnSmall}`}>
              {d.seePhotos}
            </Link>
          </section>
          <ClientKpis project={project} paid={overview.statement?.paid ?? 0} progress={overview.progress} locale={locale} t={t} />
          <Card title={d.stagesTitle}>
            <StageStrip stages={stages} locale={locale} t={t} />
          </Card>
        </div>
      ) : request ? (
        <div id="client-next" className="grid gap-2">
          <NextStepCard title={d.noProjectTitle} body={d.noProjectBody} href={`${base}/devis`} cta={d.doors.devis} />
          <p className="flex flex-wrap items-center gap-2 px-1 text-sm text-ink-soft">
            <span className="num font-bold text-brand">{ltr(request.ref)}</span>
            <HousingStatusPill status={request.status} t={t} />
          </p>
        </div>
      ) : (
        <div id="client-next">
          <NextStepCard title={d.noRequestTitle} body={d.noRequestBody} href={`${base}/demandes/nouvelle`} cta={d.newRequest} />
        </div>
      )}

      {/* «اقتراحي وتجربتي» في أوّل شاشة كيما «استوديو التصميم» C1: النجوم، الاقتراح، والفيديو المصغّر للمونتاج (T2) */}
      <div className="mt-6">
        <IqtirahiCard locale={locale} t={t} history={feedback} />
      </div>
    </>
  )
}
