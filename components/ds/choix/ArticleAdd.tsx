'use client'

import Link from 'next/link'
import { useEffect, useRef, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Ico } from '@/components/ds/parts'
import { reloadHeaderAccount, useHeaderAccount } from '@/components/HeaderAccount'
import { loadPicks, usePicks } from '@/components/PublicPicks'
import { pickArticleAction, unpickArticleAction } from '@/lib/actions/basket'
import type { Locale } from '@/lib/i18n'

/**
 * «زيد لمشروعي» في صفحة القطعة = `.ch-add--big` متاع «شوف القطعة» في catalogue.html (07/12/2026). الصفحة مخبّية
 * (04/12/2026): الخادم يرسمها كيف الزائر، والمتصفّح يعرف الحساب (الرأس) واللي اختارو (/api/projet/mine) — كيف قبل.
 * نفس الزرّ يزيد ولّا ينحّي كيما التصميم؛ الحريف والزائر يختارو، الحساب الآخر (فريق، شركة) كلمة.
 */
type Labels = { add: string; inProject: string; pendingPick: string; needAccountNote: string; noAccountNote: string; staffNote: string; myProject: string }

/** الفعل يرجّع لنفس الصفحة: كي يوفى، نعاودو نجيبو الاختيارات وعدد السلّة */
function AddButton({ locale, on, children }: { locale: Locale; on: boolean; children: ReactNode }) {
  const { pending } = useFormStatus()
  const was = useRef(false)
  useEffect(() => {
    if (was.current && !pending) {
      loadPicks(true)
      reloadHeaderAccount(locale)
    }
    was.current = pending
  }, [pending, locale])
  return (
    <button id={on ? 'article-in-project' : 'article-add'} type="submit" disabled={pending} aria-pressed={on} className={`ch-add ch-add--big${on ? ' is-in' : ''}`}>
      {children}
    </button>
  )
}

/** الحساب، واش القطعة في مشروعو، والاسم والرقم قبل الاختيار (sms_settings.gate_estimate) */
function usePickState(articleId: string, gate: boolean) {
  const user = useHeaderAccount()?.user ?? null
  const mine = usePicks()
  return { user, on: !!mine?.articles.includes(articleId), needAccount: !user && gate }
}

export function ArticleAdd({ locale, articleId, back, gate, labels }: { locale: Locale; articleId: string; back: string; gate: boolean; labels: Labels }) {
  const { user, on, needAccount } = usePickState(articleId, gate)
  if (user && !user.citizen) {
    return (
      <p id="article-staff-note" className="ds-art-staff">
        {labels.staffNote}
      </p>
    )
  }
  return (
    <form action={on ? unpickArticleAction : pickArticleAction} className="ds-art-add">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="article_id" value={articleId} />
      <input type="hidden" name="back" value={back} />
      <AddButton locale={locale} on={on}>
        <span className="ch-add-ic" aria-hidden="true">
          <Ico id="plus" className="i" />
          <Ico id="check" className="i" />
        </span>
        {/* ما ضغط عليه الزائر ثمّ رجع بلا ما يكتب اسمه: يستنّى، ولا يُسمّى «في مشروعك» (23/11/2026) */}
        <span className="ch-add-t">{on ? (needAccount ? labels.pendingPick : labels.inProject) : labels.add}</span>
      </AddButton>
    </form>
  )
}

/** تحت الزرّين: كي تكون القطعة في مشروعو رابط «مشروعي»، وإلّا ملاحظة الزائر (الحساب وقت يبعث، ولّا الاسم والرقم قبل) */
export function ArticleAddNote({ locale, articleId, gate, labels }: { locale: Locale; articleId: string; gate: boolean; labels: Labels }) {
  const { user, on, needAccount } = usePickState(articleId, gate)
  if (on) {
    return (
      <p className="ds-art-note">
        <Link className="tap" id="article-my-project" href={`/${locale}/${user?.citizen ? 'citoyen/projet' : 'projet'}`}>
          {labels.myProject}
        </Link>
      </p>
    )
  }
  if (user) return null
  return (
    <p id="article-add-note" className="ds-art-note">
      {needAccount ? labels.needAccountNote : labels.noAccountNote}
    </p>
  )
}
