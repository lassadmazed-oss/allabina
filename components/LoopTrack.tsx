'use client'

import { Children, Fragment, cloneElement, isValidElement, useEffect, useState } from 'react'

/**
 * سطر البطاقات اللي يدور (واجهة الشركاء، النماذج، الشريط الإشهاري — «.banner-track» في app/globals.css).
 *
 * الدوران يلزمو القائمة مرّتين: يمشي نصّ العرض ويرجع للبداية بلا ما يبان. قبل (حتّى 03/12/2026) النسخة الثانية
 * كانت تتكتب في الصفحة وفي معطياتها: الصفحة الأولى فيها واجهة الشركاء مرّتين (تليفون وحاسوب) والنماذج، فكانت
 * قرابة ثلث الصفحة نسخ (650 كيلو). السرعة 7: الخادم يبعث القائمة مرّة، والمتصفّح يزيد النسخة الثانية كي تتحلّ
 * الصفحة، وساعتها يبدا الدوران.
 *
 * النسخة الثانية `inert` و`aria-hidden`: ما تتقراش، ما يوصللهاش Tab ولا ضغطة لوحة المفاتيح، كيما كانت.
 */
export default function LoopTrack({ className, style, children }: { className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const [copy, setCopy] = useState(false)
  useEffect(() => setCopy(true), [])
  // يبدا يدور كي تكون النسخة الثانية في بلاصتها: قبلها نصّ العرض = نصّ الطول، والبطاقات تنطّ كي تتزاد
  return (
    <ul className={className} style={copy ? style : { ...style, animationName: 'none' }}>
      <Fragment key="a">{children}</Fragment>
      {copy && (
        <Fragment key="b">
          {Children.map(children, (child) =>
            isValidElement<Record<string, unknown>>(child) ? cloneElement(child, { 'aria-hidden': true, inert: true }) : child,
          )}
        </Fragment>
      )}
    </ul>
  )
}
