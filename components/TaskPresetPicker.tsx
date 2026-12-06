'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import Icon, { type IconName } from '@/components/Icon'
import { btnGhost, btnGold, btnSmall } from '@/components/ui'
import type { Dict, Locale } from '@/lib/i18n'

type PresetKey = 'photo' | 'montage' | 'commercial' | 'khlas' | 'needs' | 'report' | 'purchases' | 'devis'

const PRESET_CODES: Record<PresetKey, readonly string[]> = {
  photo: ['sites.work', 'sites.story'],
  montage: ['media.publish'],
  commercial: ['suppliers.read', 'suppliers.followup', 'suppliers.email'],
  khlas: ['sites.work', 'sites.team', 'sites.pay'],
  needs: ['sites.work', 'sites.supply', 'sites.receive', 'sites.transport'],
  report: ['sites.work', 'sites.tasks', 'sites.validate'],
  purchases: ['purchases.read', 'purchases.request', 'purchases.needs', 'purchases.transport', 'purchases.order', 'purchases.receive'],
  devis: ['estimates.read', 'estimates.prepare', 'estimates.metre', 'estimates.prices'],
}

const PRESET_ICONS: Record<PresetKey, IconName> = {
  photo: 'camera',
  montage: 'megaphone',
  commercial: 'store',
  khlas: 'coins',
  needs: 'box',
  report: 'file',
  purchases: 'basket',
  devis: 'calc',
}

const PRESET_ROUTES: Record<PresetKey, string> = {
  photo: 'photo',
  montage: 'histoires',
  commercial: 'commercial',
  khlas: 'khlas',
  needs: 'besoins',
  report: 'rapport',
  purchases: 'achats',
  devis: 'devis',
}

const PRESET_ORDER: readonly PresetKey[] = ['photo', 'montage', 'commercial', 'khlas', 'needs', 'report', 'purchases', 'devis']

/**
 * شريط التوزيع السريع للمهام بالكعبة (مهمّة واحدة = شاشة واحدة صافية) داخل بطاقة صلاحيات الشخص:
 * يضغط المدير على مهمّة واحدة فيعلّم صلاحياتها بالضبط (وحدها أو بإضافتها لمهامه الحالية)،
 * مع رابط مباشر لمعاينة شاشة المهمّة (`/tache/...`).
 */
export default function TaskPresetPicker({ formId, locale, t }: { formId: string; locale: Locale; t: Dict }) {
  const tp = t.rights.taskPresets
  const [mode, setMode] = useState<'only' | 'add'>('only')
  const [activeKey, setActiveKey] = useState<PresetKey | null>(null)
  const [count, setCount] = useState<number | null>(null)

  const readBoxes = (): HTMLInputElement[] => {
    const form = document.getElementById(formId)
    if (!form) return []
    return [...form.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="grant"]')]
  }

  const syncCount = () => {
    const boxes = readBoxes()
    if (boxes.length > 0) setCount(boxes.filter((b) => b.checked).length)
  }

  useEffect(() => {
    syncCount()
    const form = document.getElementById(formId)
    if (!form) return
    const onChange = () => syncCount()
    form.addEventListener('change', onChange)
    return () => form.removeEventListener('change', onChange)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId])

  const applyPreset = (key: PresetKey) => {
    const wanted = new Set(PRESET_CODES[key])
    const boxes = readBoxes()
    for (const box of boxes) {
      if (mode === 'only') box.checked = wanted.has(box.value)
      else if (wanted.has(box.value)) box.checked = true
    }
    setActiveKey(key)
    syncCount()
  }

  const clearAll = () => {
    for (const box of readBoxes()) box.checked = false
    setActiveKey(null)
    syncCount()
  }

  return (
    <section id="task-presets" className="mb-5 rounded-3xl border border-gold-light bg-gold-soft/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="display text-base font-extrabold text-ink">{tp.title}</h2>
          <p className="mt-0.5 text-xs leading-5 text-ink-soft">{tp.lede}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeKey && (
            <Link
              href={`/${locale}/tache/${PRESET_ROUTES[activeKey]}`}
              target="_blank"
              rel="opener"
              className={`${btnGold} ${btnSmall} gap-1.5`}
            >
              <Icon name="external" className="size-3.5" />
              {t.tache.previewScreen}
            </Link>
          )}
          {count !== null && (
            <span className="num rounded-full bg-brand px-3 py-1 text-xs font-extrabold text-gold-light">
              {count} {tp.activeCount}
            </span>
          )}
          <div className="inline-flex rounded-xl border border-line bg-surface p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMode('only')}
              aria-pressed={mode === 'only'}
              className={`min-h-8 rounded-lg px-2.5 transition ${mode === 'only' ? 'bg-brand text-white' : 'text-ink-soft hover:text-ink'}`}
            >
              {tp.onlyMode}
            </button>
            <button
              type="button"
              onClick={() => setMode('add')}
              aria-pressed={mode === 'add'}
              className={`min-h-8 rounded-lg px-2.5 transition ${mode === 'add' ? 'bg-brand text-white' : 'text-ink-soft hover:text-ink'}`}
            >
              {tp.addMode}
            </button>
          </div>
          <button type="button" onClick={clearAll} className={`${btnGhost} ${btnSmall}`}>
            {tp.clearAll}
          </button>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {PRESET_ORDER.map((key) => {
          const on = activeKey === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-start text-xs font-bold transition ${
                on ? 'border-brand bg-brand text-white shadow-xs' : 'border-line bg-surface text-ink hover:border-brand'
              }`}
            >
              <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${on ? 'bg-gold-light text-brand-deep' : 'bg-gold-soft text-gold'}`}>
                <Icon name={PRESET_ICONS[key]} className="size-4" />
              </span>
              <span className="min-w-0 leading-5">{tp.items[key]}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
