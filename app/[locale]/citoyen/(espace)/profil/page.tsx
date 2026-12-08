import Link from 'next/link'
import Turnstile from '@/components/Turnstile'
import { Ai, type AiName } from '@/components/espaces/Ai'
import { iconHref } from '@/components/ds/sprite-url'
import {
  cancelPhoneChangeAction,
  setMyPasswordAction,
  closeMyAccountAction,
  confirmPhoneChangeAction,
  requestPhoneChangeAction,
  resendPhoneChangeAction,
  saveMyDetailsAction,
} from '@/lib/actions/citizen-account'
import { requireCitizen } from '@/lib/auth'
import { PASSWORD_LIMITS, closeBlocker, readPhoneChange } from '@/lib/citizen-account'
import { displayPhone } from '@/lib/citizens'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { settingsText, type SettingsText } from '@/lib/i18n/v4/settings'
import { codeFlow, devCodeFor, getPendingCode } from '@/lib/phone-codes'
import { getGovernorates } from '@/lib/queries'
import { CODE_DIGITS, maskPhone } from '@/lib/sms'
import { sb } from '@/lib/supabase'
import SettingsRuntime from '@/components/espaces/client/SettingsRuntime'
import '@/styles/v4/client-settings.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: settingsText(toLocale((await params).locale)).title }
}

const PARTS = ['details', 'password', 'phone', 'delete'] as const
type Part = (typeof PARTS)[number]
const isPart = (v: unknown): v is Part => typeof v === 'string' && (PARTS as readonly string[]).includes(v)

/**
 * «الإعدادات» (صاحب المشروع، 08/12/2026: «finally the settings page where he can change password or delete account, can
 * change phone number of course + SMS verification, cleanly»). الباب «الإعدادات» في قائمة الحريف (ClientFrame) يحلّ هنا.
 *
 * صفحة وحدة، قائمة قصيرة كيما إعدادات التليفون: «معطياتي» · «كلمة السرّ» · «نمرة التليفون» · وبعيد عليهم «احذف حسابي».
 * كلّ سطر يقول شنوّة فيه، ويتحلّ في بلاصتو (سطر واحد محلول). في الحاسوب (صاحب المشروع 08/12: «compact … without scrolling»)
 * الأربعة محلولين، زوز في الصفّ، والخانات زوز زوز: الصفحة الكلّ في شاشة وحدة. الفورمولارات تخدم بلا سكريبت؛ SettingsRuntime يزيد العين،
 * قوّة كلمة السرّ (نفس «أنشئ حسابك»)، وخانة الكود. الأفعال: lib/actions/citizen-account.ts — الملفّ من الجلسة ديما.
 *
 * «اقتراحي وتجربتي» (/citoyen/avis) يقعد تحت هالباب في القائمة، كيما قبل.
 */
export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ in?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = settingsText(locale)
  const session = await requireCitizen(locale)

  const [{ data: me }, governorates, kept, flow, blocker] = await Promise.all([
    sb().from('citizens').select('ref, full_name, phone, email, governorate_code').eq('id', session.citizenId).maybeSingle(),
    getGovernorates(),
    readPhoneChange(session.citizenId),
    codeFlow(),
    closeBlocker(session.citizenId),
  ])
  const pending = kept ? await getPendingCode(kept.codeId) : null
  const waiting = kept && pending && !pending.used_at && pending.phone === kept.phone ? { phone: kept.phone, expired: new Date(pending.expires_at).getTime() < Date.now(), dev: await devCodeFor(pending) } : null

  const phone = (me?.phone as string | null | undefined) ?? ''
  const gov = governorates.find((g) => g.code === me?.governorate_code)
  const open: Part | null = isPart(sp.in) ? sp.in : waiting ? 'phone' : null
  const flash = flashOf(x, t, sp)

  const Note = ({ part }: { part: Part }) =>
    flash && open === part ? (
      <p className={`cst-note ${flash.ok ? 'is-ok' : 'is-bad'}`} role={flash.ok ? 'status' : 'alert'} id={`${part}-note`}>
        {flash.text}
      </p>
    ) : null

  /** «كلّمنا»: the same button in the phone card (codes off) and the delete card (blocked), each with its own words */
  const call = (label: string, id: string) => (
    <a className="es-btn es-btn-ink cst-call" href={companyPhoneHref()} id={id}>
      <svg className="cst-gl" aria-hidden="true">
        <use href={iconHref('phone')} />
      </svg>
      <span className="cst-call-txt">
        <small>{label}</small>
        <b dir="ltr" className="num">
          {companyPhoneLabel()}
        </b>
      </span>
    </a>
  )

  return (
    <div className="cst" id="cst">
      <header className="cst-head">
        <h1>{x.title}</h1>
        <p className="cst-ref">
          {x.file}{' '}
          <b dir="ltr" className="num">
            {(me?.ref as string | undefined) ?? ''}
          </b>
        </p>
      </header>

      {/* الحاسوب: الأربعة بطاقات محلولة، زوز في الصفّ (معطياتي | كلمة السرّ، النمرة | احذف). التليفون: سطر واحد محلول */}
      <div className="cst-grid">
        <div className="cst-list">
          {/* ── معطياتي ── */}
          <Row id="details" icon="avatar" title={x.details.title} summary={[me?.full_name ? `⁨${me.full_name}⁩` : null, gov ? nameOf(locale, gov) : null].filter(Boolean).join(' · ')} open={open === 'details'}>
            <Note part="details" />
            <form action={saveMyDetailsAction} className="cst-form" id="details-form">
              <input type="hidden" name="locale" value={locale} />
              <div className="cst-pair">
                <div className="cst-f">
                  <label className="cst-l" htmlFor="st-name">
                    {x.details.name}
                  </label>
                  <input className="cst-in" id="st-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={(me?.full_name as string | undefined) ?? ''} />
                </div>
                <div className="cst-f">
                  <label className="cst-l" htmlFor="st-email">
                    {x.details.email} <span className="cst-opt">({x.details.optional})</span>
                  </label>
                  <input className="cst-in" id="st-email" name="email" type="email" dir="ltr" maxLength={200} autoComplete="email" defaultValue={(me?.email as string | null | undefined) ?? ''} />
                </div>
              </div>
              <div className="cst-pair">
                <div className="cst-f">
                  <label className="cst-l" htmlFor="st-gov">
                    {x.details.region}
                  </label>
                  <select className="cst-in" id="st-gov" name="governorate_code" required defaultValue={(me?.governorate_code as string | null | undefined) ?? ''}>
                    <option value="" disabled>
                      {x.details.pick}
                    </option>
                    {governorates.map((g) => (
                      <option key={g.code} value={g.code}>
                        {nameOf(locale, g)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="cst-acts">
                  <button type="submit" className="es-btn es-btn-ink" id="details-save">
                    {x.details.save}
                  </button>
                </div>
              </div>
            </form>
          </Row>

          {/* ── كلمة السرّ ── */}
          <Row id="password" icon="key" title={x.password.title} summary={x.password.summary} open={open === 'password'}>
            <Note part="password" />
            <form action={setMyPasswordAction} className="cst-form" id="password-form">
              <input type="hidden" name="locale" value={locale} />
              <Pass id="pw-current" name="current" label={x.password.current} show={x.password.show} auto="current-password" />
              <div className="cst-pair">
                <Pass id="pw-new" name="password" label={x.password.fresh} show={x.password.show} auto="new-password" x={x} strength />
                <Pass id="pw-again" name="password2" label={x.password.again} show={x.password.show} auto="new-password" same="pw-new" min />
              </div>
              <div className="cst-acts">
                <button type="submit" className="es-btn es-btn-ink" id="password-save">
                  {x.password.save}
                </button>
              </div>
            </form>
          </Row>

          {/* ── نمرة التليفون ── */}
          <Row id="phone" icon="phone" title={x.phone.title} summary={displayPhone(phone)} summaryLtr open={open === 'phone'}>
            <Note part="phone" />
            {waiting ? (
              <div className="cst-code" id="phone-code">
                <p className="cst-say">
                  {x.phone.sentTo}{' '}
                  <b dir="ltr" className="num">
                    {maskPhone(waiting.phone)}
                  </b>
                </p>
                {waiting.expired && <p className="cst-note is-bad">{x.phone.expired}</p>}
                {waiting.dev && (
                  <p className="cst-note is-dev" id="code-dev">
                    {x.phone.dev}{' '}
                    <b dir="ltr" className="num">
                      {waiting.dev}
                    </b>
                  </p>
                )}
                <form action={confirmPhoneChangeAction} className="cst-form" id="code-form">
                  <input type="hidden" name="locale" value={locale} />
                  <div className="cst-f">
                    <label className="cst-l" htmlFor="st-code">
                      {x.phone.code}
                    </label>
                    <input
                      className="cst-in cst-otp num"
                      id="st-code"
                      name="code"
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      minLength={CODE_DIGITS}
                      maxLength={CODE_DIGITS}
                      autoComplete="one-time-code"
                      required
                      data-code
                      placeholder={'•'.repeat(CODE_DIGITS)}
                    />
                  </div>
                  <div className="cst-acts">
                    <button type="submit" className="es-btn es-btn-ink" id="code-confirm">
                      {x.phone.confirm}
                    </button>
                    <button type="submit" form="code-cancel" className="es-btn es-btn-ghost" id="code-cancel-btn">
                      {x.phone.cancel}
                    </button>
                  </div>
                </form>
                <form action={resendPhoneChangeAction} className="cst-resend" id="code-resend">
                  <input type="hidden" name="locale" value={locale} />
                  <span>{x.phone.notReceived}</span>{' '}
                  <button type="submit" className="cst-link" id="code-resend-btn">
                    {x.phone.resend}
                  </button>
                  <Turnstile />
                </form>
                <form action={cancelPhoneChangeAction} id="code-cancel">
                  <input type="hidden" name="locale" value={locale} />
                </form>
              </div>
            ) : flow ? (
              <form action={requestPhoneChangeAction} className="cst-form" id="phone-form">
                <input type="hidden" name="locale" value={locale} />
                <div className="cst-pair">
                  <div className="cst-f">
                    <label className="cst-l" htmlFor="st-phone">
                      {x.phone.fresh}
                    </label>
                    <input className="cst-in num" id="st-phone" name="phone" type="tel" dir="ltr" inputMode="numeric" required autoComplete="tel-national" placeholder="20 123 456" maxLength={20} aria-describedby="st-phone-hint" />
                  </div>
                  <Pass id="phone-current" name="current" label={x.phone.current} show={x.password.show} auto="current-password" />
                </div>
                <p className="cst-hint" id="st-phone-hint">
                  {x.phone.lede}
                </p>
                <Turnstile />
                <div className="cst-acts">
                  <button type="submit" className="es-btn es-btn-ink" id="phone-send">
                    {x.phone.send}
                  </button>
                </div>
              </form>
            ) : (
              <div className="cst-stop" id="phone-off">
                <p className="cst-say">{x.phone.noCode}</p>
                {call(x.phone.call, 'phone-call')}
              </div>
            )}
          </Row>
        </div>

        {/* ── احذف حسابي: وحدو، بعيد على البقيّة ── */}
        <div className="cst-list cst-list--far">
          <Row id="delete" icon="door" title={x.remove.title} summary={x.remove.summary} open={open === 'delete'} danger>
            <Note part="delete" />
            {blocker ? (
              <div className="cst-stop" id="delete-blocked">
                <p className="cst-say">{blocker === 'shared' ? x.remove.blockedShared : x.remove.blockedProject}</p>
                {call(x.remove.call, 'delete-call')}
              </div>
            ) : (
              <form action={closeMyAccountAction} className="cst-form" id="delete-form">
                <input type="hidden" name="locale" value={locale} />
                <div className="cst-warn">
                  <b>{x.remove.warn}</b>
                  <ul>
                    {x.remove.what.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <p>{x.remove.again}</p>
                </div>
                <Pass id="delete-current" name="current" label={x.remove.current} show={x.password.show} auto="current-password" />
                <label className="cst-check" htmlFor="delete-confirm">
                  <input type="checkbox" id="delete-confirm" name="confirm" required data-arm="delete-go" />
                  <span>{x.remove.confirm}</span>
                </label>
                <div className="cst-acts">
                  <button type="submit" className="es-btn cst-btn-bad" id="delete-go">
                    {x.remove.go}
                  </button>
                </div>
              </form>
            )}
          </Row>
        </div>
      </div>

      {/* «افتح شركتك» (ولّا «فضاء شركتي» لمن عندو): رابط صغير هادي تحت، جا من «معطياتي» اللي كانت في «اختياراتي» */}
      <p className="cst-more">
        <Link id="cst-company" href={session.supplierId ? `/${locale}/fournisseur` : `/${locale}/pro`} className="cst-link">
          {session.supplierId ? t.spaceCards.myCompany.title : t.spaceCards.openCompany.title}
        </Link>
      </p>

      <SettingsRuntime mismatch={x.flash.password_mismatch} />
    </div>
  )
}

/** the words a form came back with, from this page's own texts first (then the shared ones) */
function flashOf(x: SettingsText, t: ReturnType<typeof getDict>, sp: { ok?: string; err?: string }): { ok: boolean; text: string } | null {
  const own = x.flash as Record<string, string>
  if (sp.err) return { ok: false, text: own[sp.err] ?? (t.err as Record<string, string>)[sp.err] ?? own.generic }
  if (sp.ok) {
    const text = own[sp.ok] ?? (t.msg as Record<string, string>)[sp.ok]
    return text ? { ok: true, text } : null
  }
  return null
}

/** One line of the list: what it holds, and its form under it (one open at a time) */
function Row({
  id,
  icon,
  title,
  summary,
  summaryLtr = false,
  open,
  danger = false,
  children,
}: {
  id: Part
  icon: AiName
  title: string
  summary: string
  summaryLtr?: boolean
  open: boolean
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <details className={`cst-row${danger ? ' is-danger' : ''}`} id={id} open={open}>
      <summary className="cst-sum">
        <Ai name={icon} size={40} className="cst-ic" />
        <span className="cst-sum-txt">
          <b>{title}</b>
          {summary && (
            <small dir={summaryLtr ? 'ltr' : undefined} className={summaryLtr ? 'num' : undefined}>
              {summary}
            </small>
          )}
        </span>
        <svg className="cst-chev" aria-hidden="true">
          <use href={iconHref('chev')} />
        </svg>
      </summary>
      <div className="cst-body">{children}</div>
    </details>
  )
}

/** A password box with its eye; `strength`: the sign-up's meter and rules; `same`: must match that box */
function Pass({
  id,
  name,
  label,
  show,
  auto,
  x,
  strength = false,
  same,
  min = false,
}: {
  id: string
  name: string
  label: string
  show: string
  auto: 'current-password' | 'new-password'
  x?: SettingsText
  strength?: boolean
  same?: string
  min?: boolean
}) {
  return (
    <div className="cst-f">
      <label className="cst-l" htmlFor={id}>
        {label}
      </label>
      <div className="cst-pass">
        <input
          className="cst-in"
          id={id}
          name={name}
          type="password"
          dir="ltr"
          required
          minLength={strength || min ? PASSWORD_LIMITS.min : undefined}
          maxLength={strength || min ? PASSWORD_LIMITS.max : 200}
          autoComplete={auto}
          data-strength={strength || undefined}
          data-same={same}
        />
        <button className="cst-eye" type="button" data-eye aria-pressed="false" aria-label={show}>
          <svg className="cst-gl cst-eye-a" aria-hidden="true">
            <use href={iconHref('eye')} />
          </svg>
          <svg className="cst-gl cst-eye-b" aria-hidden="true">
            <use href={iconHref('eye-off')} />
          </svg>
        </button>
      </div>
      {strength && x && (
        <div className="cst-meter">
          <span className="cst-bars" data-s="0" aria-hidden="true">
            <i></i>
            <i></i>
            <i></i>
            <i></i>
          </span>
          <ul className="cst-rules" aria-label={x.password.rules}>
            {(['len', 'num', 'abc'] as const).map((rule) => (
              <li key={rule} data-rule={rule}>
                <svg className="cst-gl" aria-hidden="true">
                  <use href={iconHref('check')} />
                </svg>
                {x.password[rule]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
