'use client'

import { useMemo, useState } from 'react'
import { SpaceIcon } from '@/components/SpaceIcon'
import TaskCards from '@/components/tache/TaskCards'
import { saveUserTasksAction } from '@/lib/actions/taches'
import type { EquipeDict } from '@/lib/i18n/esp-equipe'
import type { TacheDef, TacheKey } from '@/lib/tache'

/**
 * T0 «المهام بالكعبة» (07/12/2026): المدير يعلّم المهام الثمانية لشخص — كلّ مهمّة على الورشات الكلّ ولّا على ورشات
 * بعينها — والمعاينة جنبها تورّي بالضبط اللي يشوفو الشخص (نفس البطاقات متاع «مهامي»). التسجيل يزيد المهام برك: ما
 * يمسّش حتّى صلاحية ولا دور.
 */

export type Grant = 'off' | 'all' | string[]

export default function TaskPanel({
  locale,
  words,
  userId,
  firstName,
  defs,
  sites,
  initial,
  editable,
}: {
  locale: string
  words: EquipeDict
  userId: string
  firstName: string
  defs: readonly Pick<TacheDef, 'key' | 'code' | 'icon' | 'perSite'>[]
  sites: { id: string; ref: string; name: string }[]
  initial: Partial<Record<TacheKey, Grant>>
  editable: boolean
}) {
  const w = words.t0
  const [grants, setGrants] = useState<Partial<Record<TacheKey, Grant>>>(initial)
  const on = useMemo(() => defs.filter((d) => (grants[d.key] ?? 'off') !== 'off'), [defs, grants])
  const missingSite = on.some((d) => Array.isArray(grants[d.key]) && (grants[d.key] as string[]).length === 0)

  const toggle = (key: TacheKey) => setGrants((g) => ({ ...g, [key]: (g[key] ?? 'off') === 'off' ? 'all' : 'off' }))
  const setAll = (key: TacheKey) => setGrants((g) => ({ ...g, [key]: 'all' }))
  const toggleSite = (key: TacheKey, id: string) =>
    setGrants((g) => {
      const now = g[key]
      const list = Array.isArray(now) ? now : []
      return { ...g, [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] }
    })

  return (
    <form id="taches-form" action={saveUserTasksAction} className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="user_id" value={userId} />

      <div className="grid content-start gap-3">
        <p className="font-display text-sm font-medium text-ink">
          {w.activeFor} <span className="font-bold">{firstName}</span>
        </p>
        <ul id="taches-toggles" className="grid gap-2">
          {defs.map((d) => {
            const g = grants[d.key] ?? 'off'
            const active = g !== 'off'
            const copy = words.tasks[d.key]
            return (
              <li key={d.key} data-task={d.key} className={`rounded-[18px] border-[1.5px] p-3 transition ${active ? 'border-gold-light bg-gold-soft' : 'border-line bg-white'}`}>
                <label className={`flex items-center gap-3 ${editable ? 'cursor-pointer' : ''}`}>
                  <input type="checkbox" name="task" value={d.key} checked={active} disabled={!editable} onChange={() => toggle(d.key)} className="peer sr-only" />
                  <span className={`grid size-11 shrink-0 place-items-center rounded-full ${active ? 'bg-gold-light' : 'bg-ground'}`}>
                    <SpaceIcon name={d.icon} size={28} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="num rounded-full bg-ink px-1.5 py-0.5 font-display text-[10px] font-medium text-white" dir="ltr">
                        {d.code}
                      </span>
                      <span className="font-display text-sm font-medium text-ink">{copy.label}</span>
                    </span>
                    <span className="block text-xs text-muted">{copy.desc}</span>
                  </span>
                  <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition ${active ? 'bg-ink' : 'bg-line-strong'} peer-focus-visible:ring-2 peer-focus-visible:ring-gold-light`}>
                    <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${active ? 'start-[1.35rem]' : 'start-0.5'}`} />
                  </span>
                </label>

                {active && d.perSite && (
                  <div className="mt-3 grid gap-1.5 ps-14">
                    <div className="flex flex-wrap gap-1.5">
                      <label className="cursor-pointer">
                        <input type="checkbox" name={`site_${d.key}`} value="*" checked={g === 'all'} disabled={!editable} onChange={() => (g === 'all' ? setGrants((x) => ({ ...x, [d.key]: [] })) : setAll(d.key))} className="peer sr-only" />
                        <span className="inline-flex min-h-8 items-center rounded-full border-[1.5px] border-line bg-white px-3 font-display text-[11px] font-medium text-ink peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white">{w.allSites}</span>
                      </label>
                    </div>
                    {sites.length === 0 ? (
                      <p className="text-[11px] text-muted">{w.noSite}</p>
                    ) : (
                      <>
                        <p className="text-[11px] text-muted">{w.sitesHint}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {sites.map((s) => {
                            const picked = Array.isArray(g) && g.includes(s.id)
                            return (
                              <label key={s.id} className="cursor-pointer">
                                <input type="checkbox" name={`site_${d.key}`} value={s.id} checked={picked} disabled={!editable} onChange={() => toggleSite(d.key, s.id)} className="peer sr-only" />
                                <span data-site={s.id} className="inline-flex min-h-8 max-w-[16rem] items-center gap-1 truncate rounded-full border-[1.5px] border-line bg-white px-3 font-display text-[11px] font-medium text-ink peer-checked:border-gold peer-checked:bg-gold-light">
                                  <span className="num opacity-60">{s.ref}</span>
                                  {s.name}
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      </>
                    )}
                    {Array.isArray(g) && g.length === 0 && <p className="text-[11px] font-semibold text-bad">{w.noSiteWarn}</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {editable && (
          <button id="taches-save" type="submit" disabled={missingSite} className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full bg-ink px-5 font-display text-sm font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit">
            {w.save}
          </button>
        )}
      </div>

      <aside aria-label={w.previewTitle} className="grid content-start gap-2">
        <p className="font-display text-xs font-medium text-muted">{w.previewTitle}</p>
        <div id="taches-preview" className="mx-auto w-full max-w-[22rem] rounded-[34px] border-[6px] border-ink bg-ground p-3 shadow-[0_30px_60px_-30px_rgb(20_23_26/0.6)]">
          <div className="mb-3 rounded-[20px] bg-ink px-3 py-2.5 text-white">
            <p className="text-[11px] text-white/70">
              {words.greet} {firstName}
            </p>
            <p className="display text-sm font-bold">
              {on.length === 1 ? (
                words.oneTask
              ) : (
                <>
                  <span className="num">{on.length}</span> {words.nTasks}
                </>
              )}
            </p>
          </div>
          {on.length === 0 ? (
            <p id="taches-preview-empty" className="rounded-[18px] border-[1.5px] border-dashed border-line-strong bg-white p-4 text-center text-xs leading-5 text-muted">
              {w.previewEmpty}
            </p>
          ) : (
            <TaskCards defs={on} words={words} locale={locale} preview compact />
          )}
          <p className="mt-3 text-center font-display text-[11px] font-medium text-muted">🔒 {w.previewOnly}</p>
        </div>
      </aside>
    </form>
  )
}
