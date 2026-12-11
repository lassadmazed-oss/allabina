import Link from 'next/link'
import { Amount, Fold, Steps, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Card, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { tachePackOfferAction, tacheProspectCreateAction, tacheVisitResultAction } from '@/lib/actions/taches'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { whatsappNumber } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { SITE_URL } from '@/lib/seo'
import { tunisToday } from '@/lib/sites'
import { VISIT_RESULTS, deckPath, pitchPdfPath } from '@/lib/tache'
import { requireTask } from '@/lib/tache-access'
import { findProspects, packChoices, prospectCard, visitsToday } from '@/lib/tache-queries'
import { hourOf } from '@/lib/prospect-missions'
import { getOpenMissionsFor } from '@/lib/prospect-missions-queries'
import { accountOpened, storyAuthorOf, storyVisible } from '@/lib/prospect-stories'
import { getProspectForStory, getStoryOfProspect } from '@/lib/prospect-stories-queries'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.commercial.label }
}

/**
 * T3 «عرض الشركات» في 4 ضغطات: (1) يختار الشركة ولّا يكتب اسمها ونومروها، (2) يحلّ العرض التفاعلي ملء الشاشة،
 * (3) يختار الباك ويبعث الرابط + الـPDF بالواتساب (wa.me: الرسالة مكتوبة، هو اللي يبعث)، (4) نتيجة الزيارة بضغطة
 * في متابعة الشركاء. بلا قوائم الإدارة.
 */
export default async function TacheCommercialPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; p?: string; pack?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t3
  const { session } = await requireTask(locale, 'commercial')
  const base = `/${locale}/tache/commercial`
  const prospect = sp.p && isUuid(sp.p) ? await prospectCard(sp.p) : null
  const [found, packs, visits, governorates, fromOffice, storyPair] = await Promise.all([
    prospect ? Promise.resolve([]) : findProspects(sp.q ?? '', session.userId),
    packChoices(),
    visitsToday(session.userId),
    prospect ? Promise.resolve([]) : getGovernorates(),
    // كلمة الإدارة على الشركة هذي (مهمّة ما تعملتش، 11/12/2026)
    prospect ? getOpenMissionsFor(session.userId, prospect.id, tunisToday()) : Promise.resolve([]),
    // قصّة النجاح (11/12/2026): كي الشركة حلّت حسابها
    prospect?.supplier_id ? Promise.all([getStoryOfProspect(prospect.id), getProspectForStory(prospect.id)]) : Promise.resolve(null),
  ])
  const plan = prospectionBoardDict(locale).plan
  const storyWords = prospectionBoardDict(locale).story
  // الزرّ للعون اللي عندو الشركة؛ القصّة الموجودة تتحلّ لكلّ من يحقّلو يشوفها
  const [story, storyCompany] = storyPair ?? [null, null]
  const storyFor =
    storyCompany && accountOpened(storyCompany)
      ? story
        ? storyVisible(story, { userId: session.userId, followup: session.permissions.has('suppliers.followup') })
        : storyAuthorOf(storyCompany) === session.userId
      : false

  const architect = prospect?.trade === 'architecte' || prospect?.trade === 'architecteinterieur'
  const audience = architect ? 'architectes' : 'fournisseurs'
  const offer = packs.filter((p) => p.audience === (architect ? 'architect' : 'supplier'))
  const chosen = offer.find((p) => p.code === (sp.pack || prospect?.offered_pack)) ?? null
  const deck = deckPath(audience, locale)
  const pdf = pitchPdfPath(audience, locale)
  const wa = prospect ? whatsappNumber(prospect.phone) : null
  const message = prospect
    ? [
        `${x.msgHello} ${prospect.company_name}${locale === 'fr' ? ',' : '،'}`,
        `${x.msgIntro}:`,
        chosen ? `${x.msgPack}: ${nameOf(locale, chosen)}${chosen.monthly_price && !chosen.price_on_request ? ` — ${formatMoney(chosen.monthly_price, locale)} ${x.perMonth}` : ''}` : null,
        `${x.msgDeck}: ${SITE_URL}${deck}`,
        `${x.msgPdf}: ${SITE_URL}${pdf}`,
        `${x.msgPackLink}: ${SITE_URL}/${locale}/packs`,
        // رابط الدعوة (10/12/2026): يتحضّر كي يختار الباك؛ الشركة تحلّ حسابها منّو والبطاقة تتربط وحدها
        prospect.invite_token && !prospect.supplier_id ? `${x.msgSignup}: ${SITE_URL}/${locale}/fournisseur/inscription?invitation=${prospect.invite_token}` : null,
      ]
        .filter(Boolean)
        .join('\n')
    : ''
  const step = !prospect ? 0 : sp.ok === 'visit_saved' ? 4 : chosen ? 3 : 1
  const interested = visits.filter((v) => ['agreed', 'invited', 'review', 'active'].includes(v.status)).length
  const signed = visits.filter((v) => ['review', 'active'].includes(v.status)).length

  return (
    <>
      <TaskHead code="T3" title={w.tasks.commercial.label} lede={w.tasks.commercial.desc} />
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
      {prospect && storyFor && (
        <div id="t3-story" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-gold-light bg-gold-soft px-3.5 py-2.5 text-sm">
          <span className="font-semibold text-ink">{story ? storyWords.statuses[story.status] : storyWords.writeHint}</span>
          <Link href={story ? `/${locale}/admin/prospection/histoires/${story.id}` : `/${locale}/admin/prospection/histoires/ecrire?p=${prospect.id}`} prefetch={false} className="inline-flex min-h-10 items-center rounded-full bg-gold-light px-4 font-display text-sm font-medium text-ink transition hover:bg-[#ffd54a]">
            {story ? storyWords.open : storyWords.write}
          </Link>
        </div>
      )}
      {fromOffice.length > 0 && (
        <ul id="t3-mission" className="mb-3 grid gap-2">
          {fromOffice.map((m) => (
            <li key={m.id} className="rounded-[14px] border-[1.5px] border-gold-light bg-gold-soft px-3.5 py-2.5 text-sm">
              <span className="font-bold text-ink">
                {plan.one} · <span className="num">{m.due_on === tunisToday() ? plan.today : formatDate(m.due_on)}{hourOf(m.due_time) ? ` ${ltr(hourOf(m.due_time) as string)}` : ''}</span>
              </span>
              {m.note && (
                <span className="mt-0.5 block whitespace-pre-line text-ink" dir="auto">
                  {m.note}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* compact (09/12/2026): one screen at 375×812 and 1366×768 — the day's counts beside the steps on a computer, and
          on a phone they give way while facing a company */}
      <div className="lg:flex lg:items-start lg:justify-between lg:gap-6">
      <dl id="tache-visits" className={`mb-3 grid grid-cols-3 gap-2 sm:mb-4 sm:max-w-md lg:order-last lg:w-[22rem] lg:shrink-0 ${prospect ? 'max-sm:hidden' : ''}`}>
        {[
          [x.companies, visits.length],
          [x.interestedN, interested],
          [x.signedN, signed],
        ].map(([label, n]) => (
          <div key={label as string} className="rounded-[16px] border border-line bg-surface px-2 py-1 text-center sm:px-3 sm:py-2 lg:py-1">
            <dt className="truncate text-[11px] text-muted">{label}</dt>
            <dd className="num display text-lg leading-tight font-extrabold text-ink sm:text-xl lg:text-lg">{n}</dd>
          </div>
        ))}
      </dl>
      <Steps steps={x.steps} at={step} />
      </div>

      {!prospect ? (
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
          <Card title={x.pickCompany}>
            <form method="get" action={base} className="mb-3 flex gap-2">
              <input id="t3-search" name="q" defaultValue={sp.q ?? ''} placeholder={x.search} className="ui-input" />
              <button type="submit" className={`${btnPrimary} shrink-0`}>
                {x.searchGo}
              </button>
            </form>
            {!sp.q && found.length > 0 && <p className="mb-2 text-xs font-semibold text-muted">{x.recent}</p>}
            {found.length === 0 ? (
              <TaskEmpty small icon="magnifier" title={x.noneFound} />
            ) : (
              <ul id="t3-results" className="grid gap-2 max-sm:max-h-[11rem] max-sm:overflow-y-auto lg:max-h-[22rem] lg:overflow-y-auto">
                {found.map((p) => (
                  <li key={p.id}>
                    <Link href={`${base}?p=${p.id}`} className="flex items-center justify-between gap-2 rounded-[14px] border-[1.5px] border-line bg-white px-3.5 py-2.5 transition hover:border-ink">
                      <span className="min-w-0">
                        <span className="block truncate font-display text-sm font-medium text-ink">{p.company_name}</span>
                        <span className="num text-xs text-muted">
                          {ltr(p.ref)}
                          {p.phone ? ` · ${ltr(displayPhone(p.phone))}` : ''}
                        </span>
                      </span>
                      <Pill tone="gray">{(t.prospects.statuses as Record<string, string>)[p.status] ?? p.status}</Pill>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={x.newCompany}>
            <form action={tacheProspectCreateAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <div className="grid grid-cols-2 items-end gap-3">
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.company}
                  <input id="t3-name" name="company_name" required minLength={2} maxLength={160} className="ui-input" />
                </label>
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.phone}
                  <input id="t3-phone" name="phone" required inputMode="tel" dir="ltr" pattern="[0-9 ]{8,11}" className="ui-input" />
                </label>
              </div>
              <fieldset className="flex flex-wrap gap-2">
                <legend className="mb-1.5 font-display text-[0.8125rem] font-medium text-ink">{x.trade}</legend>
                {[
                  ['fournisseur', x.tradeSupplier],
                  ['architecte', x.tradeArchitect],
                ].map(([value, label], i) => (
                  <label key={value} className="cursor-pointer">
                    <input type="radio" name="trade" value={value} defaultChecked={i === 0} className="peer sr-only" />
                    <span className="inline-flex min-h-10 items-center rounded-full border-[1.5px] border-line bg-white px-4 font-display text-xs font-medium text-ink peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white">{label}</span>
                  </label>
                ))}
              </fieldset>
              <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                {x.governorate}
                <select id="t3-governorate" name="governorate_code" defaultValue="" className="ui-input">
                  <option value="">{x.governorateAny}</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {locale === 'fr' ? g.name_fr : g.name_ar}
                    </option>
                  ))}
                </select>
              </label>
              <button id="t3-create" type="submit" className={btnGold}>
                {x.create}
              </button>
            </form>
          </Card>
        </div>
      ) : (
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-2 lg:items-start">
          <section id="t3-facing" className="rounded-[22px] bg-ink p-3.5 text-white sm:p-5">
            <p className="font-display text-xs font-medium text-gold-light">{x.facing}</p>
            {/* the company and «change» on one line */}
            <div className="mt-1 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="display truncate text-xl font-extrabold sm:text-2xl">{prospect.company_name}</h2>
                <p className="num text-sm text-white/70">
                  {ltr(prospect.ref)}
                  {prospect.phone ? ` · ${ltr(displayPhone(prospect.phone))}` : ''}
                </p>
              </div>
              <span className="flex shrink-0 flex-wrap justify-end gap-2">
                {/* the Prospection board (10/12/2026): its cards open this door, so after the visit he goes back to it in one tap */}
                {session.permissions.has('suppliers.read') ? (
                  <Link href={`/${locale}/admin/prospection`} className="inline-flex min-h-9 items-center rounded-full bg-white px-3 font-display text-xs font-semibold text-black hover:bg-white/90 sm:min-h-10 sm:px-4">
                    {x.board}
                  </Link>
                ) : null}
                <Link href={base} className="inline-flex min-h-9 items-center rounded-full border border-white/25 px-3 font-display text-xs font-medium text-white hover:bg-white/10 sm:min-h-10 sm:px-4">
                  {x.change}
                </Link>
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/80 max-sm:hidden sm:mt-3">{x.facingHint}</p>
            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2 sm:mt-4 sm:flex sm:flex-wrap">
              <a id="t3-deck" href={deck} target="_blank" rel="opener" className={btnGold}>
                {x.openDeck}
              </a>
              <a id="t3-pdf" href={pdf} target="_blank" rel="opener" className="inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] border-white/30 px-5 font-display text-sm font-medium text-white hover:bg-white/10">
                {x.pdf}
              </a>
            </div>
          </section>

          <Card title={x.packs} className="lg:row-span-2">
            <ul id="t3-packs" className="grid grid-cols-3 gap-2 sm:gap-3">
              {offer.map((p) => {
                const on = chosen?.code === p.code
                return (
                  <li key={p.code}>
                    <form action={tachePackOfferAction} className="h-full">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={prospect.id} />
                      <input type="hidden" name="pack" value={p.code} />
                      <button type="submit" data-pack={p.code} aria-pressed={on} className={`flex h-full w-full cursor-pointer flex-col gap-1 rounded-[18px] border-[1.5px] p-2.5 text-start transition sm:p-4 ${on ? 'border-gold-light bg-gold-soft' : 'border-line bg-white hover:border-ink'}`}>
                        <span className="display text-sm font-extrabold text-ink sm:text-lg">{nameOf(locale, p)}</span>
                        {p.price_on_request || !p.monthly_price ? (
                          <span className="text-xs text-muted sm:text-sm">{x.onRequest}</span>
                        ) : (
                          <span className="text-sm text-ink sm:text-base">
                            <Amount n={p.monthly_price} locale={locale} />
                            <span className="text-xs text-muted">{x.perMonth}</span>
                          </span>
                        )}
                      </button>
                    </form>
                  </li>
                )
              })}
            </ul>

            <div id="whatsapp" className="mt-3 grid gap-2 sm:mt-4">
              {wa ? (
                <a id="t3-whatsapp" href={`https://wa.me/${wa}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1f9d55] px-5 font-display text-base font-medium text-white hover:bg-[#178a49] sm:w-fit">
                  {x.whatsapp}
                </a>
              ) : (
                <p className="text-sm text-bad">{x.noPhone}</p>
              )}
              <p className="text-[11px] leading-4 text-muted sm:text-xs sm:leading-5">{x.whatsappNote}</p>
            </div>
          </Card>

          {/* the visit's result: folded on a phone (one tap when the visit ends), open on a computer */}
          <Fold id="visite" title={x.result}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {VISIT_RESULTS.map((result) => (
                <form
                  key={result}
                  action={tacheVisitResultAction}
                  className={`grid content-end gap-2 sm:rounded-[16px] sm:border sm:border-line sm:bg-white sm:p-3 ${result === 'second_meeting' ? 'max-sm:order-last max-sm:col-span-2 max-sm:grid-cols-2 max-sm:items-end' : ''}`}
                >
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={prospect.id} />
                  <input type="hidden" name="pack" value={chosen?.code ?? ''} />
                  <input type="hidden" name="result" value={result} />
                  {result === 'second_meeting' && (
                    <label className="grid gap-1 text-xs text-muted">
                      {x.meetingOn}
                      <input type="date" name="next_step_on" min={tunisToday()} className="ui-input" />
                    </label>
                  )}
                  <button type="submit" data-result={result} className={`${result === 'signed_up' ? btnGold : result === 'interested' ? btnPrimary : btnGhost} ${btnSmall} w-full`}>
                    {result === 'interested' ? x.interested : result === 'second_meeting' ? x.secondMeeting : x.signedUp}
                  </button>
                </form>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">
              {x.stage}: <span className="font-semibold text-ink">{(t.prospects.statuses as Record<string, string>)[prospect.status] ?? prospect.status}</span>
            </p>
          </Fold>
        </div>
      )}
    </>
  )
}
