'use client'

import Link from 'next/link'
import { AccountLoader, useHeaderAccount } from '@/components/HeaderAccount'
import { ArrowGlyph } from '@/components/ds/b6/parts'
import type { Locale } from '@/lib/i18n'

/**
 * زرّ صفحة «ممنوع» (الدفعة 6، 07/12/2026): الصفحة تتحضّر مرّة وتتخبّى، والحساب يتعرف في المتصفّح كيما «ما لقيناهاش»
 * (components/HeaderAccount.tsx). اللي داخل ← فضاؤه، والزائر ← الدخول. وقت ما الحساب مازال ما وصلش، «دخول» يتخبّى عند
 * اللي عندو العلامة (acct-visitor، app/globals.css) باش ما يبرقش.
 */
export default function ForbiddenActions({ locale, goHome, login }: { locale: Locale; goHome: string; login: string }) {
  const user = useHeaderAccount()?.user ?? null
  return (
    <>
      <AccountLoader locale={locale} />
      {user ? (
        <Link id="interdit-home" href={user.home} className="btn btn-primary btn-lg">
          {goHome}
          <ArrowGlyph className="i b6-flip" />
        </Link>
      ) : (
        <span className="acct-visitor contents">
          <Link id="interdit-login" href={`/${locale}/connexion`} className="btn btn-primary btn-lg">
            {login}
            <ArrowGlyph className="i b6-flip" />
          </Link>
        </span>
      )}
    </>
  )
}
