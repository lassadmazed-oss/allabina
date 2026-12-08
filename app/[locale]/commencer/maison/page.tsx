import Link from 'next/link'
import { redirect } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import EstimateSendSheet from '@/components/ds/calc/EstimateSendSheet'
import HouseCalc, { type CalcWords } from '@/components/ds/calc/HouseCalc'
import { Ico } from '@/components/ds/parts'
import { Words, group } from '@/components/ds/wizard/money'
import { getSession } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { pickMethod } from '@/lib/construction'
import { CALC_AREA, CALC_STARTS, CALC_TYPES, levelQuery, type CalcState } from '@/lib/ds/house-calc'
import { resumeFor } from '@/lib/ds/resume-state'
import { planWantedStart } from '@/lib/ds/plan-start'
import { estimateInputs, runEstimate } from '@/lib/estimate-send'
import { STANDINGS, choicesFromRecord, governorateOfWilaya, wilayaChoices } from '@/lib/hasiba'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getSmsSettings } from '@/lib/phone-codes'
import { publicGovernorates, publicHasiba, publicMethods, publicSimulatorConfig } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import { HOUSING_TYPES, isStage } from '@/lib/simulator'
import { readyStages, runQuery } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import '@/styles/ds/start.css'
import '@/styles/ds/wizard.css'
import '@/styles/ds-v4.css'

type Query = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '')

/** أخطاء الورقة (lib/actions/send-estimate.ts → SendEstimateError): كلّها في t.err باللغتين */
const SEND_ERRORS = [
  'citizen_name',
  'phone_invalid',
  'zone_required',
  'phone_known',
  'human_check',
  'form_busy',
  'form_too_many',
  'simulator_closed',
  'simulator_invalid',
  'sms_code_invalid',
  'account_suspended',
  'code_wait',
  'code_too_many',
  'code_cap',
  'code_unavailable',
  'code_send_failed',
  'generic',
] as const

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/commencer/maison', t), title: t.v4public.calc.metaTitle }
}

/**
 * «احسب داري» (أمر F، 07/12/2026): الحاسبة في شاشة وحدة ← التقدير (المجموع بالأرقام والحروف، والتشطيب) ← ورقة «ابعثلنا».
 * الرابط هو الأجوبة (type، area، floors، h_…): التقدير يتحسب هنا بنفس estimateInputs + runEstimate اللي يعاود يحسبها الفعل،
 * باش الرقم اللي يشوفو = الرقم اللي يتبعث. بلا أجوبة (ولّا edit=1): الحاسبة. الحاسبة الذكية مسكّرة: نفس الشيء بلا «المزيد» الذكي.
 * الإدارة حلّت «الحساب قبل التقدير» (gate_estimate) والحاسبة الذكية مسكّرة: الورقة في بلاصة المبلغ، كيما المحاكي.
 *
 * «ابدأ مشروعك» (الرأس) يجي لهنا بلا أجوبة: اللي عندو مشروع بداه يكمّل من وين وقف (lib/ds/resume-state.ts، «المسار
 * المسكّر» 07/12)، كيما /commencer قبل. «احسب داري» في الواجهة = ?nouveau=1: الحاسبة ديما.
 */
export default async function HouseCalcPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Query> }) {
  const [{ locale: raw }, sp, session] = await Promise.all([params, searchParams, getSession()])
  const locale = toLocale(raw)
  const t = getDict(locale)
  const c = t.v4public.calc
  const h = t.hasiba
  const [config, methods, hasiba, governorates, sms] = await Promise.all([publicSimulatorConfig(), publicMethods(), publicHasiba(), publicGovernorates(), getSmsSettings()])

  const path = `/${locale}/commencer/maison`
  const smart = hasiba.enabled
  const stages = readyStages(config, config.settings.published, hasiba)
  const asked = ['type', 'area', 'floors'].every((k) => one(sp[k]) !== '')
  const editing = one(sp.edit) === '1'
  if (!asked && !editing) {
    // اللي عندو مشروع بداه يكمّل من وين وقف (كيما قبل)؛ ?nouveau=1 = بداية جديدة ديما
    const target = one(sp.nouveau) !== '1' ? await resumeFor(locale, session) : null
    if (target) redirect(target)
    // صاحب المشروع 08/12/2026 («Yes, same simulator»): البداية = المحاكي الكامل (كلّ الأسئلة والتقدير على الجنب)،
    // موش فورمولار الثلاثة أسئلة. «ابدأ مشروعك» في الرأس، كرت «بناء دار» و/projets يوصلو الكلّ لهنا.
    // روابط التقدير القديمة (type/area/floors) و«بدّل» (edit=1) يقعدو يخدمو.
    redirect(`/${locale}/simulateur?kind=construction`)
  }

  // نفس المدخلات اللي تتبعث (estimateInputs): الرقم هنا = الرقم في المطلب
  const flat = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) if (typeof v === 'string') flat.append(k, v)
  const run = asked && stages.length > 0 ? await runEstimate(estimateInputs(flat)) : null
  const done = !!run?.ok && !editing

  // ── الحاسبة: من الرابط، ولّا من المتصفّح (fresh)
  const askedType = one(sp.type)
  const type = (HOUSING_TYPES as readonly string[]).includes(askedType) ? askedType : 'maison'
  const area = Number(one(sp.area)) || CALC_AREA.start
  const floors = Number(one(sp.floors)) || 1
  const stageAsk = one(sp.stage)
  const stage = isStage(stageAsk) && stages.includes(stageAsk) ? stageAsk : (stages[stages.length - 1] ?? '')
  const method = pickMethod(methods, one(sp.method))?.code ?? ''
  const debut = (CALC_STARTS as readonly string[]).includes(one(sp.debut)) ? one(sp.debut) : ''
  const initial: CalcState = {
    type,
    area,
    floors,
    h: smart ? choicesFromRecord(sp as Record<string, unknown>, hasiba.params) : null,
    method,
    stage,
    start: debut,
  }

  // ── التقدير
  const pairs: [string, string][] = run?.ok
    ? [
        ['type', run.type],
        ['area', String(run.input.area)],
        ['floors', String(run.input.floors)],
        ['stage', run.stage],
        ...(run.method ? ([['method', run.method.code]] as [string, string][]) : []),
        ...runQuery(run),
      ]
    : []
  const current = [...pairs, ...(debut ? ([['debut', debut]] as [string, string][]) : [])]
  const qs = (list: [string, string][]) => new URLSearchParams(list).toString()
  const back = `${path}?${qs(current)}`
  const editHref = `${path}?${qs([...current, ['edit', '1']])}`
  const simHref = `/${locale}/simulateur?kind=construction&${qs(pairs)}#resultat`
  const level = run?.ok ? run.result.hasiba?.choices.standing : undefined
  const total = run?.ok ? Math.round(run.result.total) : 0
  const floorText = (n: number) => (n <= 1 ? c.ground : `${c.ground} + ${n - 1}`)
  const tax = config.settings.tax_mode === 'ttc' ? c.ttc : c.ht

  // ── الورقة
  const citizen = session?.citizenId
    ? (await sb().from('citizens').select('full_name, phone, governorate_code').eq('id', session.citizenId).maybeSingle()).data
    : null
  const known = session
    ? {
        name: String(citizen?.full_name ?? session.fullName ?? ''),
        phone: citizen?.phone ? displayPhone(String(citizen.phone)) : '',
        governorate: String(citizen?.governorate_code ?? ''),
      }
    : null
  // الحاسبة الذكية: الحساب ما يتسكّرش قبل المبلغ (كيما المحاكي، simulateur-view)
  const gated = done && sms.gate_estimate && !session && !smart
  const errText = t.err as Record<string, string>
  const sheet = run?.ok && (
    <EstimateSendSheet
      locale={locale}
      hidden={pairs}
      wantedStart={planWantedStart(debut) ?? ''}
      governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
      initialGov={initial.h?.wilaya ? governorateOfWilaya(initial.h.wilaya) : ''}
      known={known}
      inline={gated}
      loginHref={`/${locale}/connexion?next=${encodeURIComponent(back)}`}
      profileHref={`/${locale}/citoyen/profil`}
      words={{ ...c.sheet, open: c.send }}
      errors={Object.fromEntries(SEND_ERRORS.map((k) => [k, errText[k] ?? errText.generic]))}
    />
  )

  const words: CalcWords = {
    typeQ: c.typeQ,
    area: c.area,
    floors: c.floors,
    ground: c.ground,
    sqm: t.projects.squareMeters,
    areaExact: h.areaExact,
    more: c.more,
    moreTitle: c.moreTitle,
    moreHint: c.moreHint,
    start: c.start,
    starts: c.starts,
    fullSim: c.fullSim,
    calc: c.calc,
    types: { ...t.requests.types, ...c.types },
    wilaya: h.wilaya,
    wilayaPick: h.wilayaPick,
    walls: h.walls,
    wallsOpts: Object.fromEntries(Object.entries(h.wallsOpts).map(([k, x]) => [k, x.name])),
    foundation: h.foundation,
    foundationOpts: Object.fromEntries(Object.entries(h.foundationOpts).map(([k, x]) => [k, x.name])),
    sanitary: h.sanitary,
    sanitaryOpts: Object.fromEntries(Object.entries(h.sanitaryOpts).map(([k, x]) => [k, x.name])),
    toggles: { bpe: h.toggles.bpe.name, etanch: h.toggles.etanch.name, somfy: h.toggles.somfy.name, clim: h.toggles.clim.name, solar: h.toggles.solar.name },
    extras: locale === 'fr' ? 'Options' : 'إضافات',
    standing: h.standing,
    standingOpts: Object.fromEntries(Object.entries(h.standingOpts).map(([k, x]) => [k, x.name])),
    flooring: h.flooring,
    flooringOpts: h.flooringOpts,
    alu: h.alu,
    aluOpts: h.aluOpts,
    door: h.door,
    doorOpts: h.doorOpts,
    method: t.build.label,
    scope: h.scope,
    options: locale === 'fr' ? 'Options' : 'اختيارات',
  }

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/commencer/maison" />
      <div className="ds ds-c-start ds-c-wizard ds-c-calc">
        <main id="main" className="hc-page">
          <div className="container hc-wrap">
            {stages.length === 0 ? (
              <section className="hc-card hc-closed" role="status">
                <p>{c.closed}</p>
                <div className="hc-acts">
                  <Link className="hc-quiet" href={`/${locale}/commencer`}>
                    {c.other}
                  </Link>
                  <Link className="hc-go" href={session?.citizenId ? `/${locale}/citoyen/demandes/nouvelle?travaux=construction` : `/${locale}/citoyen/entrer?next=${encodeURIComponent(`/${locale}/citoyen/demandes/nouvelle?travaux=construction`)}`}>
                    <span>{c.send}</span>
                    <span className="hc-go-ic" aria-hidden="true">
                      <Ico id="arrow" className="i" />
                    </span>
                  </Link>
                </div>
              </section>
            ) : done && run?.ok ? (
              <>
                <section className="hc-card hc-est" id="resultat" aria-labelledby="hc-sum">
                  <p className="hc-sum" id="hc-sum">
                    {run.type === 'maison' ? c.your : (c.types[run.type] ?? t.requests.types[run.type])} · <bdi>{run.input.area}</bdi> {t.projects.squareMeters} · {floorText(run.input.floors)}
                  </p>
                  {!gated && (
                    <>
                      {/* المبلغ الكبير بالدينار (بلا ملّيمات): تقدير، موش فاتورة — والحروف نفس الرقم */}
                      <p className="hc-total">
                        <span className="ds-dt">
                          <bdi dir="ltr">{group(total)}</bdi> {locale === 'fr' ? 'DT' : 'د.ت'}
                        </span>
                      </p>
                      <p className="hc-words">
                        <Words v={total} locale={locale} /> <span className="hc-tax">· {tax}</span>
                      </p>
                    </>
                  )}
                  {level && (
                    <div className="hc-fin">
                      <p className="hc-fin-t">{c.finish}</p>
                      <div className="pills" role="list">
                        {STANDINGS.map((x) => (
                          <Link key={x} role="listitem" className="pill" href={`${path}?${qs(levelQuery(current, x))}`} aria-current={x === level ? 'true' : undefined} replace scroll={false}>
                            <span>{c.levels[x]}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {!gated && (
                    <div className="hc-acts">
                      <Link className="hc-quiet" href={editHref}>
                        {c.change}
                      </Link>
                      {sheet}
                    </div>
                  )}
                  {gated && (
                    <p className="hc-note">
                      {c.gate}{' '}
                      <Link href={editHref}>{c.change}</Link>
                    </p>
                  )}
                  {!gated && (
                    <p className="hc-note">
                      {c.note} <Link href={simHref}>{c.fullSim}</Link>
                    </p>
                  )}
                </section>
                {gated && sheet}
              </>
            ) : (
              <>
                {run && !run.ok && (
                  <p className="hc-err hc-err--page" role="alert">
                    {run.reason === 'unpublished' ? c.closed : c.invalid}
                  </p>
                )}
                <HouseCalc
                  path={path}
                  simPath={`/${locale}/simulateur?kind=construction`}
                  initial={initial}
                  fresh={!asked}
                  types={[...CALC_TYPES]}
                  words={words}
                  wilayas={wilayaChoices(governorates).map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
                  methods={methods.length > 1 ? methods.map((m) => ({ code: m.code, name: nameOf(locale, m) })) : []}
                  stages={stages.map((x) => ({ code: x, name: t.sim.stages[x].name }))}
                />
                <p className="hc-other">
                  <Link href={`/${locale}/commencer`}>{c.other}</Link>
                  <span>{c.otherHint}</span>
                </p>
              </>
            )}
          </div>
        </main>
      </div>
    </>
  )
}
