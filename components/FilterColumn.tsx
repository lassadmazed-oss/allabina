'use client'

import { useId, useState } from 'react'

/**
 * عمود الترشيح في الكاتالوج وفي دليل الشركاء — مرّة وحدة في الصفحة (السرعة 11، 04/12/2026).
 *
 * قبل كان يترسم مرّتين: عمود للحاسوب، ونسخة ثانية تحت زرّ «الأصناف والترشيح» للهاتف (`<details>`). في «الشركاء»
 * كلّ نسخة قرابة 500 عنصر (54 مهنة بإيكوناتها والولايات)، يعني ربع الصفحة نسخة ما تبانش، والتليفون يقراها
 * ويحلّها في كلّ تنقّل. توّا: نفس العمود، في الحاسوب ظاهر ديما، وفي الهاتف مسكّر تحت الزرّ ويتحلّ بيه.
 *
 * `summary`: ما يتكتب في الزرّ (الإيكونة، «الأصناف والترشيح»، وعدد الترشيح الجاري) — يترسم في الخادم.
 */
export default function FilterColumn({ id, summary, children }: { id: string; summary: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const body = useId()
  return (
    <aside id={id} className="rounded-2xl border border-line bg-surface lg:sticky lg:top-20">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={body}
        onClick={() => setOpen((x) => !x)}
        className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-4 py-3 text-start text-sm font-bold text-brand lg:hidden"
      >
        {summary}
      </button>
      <div id={body} className={`p-3.5 max-lg:border-t max-lg:border-line ${open ? '' : 'max-lg:hidden'}`}>
        {children}
      </div>
    </aside>
  )
}
