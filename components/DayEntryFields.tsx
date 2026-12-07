'use client'

import { useEffect, useState } from 'react'
import { hasLine, mergeLines, toggleLine } from '@/lib/day-entry'

type Template = { phase_code: string; title: string }

/**
 * خطوة «شنوّا عملت اليوم» بضغطة (25/11/2026): فوق الخانة، اختيارات جاهزة — كيما آخر مرّة، مهامّ الحضيرة،
 * خدمة المرحلة المختارة، وما كتبه هو من قبل — وتحت «مشكل أو حاجة ناقصة؟» مشاكل معروفة. ضغطة تزيد السطر،
 * وضغطة ثانية تنحّيه. الخانتان عاديّتان داخل نموذج الصفحة: تُكتبان باليد، وبلا جافاسكربت تبقى الكتابة.
 */
export default function DayEntryFields({
  body: initialBody,
  issues: initialIssues,
  last,
  tasks,
  templates,
  phase: initialPhase,
  past,
  issueIdeas,
  inputCls,
  labels,
}: {
  body: string
  issues: string
  /** آخر ما كتبه في هذه الحضيرة قبل هذا اليوم، وعنوان زرّه بتاريخه */
  last: { label: string; body: string } | null
  tasks: string[]
  templates: Template[]
  phase: string
  past: string[]
  issueIdeas: string[]
  inputCls: string
  labels: { entry: string; tap: string; tasks: string; phase: string; past: string; issues: string; issuesHint: string; optional: string }
}) {
  const [body, setBody] = useState(initialBody)
  const [issues, setIssues] = useState(initialIssues)
  const [phase, setPhase] = useState(initialPhase)

  // المرحلة تُختار في نفس النموذج (لمن يسيّر الحضيرة): خدمتها تتبعها
  useEffect(() => {
    const select = document.getElementById('rep-phase') as HTMLSelectElement | null
    if (!select) return
    const follow = () => setPhase(select.value)
    select.addEventListener('change', follow)
    return () => select.removeEventListener('change', follow)
  }, [])

  // خدمة المرحلة بلا ما هو في مهامّ الحضيرة (مهامّ المرحلة تُحمَّل من نفس القوالب)
  const phaseWork = templates.filter((x) => x.phase_code === phase && !tasks.includes(x.title)).map((x) => x.title)
  const groups = [
    { key: 'tasks', title: labels.tasks, items: tasks },
    { key: 'phase', title: labels.phase, items: phaseWork },
    { key: 'past', title: labels.past, items: past },
  ].filter((g) => g.items.length > 0)

  return (
    <>
      {(last || groups.length > 0) && (
        <div id="day-chips" className="grid gap-3 rounded-lg bg-canvas p-3">
          <p className="text-xs leading-5 text-muted">{labels.tap}</p>
          {last && (
            <div>
              <button
                type="button"
                id="day-last"
                onClick={() => setBody((b) => mergeLines(b, last.body))}
                className="inline-flex min-h-11 items-center rounded-full border border-[#f2d77e] bg-gold-soft px-4 text-sm font-semibold text-brand-deep transition hover:border-gold-light focus-visible:ring-2 focus-visible:ring-brand"
              >
                {last.label}
              </button>
            </div>
          )}
          {groups.map((g) => (
            <Chips key={g.key} id={`day-${g.key}`} title={g.title} items={g.items} on={(item) => hasLine(body, item)} toggle={(item) => setBody((b) => toggleLine(b, item))} />
          ))}
        </div>
      )}

      <textarea
        id="rep-body"
        name="body"
        required
        minLength={2}
        maxLength={2000}
        rows={5}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        aria-label={labels.entry}
        className={`${inputCls} text-base leading-7`}
      />

      <div className="grid gap-2">
        <label htmlFor="rep-issues" className="block text-xs font-semibold text-ink-soft">
          {labels.issues}
          <span className="ms-1 font-normal text-faint">({labels.optional})</span>
        </label>
        <Chips id="day-issues" title="" items={issueIdeas} on={(item) => hasLine(issues, item)} toggle={(item) => setIssues((b) => toggleLine(b, item))} />
        <textarea id="rep-issues" name="issues" maxLength={1000} rows={2} value={issues} onChange={(e) => setIssues(e.target.value)} className={`${inputCls} text-base leading-7`} />
        <span className="block text-xs leading-5 text-faint">{labels.issuesHint}</span>
      </div>
    </>
  )
}

function Chips({ id, title, items, on, toggle }: { id: string; title: string; items: string[]; on: (item: string) => boolean; toggle: (item: string) => void }) {
  return (
    <div id={id}>
      {title && <h3 className="mb-1.5 text-xs font-bold text-brand">{title}</h3>}
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const pressed = on(item)
          return (
            <button
              key={item}
              type="button"
              aria-pressed={pressed}
              onClick={() => toggle(item)}
              className={`inline-flex min-h-11 max-w-full items-center rounded-3xl border px-4 py-2 text-start text-sm leading-6 font-medium transition focus-visible:ring-2 focus-visible:ring-brand ${pressed ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}
            >
              {item}
            </button>
          )
        })}
      </div>
    </div>
  )
}
