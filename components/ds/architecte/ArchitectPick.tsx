'use client'

import { useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { reloadHeaderAccount, useHeaderAccount } from '@/components/HeaderAccount'
import { Ic3d, Ico } from '@/components/ds/light'
import { readAccountHint } from '@/lib/account-hint'
import { chooseArchitectAction } from '@/lib/actions/board'
import { openBelow, withLocale, withoutFlash } from '@/lib/back'
import type { Locale } from '@/lib/i18n'
import { readTrail } from '@/lib/nav-trail'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * «اختارو لمشروعي» (architecte.html: الزرّ الصغير تحت «استشيرو»، والورقة تطلب حساب) — نفس قواعد ArchitectChoice
 * (components/PublicPicks.tsx) بلغة التصميم:
 *   · الحريف: الزرّ يبعث chooseArchitectAction، ويرجع للصفحة (ولّا لمطلبو كي جا منو)؛
 *   · اختارو قبل: «اخترتو لمشروعك»؛
 *   · حساب آخر (فريق، شركة): ما يبانش؛
 *   · الزائر: الورقة (ALB_SHEET) بـ«أنشئ حسابك» و«عندي حساب، ندخل»، ويرجع لهنا.
 * الصفحة مخبّية: الحساب واللي اختارو يجيو في المتصفّح (/api/session و/api/projet/mine).
 */

const REQUEST_FORM = '/citoyen/demandes/nouvelle'

type Picks = { articles: string[]; architect: string | null }

/** اللي اختارو صاحب الحساب (المعماري برك يلزم هنا)؛ بلا علامة الحساب ما يطلب شيء */
function useChosen(): [string | null, () => void] {
  const [architect, setArchitect] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!readAccountHint()) return
    let alive = true
    fetch('/api/projet/mine', { cache: 'no-store', credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<Picks>) : null))
      .then((p) => {
        if (alive) setArchitect(p?.architect ?? null)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [tick])
  return [architect, () => setTick((n) => n + 1)]
}

/** جا من مطلبو («اختار معماري» في الفورم): يرجعلو والمعماري مختار */
function useRequestForm(locale: Locale): string | null {
  const [form, setForm] = useState<string | null>(null)
  useEffect(() => {
    const trail = readTrail()
    if (!trail) return
    const at = openBelow(trail.urls, trail.index, true, REQUEST_FORM)
    const url = at === null ? null : trail.urls[at]
    if (url) setForm(withLocale(withoutFlash(url), locale))
  }, [locale])
  return form
}

function PickSubmit({ locale, label, onDone }: { locale: Locale; label: string; onDone: () => void }) {
  const { pending } = useFormStatus()
  const was = useRef(false)
  useEffect(() => {
    if (was.current && !pending) {
      onDone()
      reloadHeaderAccount(locale)
    }
    was.current = pending
  }, [pending, locale, onDone])
  return (
    <button className="aq-mini" type="submit" disabled={pending} aria-busy={pending || undefined}>
      <Ic3d name="key" size={24} eager />
      {label}
    </button>
  )
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

export default function ArchitectPick({ locale, architectId, back, name, latin, logo }: { locale: Locale; architectId: string; back: string; name: string; latin: boolean; logo: string | null }) {
  const fr = locale === 'fr'
  const L = (ar: string, f: string) => (fr ? f : ar)
  const user = useHeaderAccount()?.user ?? null
  const [chosen, reload] = useChosen()
  const request = useRequestForm(locale)

  if (chosen === architectId) {
    return (
      <span className="aq-mini ds-aq-chosen" role="status">
        <Ico id="check" className="i" />
        {L('اخترتو لمشروعك', 'Choisi pour votre projet')}
      </span>
    )
  }
  if (user?.citizen) {
    return (
      <form action={chooseArchitectAction} className="ds-aq-pickform">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="architect_id" value={architectId} />
        <input type="hidden" name="back" value={request ?? back} />
        <PickSubmit locale={locale} label={L('اختارو لمشروعي', 'Le choisir pour mon projet')} onDone={reload} />
        {request && <span className="ds-aq-pick-note">{L('ويرجع معاك لمطلبك.', 'Et il revient avec vous dans votre demande.')}</span>}
      </form>
    )
  }
  // حساب آخر (فريق، شركة) ما يختارش
  if (user) return null

  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next = encodeURIComponent(back)
    const title = latin ? `<bdi lang="en" dir="ltr">${esc(name)}</bdi>` : esc(name)
    const arrow = `<svg class="i" aria-hidden="true"><use href="${iconHref('arrow')}"/></svg>`
    // الورقة تتحلّ في جذر الرأس: نلفّوها بكلاس الصفحة باش ياخذ شكل architecte.css
    const node = document.createElement('div')
    node.className = 'ds-c-architecte'
    node.innerHTML = `<div class="aq-pick">
      ${logo ? `<span class="aq-pick-logo"><img src="${logo}" alt="" width="160" height="160" decoding="async"></span>` : ''}
      <p>${fr ? `Pour ajouter ${title} à votre projet, il vous faut un compte Al Labina. Une minute, et vous revenez ici, là où vous étiez.` : `باش تزيد ${title} لمشروعك، يلزمك حساب في اللّبنة. دقيقة وحدة، وترجع لهنا وين كنت.`}</p>
      <div class="aq-pick-acts">
        <a class="aq-btn aq-btn--y" href="/${locale}/citoyen/entrer?next=${next}"><span>${L('أنشئ حسابك', 'Créez votre compte')}</span><span class="arrow-swap" aria-hidden="true">${arrow}${arrow}</span></a>
        <a class="aq-btn aq-btn--line" href="/${locale}/connexion?next=${next}">${L('عندي حساب، ندخل', 'J’ai un compte, je me connecte')}</a>
      </div>
      <p class="aq-pick-fine">${L('ما تحبّش حساب توّا؟', 'Pas de compte pour l’instant ?')} <a href="#contact" data-ask>${L('ابعثلو طلب استشارة', 'Envoyez-lui une demande de consultation')}</a> ${L('وخلاص.', 'et c’est tout.')}</p>
    </div>`
    type Sheet = { open: (o: { kicker: string; title: string; node: HTMLElement }, opener?: Element) => void; close: () => void }
    const sheet = (window as Window & { ALB_SHEET?: Sheet | null }).ALB_SHEET
    node.addEventListener('click', (ev) => {
      if ((ev.target as Element).closest('[data-ask]')) sheet?.close()
    })
    if (sheet) sheet.open({ kicker: L('اختيار المعماري', 'Choix de l’architecte'), title: L('زيدو لمشروعك', 'Ajoutez-le à votre projet'), node }, e.currentTarget)
    else window.location.href = `/${locale}/connexion?next=${next}`
  }

  return (
    <button className="aq-mini" type="button" data-pick onClick={open}>
      <Ic3d name="key" size={24} eager />
      {L('اختارو لمشروعي', 'Le choisir pour mon projet')}
    </button>
  )
}
