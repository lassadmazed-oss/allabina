import Link from 'next/link'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { photosLabel, typeIcon } from '@/components/ds/realisations/days'
import { homeStoriesDesktop, storyDuration, storyFloors, type HomeStoryCard, type HomeStoryStats } from '@/lib/ds/home-stories'
import { fileImage } from '@/lib/file-image'
import { formatNumber } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import '@/styles/ds/partners-home.css'
import '@/styles/ds-v4.css'
import '@/styles/v4/home-stories.css'

/** البطاقة: ثلاثة في السطر في الحاسوب (حاوية 1240)، وفي التليفون سطر يتسحب (82 في المية) */
const NIJAH_SIZES = '(min-width: 1000px) 400px, 82vw'

/**
 * «قصص النجاح» في الصفحة الأولى، تحت «شركاؤنا» (صاحب المشروع عبر المدير، 10/12/2026). الحضائر الحقيقية برك (القصص
 * المنشورة، lib/ds/home-stories.ts)؛ ما فمّا حتّى قصّة ← ما يبانش القسم.
 *   1. الرأس كيما «شركاؤنا»، و«كلّ القصص» ← /realisations.
 *   2. الأرقام الحقيقية (من قصّتين): القصص، التصاور، الولايات — تتحسب من 0 كي توصل للشاشة، بعرض ثابت.
 *   3. البطاقات: الغلاف، وكي تكون عندها برشا تصاور تتبدّل شوية بشوية (الغلاف ← أوّل نهار ← الوسط)؛ النوع، المدّة، الاسم،
 *      الولاية، المساحة، المستويات، وكم صورة. ثلاثة في السطر في الحاسوب، سطر يتسحب في التليفون. 1 ولّا 2 ← بطاقة
 *      «مشروعك يكون القصّة الجاية» معاهم.
 * الحركات: كلّ بطاقة تطلع كي توصلها هي للشاشة (data-animate على كلّ بطاقة)، التصويرة تكبر تحت الفأرة، والتبديل يوقف
 * لمن طلب «حركة أقلّ». transform وopacity برك (CLS 0)، بلا مكتبة.
 */
export default function HomeNijah({ locale, cards, stats }: { locale: Locale; cards: HomeStoryCard[]; stats: HomeStoryStats | null }) {
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const desktop = homeStoriesDesktop(cards.length)
  const m2 = L('م²', 'm²')
  const statRows = stats
    ? [
        { n: stats.stories, label: L('قصّة حضيرة منشورة', 'chantiers racontés') },
        { n: stats.area, label: L('م² مبنية', 'm² construits') },
        { n: stats.places, label: L('ولاية', stats.places > 1 ? 'gouvernorats' : 'gouvernorat') },
      ].filter((s) => s.n > 0)
    : []
  return (
    <section className="nj" id="nijah" aria-labelledby="nj-title">
      <div className="container">
        <div className="pn-head" data-animate>
          <div>
            <p className="pn-kicker" data-up>
              <span aria-hidden="true"></span>
              {L('من حضائرنا', 'Nos chantiers')}
            </p>
            <h2 id="nj-title" data-up style={v({ '--d': '.06s' })}>
              {L('قصص النجاح', 'Nos réussites')}
            </h2>
            <p className="pn-lead" data-up style={v({ '--d': '.12s' })}>
              {L('كلّ قصّة حضيرة حقيقية من اللَّبنة: من أوّل نهار حتّى المفتاح، بالتصاور.', 'Chaque histoire est un vrai chantier AL LABINA : du premier jour aux clés, en photos.')}
            </p>
          </div>
          <Link className="pn-all pn-all--solid" href={to('/realisations')} data-up style={v({ '--d': '.18s' })}>
            <span>{L('كلّ القصص', 'Toutes les réalisations')}</span>
            <span className="pn-all-ic" aria-hidden="true">
              <Ico id="arrow" className="i" />
            </span>
          </Link>
        </div>
        {statRows.length > 0 && (
          <ul className="nj-stats" data-animate>
            {statRows.map((s, i) => (
              <li key={s.label} data-up style={v({ '--d': `${i * 0.08}s` })}>
                <b className="num">
                  <span data-count={s.n} style={v({ '--nd': String(s.n).length })}>
                    {s.n}
                  </span>
                </b>
                <span>{s.label}</span>
              </li>
            ))}
          </ul>
        )}
        <ul className="nj-grid" id="nijah-cards">
          {cards.map((c, i) => {
            const facts = [c.place, c.area ? `${formatNumber(c.area)} ${m2}` : null, storyFloors(c.floors, locale)].filter(Boolean)
            return (
              <li key={c.slug} className={i >= desktop ? 'nj-more' : undefined} data-animate>
                <Link className="nj-card" href={to(`/realisations/${c.slug}`)} data-up style={v({ '--d': `${(i % 3) * 0.06}s` })}>
                  <span className={`nj-ph${c.photos.length > 1 ? ` nj-ph--${c.photos.length}` : ''}`} style={v({ '--cd': `${(i % 3) * 1.6}s` })}>
                    {c.photos.map((id, k) => (
                      // eslint-disable-next-line @next/next/no-img-element -- صور الحضيرة المنشورة من /api/files
                      <img
                        key={id}
                        className={k ? `nj-x nj-x${k}` : undefined}
                        {...fileImage(`/api/files/site/${id}`, 'card', NIJAH_SIZES)}
                        width={640}
                        height={427}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                    ))}
                    {c.typeName && (
                      <span className="nj-type">
                        <Ic3d name={typeIcon(c.typeName)} size={22} />
                        {c.typeName}
                      </span>
                    )}
                    {c.days > 0 && (
                      <span className="nj-time">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <circle cx="8" cy="8" r="6.2" />
                          <path d="M8 4.6V8l2.4 1.6" />
                        </svg>
                        {storyDuration(c.days, locale)}
                      </span>
                    )}
                  </span>
                  <span className="nj-body">
                    <b className="nj-name" dir="auto">
                      {c.title}
                    </b>
                    {facts.length > 0 && <span className="nj-facts">{facts.join(' · ')}</span>}
                    <span className="nj-foot">
                      <span className="nj-count">{photosLabel(c.count, locale)}</span>
                      <span className="nj-go">
                        {L('شوف القصّة', 'Voir l’histoire')}
                        <Ico id="arrow" className="i" />
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
          {cards.length < 3 && (
            <li data-animate>
              <Link className="nj-card nj-card--next" href={to('/commencer')} data-up style={v({ '--d': `${cards.length * 0.09}s` })}>
                <span className="nj-next-ic">
                  <Ic3d name="key-gold" size={72} />
                </span>
                <span className="nj-body">
                  <b className="nj-name">{L('مشروعك يكون القصّة الجاية', 'Votre projet, la prochaine histoire')}</b>
                  <span className="nj-facts">{L('ابدا مشروعك، ونصوّروه معاك نهار بنهار.', 'Lancez votre projet : on le photographie avec vous, jour après jour.')}</span>
                </span>
              </Link>
            </li>
          )}
        </ul>
      </div>
    </section>
  )
}
