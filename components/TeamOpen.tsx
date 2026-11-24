import { Banner, Card, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui'
import { openAdminAction } from '@/lib/actions/team'
import { displayPhone } from '@/lib/citizens'
import { formatDate, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { nameOf } from '@/lib/i18n'

export type FoundAccount = {
  userId: string
  fullName: string
  phone: string
  email: string | null
  createdAt: string
  phoneProven: boolean
  kind: string
  status: string
}

/**
 * «زيد عضو للفريق» — صاحب المشروع (24/11/2026): «يعمل كونت نتاعو عادي … وأنا نلوّج على النمرو هذاك … وقت نحبّ
 * نفتحو». نومرو التليفون ← حسابو العادي (فوق، النتيجة) ← دور من قائمة و«حلّلو الإدارة».
 */
export default function TeamOpen({
  locale,
  t,
  typed,
  tel,
  found,
  roles,
}: {
  locale: Locale
  t: Dict
  typed: string
  tel: string | null
  found: FoundAccount | null
  roles: { id: number; code: string; name_ar: string; name_fr: string }[]
}) {
  const m = t.team
  return (
    <Card className="mb-5">
      <div id="team-open-card">
        <p className="display text-lg font-bold text-brand">{m.addTitle}</p>
        <p className="mt-0.5 mb-4 text-sm text-muted">{m.addShort}</p>

        {/* ── النتيجة فوق ── */}
        {typed !== '' && !tel && <Banner tone="bad">{t.err.phone_invalid}</Banner>}
        {tel && !found && (
          <div id="team-none" className="mb-4">
            <Banner tone="warn">{m.notFound}</Banner>
          </div>
        )}
        {found && (
          <div id={`team-found-${found.userId}`} className="mb-4 rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-bold text-brand">{found.fullName}</span>
              <span className="num text-sm">{ltr(displayPhone(found.phone))}</span>
              {found.email && <span className="text-sm text-muted">{ltr(found.email)}</span>}
              <span className="text-xs text-faint">
                {m.signedUp} {formatDate(found.createdAt)}
              </span>
            </div>
            {found.kind === 'staff' ? (
              <p className="mt-2 text-sm font-semibold text-ok">{m.alreadyTeam}</p>
            ) : found.status !== 'active' ? (
              <p className="mt-2 text-sm font-semibold text-bad">{m.accountSuspended}</p>
            ) : (
              <>
                <p className={`mt-2 text-xs ${found.phoneProven ? 'text-ok' : 'text-gold'}`}>{found.phoneProven ? m.phoneProven : m.phoneNotProven}</p>
                <form action={openAdminAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="user_id" value={found.userId} />
                  <input type="hidden" name="tel" value={found.phone} />
                  <label className="grid gap-1 text-xs font-semibold text-ink-soft">
                    {m.roleLabel}
                    <select id="team-role" name="role" required defaultValue="" className={`${inputCls} min-w-48`}>
                      <option value="" disabled>
                        {m.roleChoose}
                      </option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.code}>
                          {nameOf(locale, r)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button id="team-open" type="submit" className={btnPrimary}>
                    {m.open}
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {/* ── النومرو ── */}
        <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label={m.searchLabel}>
            <input id="team-tel" name="tel" type="tel" dir="ltr" required inputMode="tel" maxLength={30} defaultValue={typed} className={inputCls} />
          </Field>
          <button id="team-search" type="submit" className={`${btnGhost} min-h-11`}>
            {m.search}
          </button>
        </form>
      </div>
    </Card>
  )
}
