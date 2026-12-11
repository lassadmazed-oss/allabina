import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import DayEntryFields from '@/components/DayEntryFields'
import SitePhotoInput from '@/components/SitePhotoInput'
import StepTop from '@/components/StepTop'
import { MediaTile, ReportStatusPill, costLabel, dayLabel } from '@/components/site'
import { TransportCostsBox, WorkersStep } from '@/components/SiteDay'
import { Banner, Card, Empty, Field, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import {
  addReportCostAction,
  addSiteVideoAction,
  removeReportCostAction,
  removeSiteMediaAction,
  returnSiteReportAction,
  saveReportDayAction,
  submitSiteReportAction,
  validateSiteReportAction,
} from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { convertTax } from '@/lib/calc'
import { getLots } from '@/lib/estimates'
import { pastLines } from '@/lib/day-entry'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid, withFlash } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getApprovedTransports, getCostHints, getLastCrew, getMyPastEntries, getSiteWorkers } from '@/lib/site-day-queries'
import { getCosts, getEntries, getLaborChoices, getMedia, getPhaseRows, getPhases, getReport, getSiteAccess, getSiteProject, getTaskTemplates, getTasks, isVideoFile } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { COST_KINDS, PHOTOS_PER_UPLOAD, VAT_CHOICES, WEATHERS, costTotals, currentPhase, isIsoDate, nextStep, reportDateOk, stepOf, stepsFor, tunisToday } from '@/lib/sites'
import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink, photoMeta } from '@/lib/photo-view'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.reportTitle }
}

/**
 * تقرير اليوم، خطوةً خطوة — «هذه تعدّيني لهذه»:
 *   1. شنوّا تعمل (باختيارات جاهزة بضغطة، 25/11/2026)   2. الخدّامة   3. مصاريف أخرى   4. الصور   5. الإرسال
 * كلّ خطوة نموذج واحد وزرّ واحد يسجّل ويفتح التي بعدها. من لا يسيّر الحضيرة (المعماري،
 * المهندس) يكتب ما عمله ويرفع صوره: الخطوتان 2 و3 لا تظهران له.
 */
export default async function SiteReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; date: string }>
  searchParams: Promise<{ ok?: string; err?: string; step?: string }>
}) {
  const { locale: rawLocale, id, date } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، Agent 1): اللي يلزمو كان الحضيرة والنهار يبدا قبل الجلسة؛ واللي يلزمو الصلاحيّة يبدا مع فحص
  // الحضيرة (getSiteAccess) — كانت ثلاثة رحلات وحدة ورا وحدة. الحقوق اللي تحكم فيه (sites.pay، sites.costs، والخطوة
  // اللي تجي منهم) صلاحيّات برك، كيما في accessOf؛ «يصادق» تبدا لكلّ من عندو sites.validate. وكلّ قراية تتستعمل كان
  // بنفس الباب متاعها بعد الفحص، كيما قبل — اللي ما يعدّيش يتلغى بلا ما يترسم. نفس الفحوص بنفس الترتيب
  const valid = isUuid(id) && isIsoDate(date)
  const reportRead = started(valid ? getReport(id, date) : Promise.resolve(null))
  const baseRead = started(
    valid
      ? Promise.all([
          getSiteProject(id),
          reportRead,
          getPhases(),
          getPhaseRows(id),
          reportRead.then((r) => (r ? getEntries([r.id]) : [])),
          reportRead.then((r) => (r ? getMedia(id, { reportId: r.id }) : [])),
        ])
      : Promise.resolve(null),
  )
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  const may = { pay: session.permissions.has('sites.pay'), expenses: session.permissions.has('sites.costs') }
  const mayValidate = session.permissions.has('sites.validate')
  const mayStep = stepOf(sp.step, may)
  const restRead = started(
    Promise.all([
      reportRead.then((r) => (r && (may.pay || may.expenses || mayValidate) ? getCosts([r.id]) : [])),
      may.pay ? getLaborChoices() : Promise.resolve([]),
      mayValidate ? getLots() : Promise.resolve([]),
      // «حاجة معمّرة» (24/11/2026): الخدّامة من تقارير الحضيرة السابقة، والمصاريف تقترح ما كُتب من قبل
      may.pay ? getSiteWorkers(id) : Promise.resolve([]),
      may.pay ? getLastCrew(id, date) : Promise.resolve(null),
      may.expenses ? getCostHints(id) : Promise.resolve({ labels: [], payees: [] }),
      // النقلات الموافَق عليها تُسجَّل في مصاريف اليوم بضغطة (25/11/2026) — في المسودّة برك (تحت)
      mayStep === 'frais' && may.expenses ? getApprovedTransports(id) : Promise.resolve([]),
      // «شنوّا عملت اليوم» بضغطة (25/11/2026): مهامّ الحضيرة المفتوحة، خدمة كلّ مرحلة، وما كتبه هو من قبل
      mayStep === 'jour' ? getTaskTemplates() : Promise.resolve([]),
      mayStep === 'jour' ? getTasks(id) : Promise.resolve([]),
      mayStep === 'jour' ? getMyPastEntries(id, session.userId, date) : Promise.resolve({ last: null, bodies: [] }),
    ]),
  )
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const site = `/${locale}/admin/chantiers/${id}`
  const page = `${site}/rapport/${date}`
  const steps = stepsFor(access)
  const step = stepOf(sp.step, access)
  // السرعة (25/11/2026): كلّ ما في الصفحة يتقرا مع بعضو — كانت أربعة رحلات متتابعة بعد الصلاحيات. اللي يلزمو
  // التقرير (أسطرو، مصاريفو، تصاويرو) يبدا كيف يوصل التقرير، مع الباقي. اللي يلزمو حالة التقرير (مسودّة، مصادَق)
  // يتقرا من قبل ويتعرض كان الحالة تسمح (تحت).
  const [[project, report, phases, phaseRows, entries, media], [costsAll, laborAll, lotsAll, knownAll, lastCrewAll, hintsAll, approvedRead, templatesRead, tasksRead, myPastRead]] =
    await Promise.all([baseRead.then((b) => b!), restRead])
  // كلّ قراية بالباب متاعها، كيما قبل (الصلاحيّة اللي بدات بيها ما تحلّش أكثر من الباب)
  const costs = access.costs || access.validator ? costsAll : []
  const labor = access.pay ? laborAll : []
  const lots = access.validator ? lotsAll : []
  const known = access.pay ? knownAll : []
  const lastCrew = access.pay ? lastCrewAll : null
  const hints = access.expenses ? hintsAll : { labels: [], payees: [] }
  const approvedAll = step === 'frais' && access.expenses ? approvedRead : []
  const templatesAll = step === 'jour' ? templatesRead : []
  const tasksAll = step === 'jour' ? tasksRead : []
  const myPastAll = step === 'jour' ? myPastRead : { last: null, bodies: [] }
  if (!project) notFound()
  // يومٌ بلا تقرير لا يُفتح إلّا إن كان يُكتب له واحد
  if (!report && !reportDateOk(date, tunisToday(), access.all)) notFound()

  const status = report?.status ?? 'draft'
  const draft = status === 'draft'
  const stepHref = (s: string) => `${page}?step=${s}`
  const mine = entries.find((e) => e.author_id === session.userId) ?? null
  const others = entries.filter((e) => e.author_id !== session.userId)
  const laborLines = costs.filter((c) => c.kind === 'labor')
  const otherLines = costs.filter((c) => c.kind !== 'labor')
  const totals = costTotals(costs)
  const phaseCode = report?.phase_code ?? currentPhase(phases, phaseRows)?.code ?? ''
  const photos = media.filter((m) => m.kind === 'photo')
  // الفيديو المرفوع (28/11/2026) يتشاف في بلاصتو برابط موقّع قصير الأجل — في خطوة الصور برك
  const videoSrc = step === 'photos' ? await videoLinks(media.filter(isVideoFile).map((m) => m.storage_path as string)) : new Map<string, string>()
  const approvedTransports = draft ? approvedAll : []
  const writing = step === 'jour' && status !== 'validated'
  const templates = writing ? templatesAll : []
  const tasks = writing ? tasksAll : []
  const myPast = writing ? myPastAll : { last: null, bodies: [] }
  // من يسيّر الحضيرة يرى مهامّها المفتوحة كلّها؛ العضو يرى مهامّه وما لم يُسنَد لأحد
  const openTasks = tasks
    .filter((x) => x.status !== 'done' && (access.costs || access.tasks || x.assigned_to === session.userId || x.assigned_to === null))
    .map((x) => x.title)
    .slice(0, 12)
  const phaseWork = templates.map((x) => ({ phase_code: x.phase_code, title: locale === 'fr' ? x.title_fr : x.title_ar }))
  const myLines = pastLines(myPast.bodies, [...openTasks, ...phaseWork.map((x) => x.title)])

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
      <input type="hidden" name="date" value={date} />
    </>
  )
  const big = 'min-h-12 w-full text-base sm:w-auto sm:px-8'

  return (
    <>
      <PageHead
        title={t.chantier.reportTitle}
        sub={`${dayLabel(date, locale)} · ${project.name}`}
        action={
          <Link href={site} className={btnGhost}>
            {t.chantier.backToSite}
          </Link>
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <StepTop step={step} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ReportStatusPill status={report ? status : null} t={t} />
        {report && <span className="text-xs text-faint">{ltr(report.ref)}</span>}
      </div>
      {draft && report?.return_note && (
        <div className="mb-4">
          <Banner tone="warn">
            {t.chantier.returned} {report.return_note}
          </Banner>
        </div>
      )}

      {/* ── الخطوات ── */}
      <ol className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {steps.map((s, i) => {
          const on = s === step
          return (
            <li key={s} className="shrink-0">
              <Link
                href={stepHref(s)}
                aria-current={on ? 'step' : undefined}
                className={`flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition ${on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-brand hover:border-brand'}`}
              >
                <span className={`num grid size-6 place-items-center rounded-full text-xs font-extrabold ${on ? 'bg-gold-light text-brand-deep' : 'bg-gold-soft text-gold'}`}>{i + 1}</span>
                {t.chantier.stepNames[s]}
              </Link>
            </li>
          )
        })}
      </ol>

      {/* ── 1. شنوّا تعمل ── */}
      {step === 'jour' && (
        <Card title={t.chantier.myEntry} hint={t.chantier.myEntryHint}>
          {status === 'validated' ? (
            <Banner tone="info">{t.chantier.validatedNote}</Banner>
          ) : (
            <form action={saveReportDayAction} className="grid gap-4">
              {hidden}
              {access.costs && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t.chantier.phase}>
                    <select id="rep-phase" name="phase_code" defaultValue={phaseCode} className={`${inputCls} min-h-11`}>
                      {phases.map((p) => (
                        <option key={p.code} value={p.code}>
                          {nameOf(locale, p)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <fieldset>
                    <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.chantier.weather}</legend>
                    <div className="flex flex-wrap gap-2">
                      {WEATHERS.map((w) => (
                        <label key={w} className="cursor-pointer">
                          <input type="radio" name="weather" value={w} defaultChecked={report?.weather === w} className="peer sr-only" />
                          <span className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                            {t.chantier.weathers[w]}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}
              <DayEntryFields
                body={mine?.body ?? ''}
                issues={mine?.issues ?? ''}
                last={myPast.last ? { label: `${t.chantier.dayChips.last} · ${dayLabel(myPast.last.date, locale)}`, body: myPast.last.body } : null}
                tasks={openTasks}
                templates={phaseWork}
                phase={phaseCode}
                past={myLines}
                issueIdeas={[...t.chantier.dayChips.issueIdeas]}
                inputCls={inputCls}
                labels={{
                  entry: t.chantier.myEntry,
                  tap: t.chantier.dayChips.tap,
                  tasks: t.chantier.dayChips.tasks,
                  phase: t.chantier.dayChips.phase,
                  past: t.chantier.dayChips.past,
                  issues: t.chantier.issues,
                  issuesHint: t.chantier.issuesHint,
                  optional: t.common.optional,
                }}
              />
              <div>
                <button type="submit" className={`${btnPrimary} ${big}`}>
                  {t.chantier.saveNext}
                </button>
              </div>
            </form>
          )}

          {others.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="mb-2 text-sm font-bold text-brand">{t.chantier.othersEntries}</h3>
              <ul className="grid gap-2">
                {others.map((e) => (
                  <EntryItem key={e.id} author={e.author} role={(t.chantier.siteRoles as Record<string, string>)[e.site_role ?? ''] ?? ''} body={e.body} issues={e.issues} issuesLabel={t.chantier.issues} />
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {/* ── 2. الخدّامة بأسمائهم ── */}
      {step === 'equipe' && access.pay && (
        <WorkersStep lines={laborLines} labor={labor} known={known} last={lastCrew} draft={draft} total={totals.labor} hidden={hidden} nextHref={stepHref(nextStep('equipe', access))} payHref={`${site}/khlas`} locale={locale} t={t} />
      )}

      {/* ── 3. مصاريف أخرى ── */}
      {step === 'frais' && access.expenses && (
        <Card title={t.chantier.costsTitle} hint={t.chantier.costsHint}>
          {draft && <TransportCostsBox transports={approvedTransports} hidden={hidden} locale={locale} t={t} />}
          {otherLines.length === 0 ? (
            <Empty>{t.chantier.noCosts}</Empty>
          ) : (
            <ul className="grid gap-2">
              {otherLines.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{c.label}</span>
                    <span className="text-xs text-muted">
                      {(t.chantier.costKinds as Record<string, string>)[c.kind] ?? c.kind}
                      {c.payee ? ` · ${c.payee}` : ''}
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="num text-sm font-bold">{formatMoney(c.amount, locale)}
                    <AmountWords amount={c.amount} locale={locale} /></span>
                    {draft && (
                      <form action={removeReportCostAction}>
                        {hidden}
                        <input type="hidden" name="cost_id" value={c.id} />
                        <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                          {t.common.remove}
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {draft && (
            <form action={addReportCostAction} id="cost-form" className="mt-4 grid gap-3 rounded-lg bg-canvas p-3">
              {hidden}
              <fieldset>
                <legend className="sr-only">{t.expenses.kind}</legend>
                <div className="flex flex-wrap gap-2">
                  {COST_KINDS.map((k, i) => (
                    <label key={k} className="cursor-pointer">
                      <input type="radio" name="kind" value={k} defaultChecked={i === 0} className="peer sr-only" />
                      <span className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                        {t.chantier.costKinds[k]}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {/* «يطلب نقلة وتسجيل مصروف»: لمن دُفع — الناقل، الدكّان. يدخل الدفتر مع المصروف. */}
              <Field label={t.chantier.payee} optional={t.common.optional} hint={t.chantier.payeeHint}>
                <input id="cost-payee" name="payee" minLength={2} maxLength={80} list="cost-payees" autoComplete="off" className={`${inputCls} min-h-11`} />
                <datalist id="cost-payees">
                  {hints.payees.map((payee) => (
                    <option key={payee} value={payee} />
                  ))}
                </datalist>
              </Field>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
                <Field label={t.chantier.costLabel}>
                  <input id="cost-label" name="label" required minLength={2} maxLength={160} list="cost-labels" autoComplete="off" className={`${inputCls} min-h-11`} />
                  <datalist id="cost-labels">
                    {hints.labels.map((label) => (
                      <option key={label} value={label} />
                    ))}
                  </datalist>
                </Field>
                <Field label={t.chantier.costAmount}>
                  {/* مبلغ ما يتفهمش يتوقّف في الهاتف قبل ما يتبعث: اللي مكتوب ما يتمسحش (28/11/2026) */}
                  <input id="cost-amount" name="amount" required inputMode="decimal" dir="ltr" pattern="[0-9٠-٩۰-۹٫.,\s]+" title={t.err.amount_invalid} className={`${inputCls} num min-h-11`} />
                </Field>
                <button type="submit" className={`${btnGhost} min-h-11`}>
                  {t.chantier.addCost}
                </button>
              </div>
            </form>
          )}

          <div className="mt-4">
            {/* «كمّل» يسجّل اللي مكتوب في النموذج قبل ما يعدّي (28/11/2026): فارغ ← يعدّي برك */}
            {draft ? (
              <button id="cost-next" type="submit" form="cost-form" name="then" value="next" formNoValidate className={`${btnPrimary} ${big}`}>
                {t.chantier.next}
              </button>
            ) : (
              <Link href={stepHref('photos')} className={`${btnPrimary} ${big}`}>
                {t.chantier.next}
              </Link>
            )}
          </div>
        </Card>
      )}

      {/* ── 4. الصور ── */}
      {step === 'photos' && (
        <Card title={t.chantier.photosTitle} hint={t.chantier.photosHint}>
          <SitePhotoInput
            locale={locale}
            projectId={id}
            date={date}
            perUpload={PHOTOS_PER_UPLOAD}
            donePath={withFlash(stepHref('photos'), 'ok', 'photos_added')}
            labels={{
              pick: t.chantier.pickPhotos,
              caption: t.chantier.caption,
              send: t.chantier.sendPhotos,
              preparing: t.chantier.preparing,
              sending: t.chantier.sending,
              chosen: t.chantier.photosChosen,
            }}
            errors={{
              generic: t.err.generic,
              file_missing: t.err.file_missing,
              file_too_big: t.err.file_too_big,
              file_type: t.err.file_type,
              too_many_files: t.err.too_many_files,
              date_bad: t.err.date_bad,
              report_date: t.err.report_date,
              site_closed: t.err.site_closed,
            }}
          />

          <div className="mt-5">
            {media.length === 0 ? (
              <Empty>{t.chantier.noPhotos}</Empty>
            ) : (
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                {media.map((m) => (
                  <li key={m.id}>
                    <MediaTile media={m} t={t} src={m.storage_path ? videoSrc.get(m.storage_path) : undefined} meta={photoMeta(m.uploader, dayLabel(date, locale), report && ltr(report.ref))}>
                      {(access.story || (m.uploaded_by === session.userId && !m.in_story)) && (
                        <form action={removeSiteMediaAction}>
                          {hidden}
                          <input type="hidden" name="media_id" value={m.id} />
                          <button type="submit" className={`${btnDanger} ${btnSmall} w-full`}>
                            {t.common.remove}
                          </button>
                        </form>
                      )}
                    </MediaTile>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* فيديو اليوم (سيف، 28/11/2026: «خليه يهز … الفيديوهات الكل ونقص انت في الكبر نتاعهم»): شاشة وحدها */}
          <div className="mt-5 grid gap-2 border-t border-line pt-4">
            <h3 className="text-sm font-bold text-brand">{t.chantier.videoTitle}</h3>
            <Link id="report-add-video" href={`${page}/video`} className={`${btnGold} ${big}`}>
              🎥 {t.chantier.addReportVideo}
            </Link>
          </div>

          <form action={addSiteVideoAction} className="mt-4 grid gap-3">
            {hidden}
            <div>
              <h3 className="text-sm font-semibold text-ink-soft">{t.chantier.videoLinkTitle}</h3>
              <p className="mt-0.5 text-xs leading-5 text-muted">{t.chantier.videoHint}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <Field label={t.chantier.videoUrl}>
                <input id="video-url" name="video_url" type="url" required dir="ltr" maxLength={300} placeholder="https://" className={`${inputCls} min-h-11`} />
              </Field>
              <button type="submit" className={`${btnGhost} min-h-11`}>
                {t.chantier.addVideo}
              </button>
            </div>
          </form>

          <div className="mt-5">
            <Link href={stepHref('envoi')} className={`${btnPrimary} ${big}`}>
              {t.chantier.next}
            </Link>
          </div>
        </Card>
      )}

      {/* ── 5. الإرسال ── */}
      {step === 'envoi' && (
        <Card title={t.chantier.recapTitle}>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-muted">{t.chantier.phase}</dt>
              <dd className="font-semibold">{nameOf(locale, phases.find((p) => p.code === phaseCode))}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-muted">{t.chantier.weather}</dt>
              <dd className="font-semibold">{report?.weather ? (t.chantier.weathers as Record<string, string>)[report.weather] : '—'}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-muted">{t.chantier.photosTitle}</dt>
              <dd className="num font-semibold">{formatQuantity(photos.length)}</dd>
            </div>
            {access.costs && (
              <div className="flex flex-wrap justify-between gap-3 border-b border-line py-1.5">
                <dt className="text-muted">{t.chantier.totalDay}</dt>
                <dd className="num font-bold text-brand">{formatMoney(totals.total, locale)}</dd>
                <dd className="basis-full text-end">
                  <AmountWords amount={totals.total} locale={locale} />
                </dd>
              </div>
            )}
          </dl>

          {entries.length > 0 && (
            <ul className="mt-4 grid gap-2">
              {entries.map((e) => (
                <EntryItem key={e.id} author={e.author} role={(t.chantier.siteRoles as Record<string, string>)[e.site_role ?? ''] ?? ''} body={e.body} issues={e.issues} issuesLabel={t.chantier.issues} />
              ))}
            </ul>
          )}

          {(access.costs || access.validator) && costs.length > 0 && !(status === 'submitted' && access.validator) && (
            <div className="mt-4">
              <CostTable lines={costs} t={t} locale={locale} taxed={status === 'validated'} />
            </div>
          )}

          {photos.length > 0 && (
            <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {photos.map((m) => (
                <li key={m.id}>
                  <a {...photoLink(m.id, { caption: m.caption, meta: photoMeta(m.uploader, dayLabel(date, locale), report && ltr(report.ref)) })} target="_blank" rel="noopener" className="block overflow-hidden rounded-lg border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img {...fileImage(`/api/files/site/${m.id}`, 'small')} alt={m.caption ?? ''} loading="lazy" decoding="async" className="aspect-square w-full bg-surface-2 object-cover" />
                  </a>
                </li>
              ))}
            </ul>
          )}
          <PhotoViewer />

          <div className="mt-5 border-t border-line pt-4">
            {status === 'validated' && <Banner tone="ok">{t.chantier.validatedNote}</Banner>}

            {status === 'submitted' && !access.validator && <Banner tone="info">{t.chantier.waiting}</Banner>}

            {draft && access.costs && (
              <form action={submitSiteReportAction} className="grid gap-2">
                {hidden}
                <p className="text-xs leading-5 text-muted">{t.chantier.submitHint}</p>
                <div>
                  <button type="submit" disabled={entries.length === 0} className={`${btnGold} ${big}`}>
                    {t.chantier.submit}
                  </button>
                </div>
              </form>
            )}

            {draft && !access.costs && (
              <div className="grid gap-3">
                <Banner tone="info">{t.chantier.doneMember}</Banner>
                <div>
                  <Link href={site} className={`${btnPrimary} ${big}`}>
                    {t.chantier.backToSite}
                  </Link>
                </div>
              </div>
            )}

            {status === 'submitted' && access.validator && (
              <div className="grid gap-5">
                <form action={validateSiteReportAction} className="grid gap-3">
                  {hidden}
                  <div>
                    <h3 className="display text-base font-bold text-brand">{t.chantier.validateTitle}</h3>
                    <p className="mt-0.5 text-xs leading-6 text-muted">{t.chantier.validateHint}</p>
                  </div>
                  {costs.length > 0 && (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th className="ui-th">{t.chantier.line}</th>
                            <th className="ui-th">{t.chantier.quantity}</th>
                            <th className="ui-th">{t.chantier.unitAmount}</th>
                            <th className="ui-th">{t.chantier.amount}</th>
                            <th className="ui-th">{t.chantier.vat}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {costs.map((c) => (
                            <tr key={c.id}>
                              <td className="ui-td">
                                <span className="block font-semibold">{costLabel(c, locale)}</span>
                                <span className="text-xs text-muted">{(t.chantier.costKinds as Record<string, string>)[c.kind] ?? c.kind}</span>
                              </td>
                              <td className={`${tdCls} num`}>
                                {formatQuantity(c.quantity)} {(t.chantier.units as Record<string, string>)[c.unit] ?? ''}
                              </td>
                              <td className={`${tdCls} num`}>{formatMoney(c.unit_amount, locale)}
                              <AmountWords amount={c.unit_amount} locale={locale} /></td>
                              <td className={`${tdCls} num font-bold`}>{formatMoney(c.amount, locale)}
                              <AmountWords amount={c.amount} locale={locale} /></td>
                              <td className="ui-td">
                                <select id={`vat-${c.id}`} name={`vat_${c.id}`} defaultValue={String(c.vat_rate)} dir="ltr" aria-label={`${t.chantier.vat} — ${costLabel(c, locale)}`} className={`${inputCls} num w-24`}>
                                  {VAT_CHOICES.map((v) => (
                                    <option key={v} value={v}>
                                      {`${v} %`}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,22rem)_auto] sm:items-end">
                    <Field label={t.chantier.lot}>
                      <select id="rep-lot" name="work_category_id" defaultValue={report?.work_category_id ?? ''} className="ui-input">
                        <option value="">{t.chantier.lotNone}</option>
                        {lots
                          .filter((l) => l.is_active)
                          .map((l) => (
                            <option key={l.id} value={l.id}>
                              {nameOf(locale, l)}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <button type="submit" className={`${btnGold} min-h-12 px-6 text-base sm:mb-0`}>
                      {t.chantier.validate}
                    </button>
                  </div>
                </form>

                <form action={returnSiteReportAction} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  {hidden}
                  <Field label={t.chantier.returnNote}>
                    <input id="return-note" name="note" required minLength={3} maxLength={400} className="ui-input" />
                  </Field>
                  <button type="submit" className={btnDanger}>
                    {t.chantier.returnBtn}
                  </button>
                </form>
              </div>
            )}
          </div>
        </Card>
      )}
    </>
  )
}

function EntryItem({ author, role, body, issues, issuesLabel }: { author: string; role: string; body: string; issues: string | null; issuesLabel: string }) {
  return (
    <li className="rounded-lg border border-line bg-canvas p-3">
      <p className="text-xs font-semibold text-brand">
        {author}
        {role && <span className="ms-2 font-normal text-muted">{role}</span>}
      </p>
      <p className="mt-1 text-sm leading-7 whitespace-pre-line text-ink">{body}</p>
      {issues && (
        <p className="mt-2 rounded-md border border-warn/25 bg-warn-soft px-3 py-2 text-sm leading-6 text-warn">
          <strong className="me-1">{issuesLabel}</strong>
          <span className="whitespace-pre-line">{issues}</span>
        </p>
      )}
    </li>
  )
}

type Line = { id: string; kind: string; label: string; payee?: string | null; unit: string; quantity: number; unit_amount: number; vat_rate: number; amount: number; trade: { name_ar: string; name_fr: string } | null }

/** سطور المصاريف للقراءة. بعد المصادقة: دون أداء · الأداء · بالأداء، كما في دفتر المصاريف. */
function CostTable({ lines, t, locale, taxed = false }: { lines: Line[]; t: ReturnType<typeof getDict>; locale: ReturnType<typeof toLocale>; taxed?: boolean }) {
  if (lines.length === 0) return <Empty>{t.chantier.noCosts}</Empty>
  const totals = costTotals(lines)
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="ui-th">{t.chantier.line}</th>
            <th className="ui-th">{t.chantier.quantity}</th>
            <th className="ui-th">{t.chantier.unitAmount}</th>
            {taxed && <th className="ui-th">{t.chantier.ht}</th>}
            {taxed && <th className="ui-th">{t.chantier.vatAmount}</th>}
            <th className="ui-th">{taxed ? t.chantier.ttc : t.chantier.amount}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((c) => {
            const ht = convertTax(c.amount, 'TTC', 'HT', c.vat_rate)
            return (
              <tr key={c.id}>
                <td className="ui-td">
                  <span className="block font-semibold">{costLabel(c, locale)}</span>
                  <span className="text-xs text-muted">{(t.chantier.costKinds as Record<string, string>)[c.kind] ?? c.kind}</span>
                </td>
                <td className={`${tdCls} num`}>
                  {formatQuantity(c.quantity)} {(t.chantier.units as Record<string, string>)[c.unit] ?? ''}
                </td>
                <td className={`${tdCls} num`}>{formatMoney(c.unit_amount, locale)}
                <AmountWords amount={c.unit_amount} locale={locale} /></td>
                {taxed && <td className={`${tdCls} num`}>{formatMoney(ht, locale)}
                <AmountWords amount={ht} locale={locale} /></td>}
                {taxed && <td className={`${tdCls} num`}>{formatMoney(Math.round((c.amount - ht) * 1000) / 1000, locale)}
                <AmountWords amount={Math.round((c.amount - ht) * 1000) / 1000} locale={locale} /></td>}
                <td className={`${tdCls} num font-bold`}>{formatMoney(c.amount, locale)}
                <AmountWords amount={c.amount} locale={locale} /></td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td className={`${tdCls} font-bold`} colSpan={3}>
              {t.chantier.totalDay}
            </td>
            {taxed && <td className={`${tdCls} num font-bold`}>{formatMoney(totals.ht, locale)}
            <AmountWords amount={totals.ht} locale={locale} /></td>}
            {taxed && <td className={`${tdCls} num font-bold`}>{formatMoney(totals.vat, locale)}
            <AmountWords amount={totals.vat} locale={locale} /></td>}
            <td className={`${tdCls} num font-extrabold text-brand`}>{formatMoney(totals.total, locale)}
            <AmountWords amount={totals.total} locale={locale} /></td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
