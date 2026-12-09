'use client'

import Link from 'next/link'
import { PickToast, PickToggle, type PickTexts } from '@/components/ds/choix/PickToggle'
import { useHeaderAccount } from '@/components/HeaderAccount'
import { usePicks } from '@/components/PublicPicks'
import type { Locale } from '@/lib/i18n'

/**
 * «زيد لمشروعي» في صفحة القطعة = `.ch-add--big` متاع «شوف القطعة» في catalogue.html (07/12/2026). الصفحة مخبّية
 * (04/12/2026): الخادم يرسمها كيف الزائر، والمتصفّح يعرف الحساب (الرأس) واللي اختارو (/api/projet/mine) — كيف قبل.
 * نفس الزرّ يزيد ولّا ينحّي كيما التصميم؛ الحريف والزائر يختارو، الحساب الآخر (فريق، شركة) كلمة.
 *
 * Since 09/12/2026 (manager: «no add anywhere reloads»): the catalogue's own button (PickToggle → togglePickAction):
 * saved in place, the small note says it, the page and its scroll stay. Still a form without JS.
 */
type Labels = { add: string; inProject: string; pendingPick: string; needAccountNote: string; noAccountNote: string; staffNote: string; myProject: string }

/** الحساب، واش القطعة في مشروعو، والاسم والرقم قبل الاختيار (sms_settings.gate_estimate) */
function usePickState(articleId: string, gate: boolean) {
  const user = useHeaderAccount()?.user ?? null
  const mine = usePicks()
  return { user, on: !!mine?.articles.includes(articleId), needAccount: !user && gate }
}

export function ArticleAdd({ locale, articleId, back, gate, labels, texts }: { locale: Locale; articleId: string; back: string; gate: boolean; labels: Labels; texts: PickTexts }) {
  const { user, on, needAccount } = usePickState(articleId, gate)
  if (user && !user.citizen) {
    return (
      <p id="article-staff-note" className="ds-art-staff">
        {labels.staffNote}
      </p>
    )
  }
  // ما ضغط عليه الزائر ثمّ رجع بلا ما يكتب اسمه: يستنّى، ولا يُسمّى «في مشروعك» (23/11/2026) — `needAccount` in PickToggle
  return (
    <>
      <PickToggle locale={locale} articleId={articleId} back={back} initialOn={on} needAccount={needAccount} texts={texts} big id="article-add" className="ds-art-add" />
      <PickToast seeCart="" />
    </>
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
