import Link from 'next/link'
import { SpaceIcon } from '@/components/SpaceIcon'
import { Card, Empty, Field, PageHeader, btnDanger, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { addStoryMemberAction, removeStoryMemberAction } from '@/lib/actions/sites'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { StoryMember } from '@/lib/site-queries'
import { STORY_SHIFTS, isStoryShift } from '@/lib/sites'

/**
 * قصّة النجاح مهمّة وحدها — صاحب المشروع (25/11/2026): «نعطيها لزوز ولا ثلاثة من الناس، اللي يمشي الصباح
 * واللي يمشي العشية، ونعطيها للاركتيكت اللي ماشي يصور وللانجينير اللي ماشي يصور … مش مربوطة بحاجتين».
 */

const shiftPill = 'inline-flex items-center rounded-full border border-[#f2d77e] bg-gold-soft px-2.5 py-0.5 font-display text-xs font-medium text-ink whitespace-nowrap'

/** فريق القصّة في صفحتها: من كُلّف، بوقته — والتكليف والنزع لمن يكوّن الفريق */
export function StoryTeamCard({
  projectId,
  members,
  candidates,
  canManage,
  me,
  locale,
  t,
}: {
  projectId: string
  members: StoryMember[]
  candidates: { id: string; full_name: string }[]
  canManage: boolean
  me: string
  locale: Locale
  t: Dict
}) {
  const s = t.chantier.storyTeam
  const free = candidates.filter((u) => !members.some((m) => m.user_id === u.id))
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={projectId} />
    </>
  )
  return (
    // admin compact (09/12): one line with its count; the page puts it among its folds
    <details id="equipe-histoire" className="ak-fold scroll-mt-24 open:col-span-full">
      <summary>
        {s.title} (<span className="num">{members.length}</span>)
      </summary>
      <div>
        <p className="mb-2 text-xs leading-5 text-muted">{s.hint}</p>
        {members.length === 0 ? (
          <Empty>{s.empty}</Empty>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {members.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">
                    {m.full_name}
                    {m.user_id === me && <span className="ms-2 text-xs font-medium text-muted">({s.you})</span>}
                  </span>
                  {m.roles.length > 0 && <span className="block text-xs text-muted">{m.roles.map((r) => nameOf(locale, r)).join(' · ')}</span>}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className={shiftPill}>{s.shifts[m.shift]}</span>
                  {canManage && (
                    <form action={removeStoryMemberAction}>
                      {hidden}
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <button type="submit" className={`${btnDanger} ${btnSmall}`} aria-label={`${s.remove} — ${m.full_name}`}>
                        {s.remove}
                      </button>
                    </form>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        {canManage &&
          (free.length === 0 ? (
            <p className="mt-3 border-t border-line pt-3 text-sm text-muted">{s.noCandidates}</p>
          ) : (
            <form action={addStoryMemberAction} className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              {hidden}
              <Field label={s.who}>
                <select id="story-member" name="user_id" required defaultValue="" className="ui-input">
                  <option value="" disabled>
                    —
                  </option>
                  {free.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={s.shift}>
                <select id="story-shift" name="shift" defaultValue="any" className="ui-input">
                  {STORY_SHIFTS.map((code) => (
                    <option key={code} value={code}>
                      {s.shifts[code]}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="submit" className={`${btnPrimary} min-h-11`}>
                {s.add}
              </button>
            </form>
          ))}
      </div>
    </details>
  )
}

/**
 * من كُلّف بقصّة حضيرة وليس في فريق أشغالها: لا يرى منها غير مهمّته. هذه صفحته بدل صفحة الحضيرة —
 * الباب إلى القصّة، إلى التصاور، وإلى الفيديو. لا تقرير، لا مهامّ، لا مصاريف.
 */
export function StoryMissionLanding({ project, shift, site, t }: { project: { name: string; ref: string }; shift: string; site: string; t: Dict }) {
  const s = t.chantier.storyTeam
  const tile = 'flex min-h-28 flex-col items-center justify-center gap-2 rounded-[22px] border-[1.5px] border-line bg-surface px-4 py-5 text-center shadow-xs transition hover:border-ink hover:bg-[#fbf5e4]'
  return (
    <>
      <PageHeader title={project.name} lede={project.ref} />
      <Card title={s.missionTitle} hint={s.missionHint}>
        <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
          {s.yourShift}: <span className={shiftPill}>{s.shifts[isStoryShift(shift) ? shift : 'any']}</span>
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Link id="mission-story" href={`${site}/histoire`} className={`${btnGold} min-h-28 flex-col gap-1 rounded-[22px] text-lg`}>
            {s.open}
          </Link>
          <Link id="mission-photos" href={`${site}/histoire/photos`} className={tile}>
            <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-ground">
              <SpaceIcon name="camera" ai="upload" size={36} />
            </span>
            <span className="display text-lg font-semibold text-ink">{t.chantier.storyAddPhotos}</span>
          </Link>
          <Link id="mission-video" href={`${site}/histoire/video`} className={tile}>
            <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-ground">
              <SpaceIcon name="camera" size={36} />
            </span>
            <span className="display text-lg font-semibold text-ink">{t.chantier.storyAddVideo}</span>
          </Link>
        </div>
      </Card>
    </>
  )
}
