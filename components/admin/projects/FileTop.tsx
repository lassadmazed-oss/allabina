import Link from 'next/link'
import { Ic3d } from '@/components/admin/kit'
import { daysSince, sinceLabel } from '@/components/admin/today/lines'
import { displayPhone } from '@/lib/citizens'
import { formatDate } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import type { ProjectClient } from '@/lib/project-queries'
import { contactLinks, type StoryItem } from './story'

/**
 * The top of one file (order F, owner 07/12/2026; rule F6.2): the photo with the name, who it is for (call · WhatsApp),
 * then (in the page) the 7 bars and the next step, then «شنوّة صار». Everything else is under «كلّ التفاصيل».
 */

/**
 * the photo with the name and one short line; `more` = the rare actions (a sheet button). No back button here: the shell
 * has one (the top bar on a phone, the path line on a computer), a second one was one button too many.
 */
export function FileHero({
  photo,
  name,
  sub,
  more,
}: {
  photo: { src: string; srcSet?: string; sizes?: string; alt: string }
  name: string
  sub: string
  more?: React.ReactNode
}) {
  return (
    <header className="ak-hero">
      {/* eslint-disable-next-line @next/next/no-img-element -- storage photo sized by /api/files, or a design photo */}
      <img src={photo.src} srcSet={photo.srcSet} sizes={photo.sizes ?? '(min-width: 1024px) 60vw, 100vw'} alt={photo.alt} fetchPriority="high" decoding="async" width={800} height={450} />
      {more ? <span className="ak-hero-more">{more}</span> : null}
      <div className="ak-hero-ttl">
        <h1>{name}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
    </header>
  )
}

/** who the file is for: the initial, the name and number, and two round buttons (call, WhatsApp); `href` = the client's page */
export function FileWho({ client, t, href }: { client: Pick<ProjectClient, 'name' | 'phone'> | null; t: Dict; href?: string }) {
  const w = t.v4admin.file
  if (!client) return null
  const links = contactLinks(client.phone)
  return (
    <section id="file-who" className="ak-who" aria-label={t.projects.cardClient}>
      <span className="ak-who-av" aria-hidden="true">
        {[...client.name.trim()][0] ?? '·'}
      </span>
      <span className="ak-who-txt">
        {href ? (
          <Link href={href} id="file-client">
            <b>{client.name}</b>
          </Link>
        ) : (
          <b>{client.name}</b>
        )}
        {client.phone ? (
          <bdi className="num" dir="ltr">
            {displayPhone(client.phone)}
          </bdi>
        ) : null}
      </span>
      {links ? (
        <>
          <a href={links.tel} className="ak-who-btn" id="file-call" aria-label={`${w.call} ${client.name}`}>
            <Ic3d name="phone" size={26} />
          </a>
          <a href={links.wa} className="ak-who-btn ak-who-btn--wa" id="file-whatsapp" target="_blank" rel="noopener noreferrer">
            {w.whatsapp}
          </a>
        </>
      ) : null}
    </section>
  )
}

/**
 * «شنوّة صار»: the last things that happened, newest first (today / yesterday / n days, then the date). A project line says
 * its `key` (file.story); a request line brings its own `text` (its status, its note…).
 */
export function FileStory({ items, today, t }: { items: readonly (StoryItem | { key: string; at: string; text: string })[]; today: string; t: Dict }) {
  const w = t.v4admin.file
  if (items.length === 0) return null
  return (
    <section id="file-story" className="ak-story" aria-labelledby="file-story-t">
      <h2 id="file-story-t">{w.storyTitle}</h2>
      <ol>
        {items.map((x, i) => {
          const days = daysSince(x.at, today)
          return (
            <li key={`${x.key}-${i}`} data-story={x.key}>
              <time dateTime={x.at.slice(0, 10)} className="num">
                {days !== null && days < 7 ? sinceLabel(days, t.v4admin.now) : formatDate(x.at)}
              </time>
              <span>{'text' in x ? x.text : w.story[x.key]}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
