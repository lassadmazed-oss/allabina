import Link from 'next/link'
import BoardView from '@/components/BoardView'
import AccountCard from '@/components/client/AccountCard'
import JourneySteps from '@/components/JourneySteps'
import SubmitOnce from '@/components/SubmitOnce'
import { Banner, Card, Field, Flash, PageHeader, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { chooseArchitectAction, saveBoardAction, sendBoardAction } from '@/lib/actions/board'
import { requireCitizen } from '@/lib/auth'
import { getMyBoard } from '@/lib/board-queries'
import { HOUSING_TYPES } from '@/lib/citizens'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { formatPercentDrop, formatQuantity } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { journeySteps, simulatorQuery } from '@/lib/journey'
import { readCarried } from '@/lib/journey-carry'
import { getDirectory } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { AREA_MAX, AREA_MIN, FLOORS_MAX } from '@/lib/simulator'
import { sb } from '@/lib/supabase'
import { SPACE_KINDS, isSpaceKind, workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.boardTitle }
}

/**
 * «مشروعي» — لوحة الحريف (المرحلة 3 من وجهة صاحب المشروع، 18/11/2026).
 *
 * «كلّ كليون عندو انترفاس ينجّم يقعد هو ومرتو يديفلوبي ويختار»: معطيات الدار، اختياراته
 * من الكاتالوج، معماريه، والتقدير الذي يتبع — ثمّ «ابعث مشروعي للَّبنة».
 * اللوحة تُقرأ من الجلسة: لا معرّف مشروع في العنوان.
 */
export default async function MyProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; modele?: string; nature?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const session = await requireCitizen(locale)

  // السرعة (25/11/2026): اللوحة والنموذج والمعماريين والطرق مع بعضهم، موش وحدة ورا وحدة
  const [board, { data: modelRow }, everyArchitect, methods, carriedCookie, hasBanks] = await Promise.all([
    getMyBoard(session.citizenId),
    // انطلاقٌ من نموذج: معطياته تُقترح في النموذج (والحريف يؤكّدها)
    sp.modele && isUuid(sp.modele)
      ? sb().from('house_models').select('id, title_ar, title_fr, housing_type, area_m2, floors').eq('id', sp.modele).eq('status', 'published').maybeSingle()
      : Promise.resolve({ data: null }),
    getDirectory({ trade: 'architecte' }),
    getConstructionMethods(),
    readCarried(),
    // فضاء الحريف يقرا من القاعدة مباشرة، موش من حافظة الواجهة (tests/vitesse.test.ts)
    getDirectory({ trade: 'banque' }).then((banks) => banks.length > 0),
  ])
  const draft = board?.project.status === 'draft'
  const sent = board?.project.status === 'sent'
  const model = sent ? null : modelRow
  const architects = draft ? everyArchitect : []
  // مسار واحد (21/11/2026): من حسب داره زائراً ثمّ عمل حسابه ولا لوحة له بعد، نموذجه يُقترح بما حمله من التقدير
  const carried = !board && !model ? carriedCookie : null
  const methodCode = board?.method?.code ?? pickMethod(methods, carried?.construction_method ?? '')?.code ?? ''

  const house = model
    ? { type: model.housing_type as string, area: Number(model.area_m2), floors: Number(model.floors) }
    : board
      ? { type: board.project.housing_type as string, area: board.project.area_m2, floors: board.project.floors }
      : carried
        ? { type: carried.housing_type, area: carried.area_m2, floors: carried.floors }
        : { type: 'maison', area: 120, floors: 1 }
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  // دار أو تهيئة محلّ: زرّ يبدّل النموذج (شاشة أخرى، لا خانات تختفي بشفرة في المتصفّح)
  const nature: 'construction' | 'amenagement' = sp.nature === 'amenagement' || sp.nature === 'construction' ? sp.nature : model ? 'construction' : (board?.project.work_kind ?? carried?.work_kind ?? 'construction')
  const shop = nature === 'amenagement'
  const spaceFrom = board?.project.space_kind ?? carried?.space_kind ?? ''
  const space = isSpaceKind(spaceFrom) ? spaceFrom : SPACE_KINDS[0]
  // آخر خطوة في «ابدأ مشروعك»: الشريط نفسه، وما سبق يُرجع إليه بضغطة
  const simulator = board && draft && board.project.details_confirmed ? `/${locale}/simulateur?${simulatorQuery(board.project)}` : null

  const settingsForm = (submit: string) => (
    <form action={saveBoardAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="locale" value={locale} />
      {model && <input type="hidden" name="model_id" value={model.id} />}
      <div id="b-nature" className="flex flex-wrap gap-2 sm:col-span-3">
        {(['construction', 'amenagement'] as const).map((k) => (
          <Link
            key={k}
            href={`/${locale}/citoyen/projet?nature=${k}${model ? `&modele=${model.id}` : ''}#b-nature`}
            aria-current={k === nature ? 'true' : undefined}
            className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${k === nature ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}
          >
            {t.works.kinds[k]}
          </Link>
        ))}
      </div>
      {shop ? (
        <>
          <input type="hidden" name="work_kind" value="amenagement" />
          <input type="hidden" name="housing_type" value="autre" />
          <input type="hidden" name="floors" value="1" />
          <Field label={t.works.space}>
            <select id="b-space" name="space_kind" defaultValue={space} className="ui-input">
              {SPACE_KINDS.map((x) => (
                <option key={x} value={x}>
                  {t.works.spaces[x]}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label={t.works.surface}>
              <input id="b-area" name="area_m2" type="number" dir="ltr" required min={AREA_MIN} max={AREA_MAX} step="any" defaultValue={house.area} className="ui-input" />
            </Field>
          </div>
        </>
      ) : (
        <>
      <Field label={t.sim.step1}>
        <select id="b-type" name="housing_type" defaultValue={house.type} className="ui-input">
          {HOUSING_TYPES.map((x) => (
            <option key={x} value={x}>
              {t.requests.types[x]}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.sim.area}>
        <input id="b-area" name="area_m2" type="number" dir="ltr" required min={AREA_MIN} max={AREA_MAX} step="any" defaultValue={house.area} className="ui-input" />
      </Field>
      <Field label={t.sim.floors}>
        <select id="b-floors" name="floors" defaultValue={house.floors} className="ui-input">
          {Array.from({ length: FLOORS_MAX }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {floorLabel(n)}
            </option>
          ))}
        </select>
      </Field>
      {!shop && methods.length > 1 && (
        <fieldset id="b-methods" className="sm:col-span-3">
          <legend className="mb-1 block text-xs font-semibold text-ink-soft">{t.build.label}</legend>
          <div className="flex flex-wrap gap-2">
            {methods.map((x) => (
              <label key={x.code} className="cursor-pointer">
                <input type="radio" name="construction_method" value={x.code} defaultChecked={x.code === methodCode} className="peer sr-only" />
                <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                  {nameOf(locale, x)}
                  {x.discount_rate > 0 && <span className="num text-xs font-bold">{formatPercentDrop(x.discount_rate)}</span>}
                </span>
              </label>
            ))}
          </div>
          {/* «النسبة على الأشغال الكبرى وحدها»: كان فمّا نسبة برك (البلوك نفس الكلفة من 05/12/2026) */}
          {methods.some((m) => m.discount_rate > 0) && <span className="mt-1 block text-xs leading-5 text-faint">{t.build.applies}</span>}
        </fieldset>
      )}
        </>
      )}
      <div className="sm:col-span-3">
        <button type="submit" className={btnPrimary}>
          {submit}
        </button>
      </div>
    </form>
  )

  return (
    <>
      <PageHeader
        title={c.boardTitle}
        lede={c.boardLede}
        action={
          <Link href={`/${locale}/choix`} className={btnGold}>
            {c.title}
          </Link>
        }
      />
      {draft && board && (
        <JourneySteps
          t={t}
          className="mb-4"
          steps={journeySteps(board.project.work_kind)}
          current="send"
          hrefs={{ project: `/${locale}/commencer`, data: simulator && `${simulator}&edit=1#sim-steps`, estimate: simulator && `${simulator}#sim-steps`, choices: `/${locale}/choix` }}
        />
      )}
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {board && draft && !board.project.details_confirmed && (
        <div id="area-suggested" className="mb-4">
          <Banner tone="warn">{t.choices.areaSuggested}</Banner>
        </div>
      )}

      {!board || (sent && model) ? (
        <Card title={c.start}>
          <p className="mb-4 text-sm text-muted">{model ? `${c.fromModel}: ${locale === 'ar' ? model.title_ar : model.title_fr}` : c.boardEmpty}</p>
          {settingsForm(c.start)}
        </Card>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
          <div className="min-w-0">
            {sent && (
              <div className="mb-4">
                <Banner tone="ok">
                  {c.sentNote}{' '}
                  {board.project.request_id && (
                    <Link href={`/${locale}/citoyen/demandes/${board.project.request_id}`} className="font-bold underline underline-offset-4">
                      {c.seeRequest}
                    </Link>
                  )}
                </Banner>
              </div>
            )}
            <BoardView lines={board.lines} totals={board.totals} categories={board.categories} taxMode={board.tax_mode} locale={locale} t={t} editable={draft} amenagement={board.project.work_kind === 'amenagement'} />
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
            <Card title={c.settings}>
              {board.model && (
                <p className="mb-3 text-sm text-ink-soft">
                  {c.fromModel}:{' '}
                  <Link href={`/${locale}/modeles/${board.model.slug}`} className="font-semibold text-brand underline underline-offset-4">
                    {locale === 'ar' ? board.model.title_ar : board.model.title_fr}
                  </Link>
                </p>
              )}
              {draft ? (
                settingsForm(c.update)
              ) : (
                <p className="text-sm text-ink-soft">
                  {board.project.work_kind === 'amenagement' ? (
                    <>
                      {workLabel(board.project, t)} · <span className="num">{formatQuantity(board.project.area_m2)}</span> {t.projects.squareMeters}
                    </>
                  ) : (
                    <>
                      {t.requests.types[board.project.housing_type]} · <span className="num">{formatQuantity(board.project.area_m2)}</span> {t.projects.squareMeters} · <span className="num">{floorLabel(board.project.floors)}</span>
                      {board.method && ` · ${nameOf(locale, board.method)}`}
                    </>
                  )}
                </p>
              )}
            </Card>

            <div id="architecte" className="scroll-mt-4">
              <Card title={c.architect} hint={c.architectHint}>
                {board.architect ? (
                  <p className="text-sm">
                    <Link href={`/${locale}/partenaires/${partnerSlug(board.architect.ref)}`} className="font-bold text-brand underline underline-offset-4">
                      {board.architect.company_name}
                    </Link>
                  </p>
                ) : (
                  <p className="text-sm text-muted">{c.noArchitect}</p>
                )}
                {draft && board.architect && (
                  <form action={chooseArchitectAction} className="mt-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="architect_id" value="" />
                    <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                      {c.remove}
                    </button>
                  </form>
                )}
                {draft && architects.length > 0 && (
                  <ul id="architects" className="mt-3 grid gap-2 border-t border-line pt-3">
                    {architects
                      .filter((a) => a.supplier_id !== board.project.architect_id)
                      .map((a) => (
                        <li key={a.supplier_id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <Link href={`/${locale}/partenaires/${partnerSlug(a.ref)}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                            {a.company_name}
                          </Link>
                          <form action={chooseArchitectAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="architect_id" value={a.supplier_id} />
                            <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                              {c.chooseArchitect}
                            </button>
                          </form>
                        </li>
                      ))}
                  </ul>
                )}
                {draft && architects.length === 0 && !board.architect && (
                  <p className="mt-2">
                    <Link href={`/${locale}/partenaires?metier=architecte`} className="text-sm font-semibold text-brand underline underline-offset-4">
                      {c.architects}
                    </Link>
                  </p>
                )}
              </Card>
            </div>

            <Card title={c.share} hint={c.shareHint}>
              {/* بلا صنف «num»: هو يمنع انكسار السطر، والرمز أطول من شاشة الهاتف */}
              <p id="share-link" className="rounded-lg bg-canvas px-3 py-2 font-mono text-xs break-all text-ink-soft" dir="ltr">
                {`/${locale}/projet/${board.project.share_token}`}
              </p>
              <p className="mt-2">
                <Link href={`/${locale}/projet/${board.project.share_token}`} className={`${btnGhost} ${btnSmall}`}>
                  {c.share}
                </Link>
              </p>
            </Card>

            {/* «شوف البنوك الشريكة» كي يكون فمّا بنك شريك برك (أوديت 06/12/2026) */}
            {hasBanks && (
              <p>
                <Link href={`/${locale}/financement`} className="text-sm font-semibold text-brand underline underline-offset-4">
                  {t.bank.boardCta}
                </Link>
              </p>
            )}

            {/*
              الدار (23/11/2026): «ابعث» يفتح شاشة «ابعثلنا» (وين الأرض، عندك بلان؟ عندك معماري؟) — وتُبعث ولو
              بلا تشطيبات: «ما نحبّش نختار تشطيبات، هي أوبسيون … ما تخلّينيش ندور في سيركل فيسيو».
              المحلّ كلفته اختياراته: يُبعث من هنا، وبقطعة واحدة على الأقلّ.
            */}
            {draft && board.project.work_kind !== 'amenagement' && (
              <Card title={c.send} hint={c.sendHint}>
                {board.project.details_confirmed ? (
                  <Link id="board-send" href={`/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`} className={btnGold}>
                    {c.send}
                  </Link>
                ) : (
                  <p className="text-xs text-muted">{t.err.details_required}</p>
                )}
                {board.project.details_confirmed && !board.lines.some((l) => l.available) && (
                  <p id="board-send-empty" className="mt-2 text-xs leading-6 text-muted">
                    {t.journey.emptyBasketOk}
                  </p>
                )}
              </Card>
            )}
            {draft && board.project.work_kind === 'amenagement' && (
              <Card title={c.send} hint={c.sendHint}>
                <form action={sendBoardAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <SubmitOnce disabled={!board.lines.some((l) => l.available)} className={btnGold} pendingLabel={t.common.sending}>
                    {c.send}
                  </SubmitOnce>
                </form>
                {!board.lines.some((l) => l.available) && <p className="mt-2 text-xs text-muted">{t.err.project_empty}</p>}
              </Card>
            )}
          </div>
        </div>
      )}
      {/* C4 «اختياراتي وحسابي» (07/12/2026، «استوديو التصميم»): معطياتي تحت السلّة */}
      <AccountCard citizenId={session.citizenId} supplierId={session.supplierId ?? null} locale={locale} t={t} />
    </>
  )
}
