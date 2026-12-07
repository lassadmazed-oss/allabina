import { Ai } from './Ai'

/**
 * Order F (owner, 07/12: "10 or 100 times easier"): the home shapes every space shares with the admin's proposal
 * (agent 3, docs/v4/3-admin-core.md, rule 9), so the client, the architect, the partner and the team read one product:
 * the house photo with its name, the 7 bars and «المرحلة n من 7», ONE dark «الخطوة الجاية» band with ONE gold button,
 * who is with me (call · WhatsApp), and «شنوّة صار». No paragraph anywhere: labels and numbers.
 */

export function HouseHero({ img, title, sub }: { img: string; title: string; sub?: string }) {
  return (
    <header className="es-hero">
      {/* eslint-disable-next-line @next/next/no-img-element -- the house photo: decorative, the title says it */}
      <img src={img} alt="" fetchPriority="high" />
      <div className="es-hero-ttl">
        <h1>{title}</h1>
        {sub ? <span className="num">{sub}</span> : null}
      </div>
    </header>
  )
}

/** the 7 stages as 7 bars, then «المرحلة n من 7 · name»: one measure, said once */
export function StageBars({ at, total = 7, label, name }: { at: number; total?: number; label: string; name: string }) {
  return (
    <div className="es-stagebar">
      <div className="es-dots" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i < at - 1 ? '' : i === at - 1 ? 'is-now' : 'is-next'} />
        ))}
      </div>
      <p className="es-stage">
        <b className="num">{label}</b> · {name}
      </p>
    </div>
  )
}

/** the one thing to do now: a dark band, its kicker, its words (≤ 6) and its ONE gold button */
export function NextBand({ kicker, text, action, id }: { kicker: string; text: React.ReactNode; action: React.ReactNode; id?: string }) {
  return (
    <section className="es-next" id={id}>
      <div className="min-w-0">
        <small>{kicker}</small>
        <b>{text}</b>
      </div>
      {action}
    </section>
  )
}

/** who is with me: a letter, the name · role, one short line, then call and WhatsApp */
export function WithMe({ name, role, line, tel, wa, waLabel, callLabel }: { name: string; role: string; line?: string; tel: string; wa: string; waLabel: string; callLabel: string }) {
  return (
    <div className="es-with">
      <span className="es-with-av" aria-hidden="true">
        {name.slice(0, 1)}
      </span>
      <span className="es-with-txt">
        <b>
          {name} · {role}
        </b>
        {line ? <span>{line}</span> : null}
      </span>
      <a href={tel} className="es-with-call" aria-label={callLabel}>
        <Ai name="phone" size={26} />
      </a>
      <a href={wa} className="es-with-wa">
        {waLabel}
      </a>
    </div>
  )
}

/** «شنوّة صار»: the last few things, newest first, one line each */
export function WhatHappened({ title, items, id }: { title: string; items: { at: string; text: string }[]; id?: string }) {
  return (
    <section className="es-feed" id={id}>
      <h2>{title}</h2>
      <ol>
        {items.map((x) => (
          <li key={`${x.at}-${x.text}`}>
            <time className="num">{x.at}</time>
            <span>{x.text}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
