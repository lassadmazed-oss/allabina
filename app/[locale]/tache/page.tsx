import { redirect } from 'next/navigation'
import TaskCards from '@/components/tache/TaskCards'
import { TacheFlash, TaskEmpty } from '@/components/tache/Parts'
import { Banner } from '@/components/ui'
import { getDict, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { isDirector, myTaches } from '@/lib/tache'
import { requireTaskSpace } from '@/lib/tache-access'
import { waitingCounts } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).space }
}

/**
 * «مهامي» (07/12/2026، «المهام بالكعبة»): الشخص يشوف المهام اللي عطاهالو المدير برك — كلّ مهمّة بطاقة، وكم حاجة
 * تستنّى فيها. مهمّة وحدة: يدخل لشاشتها طول، بلا خطوة وسطى («مهمّة واحدة = شاشة واحدة صافية»).
 */
export default async function TacheHubPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const session = await requireTaskSpace(locale)
  const mine = myTaches(session)
  if (mine.length === 1 && !sp.ok && !sp.err) redirect(`/${locale}/tache/${mine[0]!.key}`)
  const counts = mine.length > 0 ? await waitingCounts(session) : {}
  const first = session.fullName.trim().split(/\s+/)[0] ?? ''

  return (
    <>
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
      {/* compact (09/12/2026): the eight tasks on one screen — a smaller head, its line from 640px */}
      <header className="mb-3 sm:mb-5">
        <p className="font-display text-sm font-medium text-muted">
          {w.greet} <span id="tache-greet">{first}</span>
        </p>
        <h1 id="tache-hub-title" className="display mt-0.5 text-xl font-extrabold text-ink sm:text-2xl">
          {mine.length === 1 ? (
            w.oneTask
          ) : (
            <>
              <span className="num">{mine.length}</span> {w.nTasks}
            </>
          )}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-soft max-sm:hidden">{w.hubLede}</p>
      </header>

      {isDirector(session) && (
        <div className="mb-3 sm:mb-4">
          <Banner tone="info">{w.director}</Banner>
        </div>
      )}

      {mine.length === 0 ? <TaskEmpty id="tache-empty" icon="toolbox" title={w.noTasks} text={w.noTasksText} /> : <TaskCards defs={mine} words={w} locale={locale} counts={counts} />}
    </>
  )
}
