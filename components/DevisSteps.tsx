import Link from 'next/link'
import { btnGhost, btnPrimary } from '@/components/ui'
import { finalFromEstimativeAction } from '@/lib/actions/metres'
import { ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

export type DevisStep = { metreId: string; versionId: string; status: string } | null

/**
 * المسار في نفس الشاشة (29/11/2026، صاحب المشروع: «الميتري والبوردورو والدوفي والكلهم يكونوا فرد انترفاس»): المطلب ←
 * الديفي التقديري ← الديفي النهائي، وين وصلنا، ورابط كلّ واحد. ومعاهم «اطبع البوردرو» / «اطبع الديفي» ديما، و«اعمل
 * الديفي النهائي» من التقديري.
 */
export default function DevisSteps({
  locale,
  t,
  metreId,
  kind,
  sent,
  versionId,
  request,
  estimative,
  final,
  canFinal,
}: {
  locale: Locale
  t: Dict
  metreId: string
  kind: string
  sent: boolean
  versionId: string | null
  request: { id: string; ref: string } | null
  estimative: DevisStep
  final: DevisStep
  canFinal: boolean
}) {
  const e = t.metres.estimative
  const status = (s: string) => (t.estimates.status as Record<string, string>)[s] ?? s
  const chip = (n: number, label: string, step: DevisStep, here: boolean) => (
    <li className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${here ? 'border-brand bg-brand-soft font-bold text-brand' : 'border-line bg-surface text-ink-soft'}`}>
      <span className="num grid h-5 w-5 place-items-center rounded-full bg-line text-[0.7rem] font-bold text-ink">{n}</span>
      {step && !here ? (
        <Link href={`/${locale}/admin/metres/${step.metreId}`} className="hover:underline">
          {label} · {status(step.status)}
        </Link>
      ) : (
        <span>
          {label} · {step ? status(step.status) : e.notYet}
        </span>
      )}
    </li>
  )

  return (
    <div id="devis-steps" className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <ol className="flex flex-wrap items-center gap-2" aria-label={e.steps}>
        <li className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink-soft">
          <span className="num grid h-5 w-5 place-items-center rounded-full bg-line text-[0.7rem] font-bold text-ink">1</span>
          {request ? (
            <Link href={`/${locale}/admin/demandes/${request.id}`} className="hover:underline">
              {e.stepRequest} <span className="num">{ltr(request.ref)}</span>
            </Link>
          ) : (
            <span>
              {e.stepRequest} · {e.notYet}
            </span>
          )}
        </li>
        {chip(2, e.stepEstimative, estimative, kind === 'approximatif')}
        {chip(3, e.stepFinal, final, kind === 'definitif')}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Link id="print-bordereau" href={`/${locale}/admin/metres/${metreId}/imprimer`} className={btnGhost}>
          {e.print}
        </Link>
        {sent && versionId && (
          <Link id="print-devis" href={`/${locale}/admin/devis/${versionId}/imprimer`} className={btnGhost}>
            {e.printDevis}
          </Link>
        )}
        {canFinal && kind === 'approximatif' && !final && (
          <form action={finalFromEstimativeAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="metre_id" value={metreId} />
            <button id="make-final" type="submit" className={btnPrimary} title={e.makeFinalHint}>
              {e.makeFinal}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
