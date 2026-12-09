'use client'

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export type ShurakaTab = { key: string; name: string; count: number }

/**
 * أزرار العائلات في «شركاؤنا» (الصفحة الأولى، المنسّق 10/12/2026: «A tab switches in place, with no page change and no
 * reload»): الزرّ يبدّل البطاقات في بلاصتها، والصفحة ما تتحرّكش. البطاقات تتحضّر في الخادم (HomeShuraka)، وهنا يتبدّل اللي
 * يبان برك. `ends` = رابط «شوف الكلّ (N)» متاع كلّ عائلة، في آخر صفّ الأزرار (الكمبيوتر). بالكلافيي: الأسهم، Home وEnd (نمط tablist متاع ARIA). بلا JavaScript: العائلة الأولى تبان، و«شوف الكلّ» يمشي.
 */
export default function ShurakaTabs({ label, tabs, ends, panels }: { label: string; tabs: ShurakaTab[]; ends: ReactNode[]; panels: ReactNode[] }) {
  const [at, setAt] = useState(0)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const go = (i: number) => {
    const n = (i + tabs.length) % tabs.length
    setAt(n)
    buttons.current[n]?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const back = getComputedStyle(e.currentTarget).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
    const next = back === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight'
    const to = e.key === next ? at + 1 : e.key === back ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null
    if (to === null) return
    e.preventDefault()
    go(to)
  }
  return (
    <>
      <div className="pnf-bar">
        <div className="pnf-tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
          {tabs.map((tab, i) => (
            <button
              key={tab.key}
              ref={(el) => {
                buttons.current[i] = el
              }}
              type="button"
              role="tab"
              id={`pnf-tab-${tab.key}`}
              aria-controls={`pnf-panel-${tab.key}`}
              aria-selected={i === at}
              tabIndex={i === at ? 0 : -1}
              className="pnf-tab"
              onClick={() => setAt(i)}
            >
              {tab.name}
              <span className="pnf-n num">{tab.count}</span>
            </button>
          ))}
        </div>
        <span className="pnf-end">{ends[at]}</span>
      </div>
      {panels.map((panel, i) => (
        <div key={tabs[i].key} className="pnf-panel" role="tabpanel" id={`pnf-panel-${tabs[i].key}`} aria-labelledby={`pnf-tab-${tabs[i].key}`} hidden={i !== at}>
          {panel}
        </div>
      ))}
    </>
  )
}
