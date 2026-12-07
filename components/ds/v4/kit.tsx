import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { ArrowGlyph } from '@/components/ds/b6/parts'
import { Ic3d } from '@/components/ds/light'
import { PHOTOS, photoFile, type PhotoName } from '@/components/ds/v4/photos'
import type { Locale } from '@/lib/i18n'

/**
 * لبنات V4 للصفحات اللي ما عندهاش توأم في التصميم (07/12/2026، «تبديل كامل، موش تعديل»): نفس لغة بطاقات المشاريع في
 * الصفحة الأولى (.pj-card: التصويرة، الظلّ الغامق تحت الكلام، الأيقونة ثلاثية الأبعاد في دائرة بيضاء، والسهم الأصفر)
 * لكن أصغر وأكثف: زوز في السطر في التليفون، أربعة في الحاسوب. الـCSS في styles/ds-v4.css.
 *
 * بلا شريحة الأيقونات (components/ds/light، b6/parts): تنجم تتستعمل في ملفّات المتصفّح زادة (ما لقيناهاش).
 */

/** تصويرة من public/ds/images: avif للي يقراه، webp للباقي، والعرض حسب `sizes` */
export function Photo({ name, sizes, alt = '', eager = false, className, style }: { name: PhotoName; sizes: string; alt?: string; eager?: boolean; className?: string; style?: CSSProperties }) {
  const p = PHOTOS[name]
  const set = (ext: 'webp' | 'avif') => p.widths.map((n) => `${photoFile(name, n, ext)} ${n}w`).join(', ')
  const last = p.widths[p.widths.length - 1]
  return (
    <picture>
      {p.avif && <source type="image/avif" srcSet={set('avif')} sizes={sizes} />}
      {/* eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم بنسخها، كيما هي */}
      <img
        className={className}
        style={style}
        src={photoFile(name, last, 'webp')}
        srcSet={set('webp')}
        sizes={sizes}
        alt={alt}
        width={p.w}
        height={p.h}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={eager ? 'high' : undefined}
      />
    </picture>
  )
}

/** `href` غايب: بطاقة للقراءة برك (بلا سهم) */
export type Tile = { href?: string; photo: PhotoName; icon: string; title: string; sub?: string; pos?: string; id?: string }

/** بطاقة بالتصويرة: البطاقة الكلّ رابط، الأيقونة فوق، العنوان والسطر تحت، والسهم في الدائرة الصفراء */
export function PhotoTile({ tile, sizes = '(min-width: 1100px) 300px, (min-width: 700px) 45vw, 50vw', eager = false }: { tile: Tile; sizes?: string; eager?: boolean }) {
  const inner = (
    <>
      <Photo name={tile.photo} sizes={sizes} eager={eager} className="v4-tile-img" style={tile.pos ? ({ '--pos': tile.pos } as CSSProperties) : undefined} />
      <span className="v4-tile-ic" aria-hidden="true">
        <Ic3d name={tile.icon} size={34} eager={eager} />
      </span>
      <span className="v4-tile-t">
        <b>{tile.title}</b>
        {tile.sub && <small>{tile.sub}</small>}
      </span>
    </>
  )
  if (!tile.href) {
    return (
      <div className="v4-tile v4-tile--still" id={tile.id}>
        {inner}
      </div>
    )
  }
  return (
    <Link className="v4-tile" href={tile.href} id={tile.id}>
      {inner}
      <span className="v4-tile-go" aria-hidden="true">
        <ArrowGlyph className="i" />
      </span>
    </Link>
  )
}

/** بطاقات للقراءة (بلا روابط): نفس الشبكة، في قائمة عادية */
export function TileList({ tiles, label }: { tiles: Tile[]; label: string }) {
  return (
    <div className="v4-tiles v4-tiles--4">
      <ul aria-label={label}>
        {tiles.map((tile) => (
          <li key={tile.title}>
            <PhotoTile tile={tile} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** شبكة البطاقات: زوز في السطر في التليفون، أربعة في الحاسوب (`cols={2}`: زوز ديما، في عمود ضيّق) */
export function TileGrid({ tiles, label, cols = 4, eager = false }: { tiles: Tile[]; label: string; cols?: 2 | 4; eager?: boolean }) {
  return (
    <nav className={`v4-tiles v4-tiles--${cols}`} aria-label={label}>
      <ul>
        {tiles.map((tile) => (
          <li key={tile.href ?? tile.title}>
            <PhotoTile tile={tile} eager={eager} sizes={cols === 2 ? '(min-width: 960px) 260px, 46vw' : undefined} />
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** الأبواب الأربعة اللي يدوّر عليها الزائر أكثر (ما لقيناهاش، ممنوع، السلّة الفارغة) */
export function doorTiles(locale: Locale, x: { start: string; startSub: string; models: string; modelsSub: string; catalogue: string; catalogueSub: string; partners: string; partnersSub: string }): Tile[] {
  return [
    { href: `/${locale}/commencer`, photo: 'proj-house', icon: 'house', title: x.start, sub: x.startSub },
    { href: `/${locale}/modeles`, photo: 'maison', icon: 'blueprint', title: x.models, sub: x.modelsSub, pos: '40% 50%' },
    { href: `/${locale}/choix`, photo: 'tile-interior', icon: 'sofa', title: x.catalogue, sub: x.catalogueSub },
    { href: `/${locale}/partenaires`, photo: 'chantier-3', icon: 'handshake', title: x.partners, sub: x.partnersSub },
  ]
}

/**
 * الواجهة الغامقة بالتصويرة (كيما الصفحة الأولى، تحت الرأس الشفّاف `overlay`): التصويرة على العرض الكلّ، ظلّ من جنب
 * الكلام، والمحتوى أبيض. `children`: الشريحة، العنوان، السطر، والزرّ الوحيد.
 */
export function PhotoHero({ photo, pos, labelledBy, className = '', children }: { photo: PhotoName; pos?: string; labelledBy: string; className?: string; children: ReactNode }) {
  return (
    <section className={`v4-hero ${className}`} aria-labelledby={labelledBy}>
      <div className="v4-hero-media" aria-hidden="true">
        <Photo name={photo} sizes="100vw" eager className="v4-hero-img" style={pos ? ({ '--pos': pos } as CSSProperties) : undefined} />
      </div>
      <div className="container v4-hero-in">{children}</div>
    </section>
  )
}

/** رأس قسم: العنوان والسطر تحتو */
export function SecHead({ id, title, sub }: { id: string; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="v4-sec-head">
      <h2 id={id}>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  )
}

/**
 * شاشة «باب»: صفحة وحدة بلا رأس (ما لقيناهاش، ممنوع). التصويرة على جنب في الحاسوب وفوق في التليفون، وعليها العلامة
 * الكبيرة (`mark`)؛ والمحتوى: العلامة الصغيرة، الشريحة، العنوان، سطر، زرّ رئيسي واحد (`actions`)، والأبواب.
 */
export function DoorScreen({
  id,
  photo,
  mark,
  brand,
  chip,
  title,
  lead,
  actions,
  more,
  top,
}: {
  id: string
  photo: PhotoName
  mark: ReactNode
  brand: ReactNode
  chip: ReactNode
  title: string
  lead: string
  actions: ReactNode
  more?: ReactNode
  top?: ReactNode
}) {
  return (
    <div className="ds">
      <div id={id} className="v4-door">
        {top}
        <main className="v4-door-in">
          <div className="v4-door-brand">{brand}</div>
          <p className="v4-chip">{chip}</p>
          <h1>{title}</h1>
          <p className="v4-door-lead">{lead}</p>
          <div className="v4-door-acts">{actions}</div>
          {more}
        </main>
        <div className="v4-door-media" aria-hidden="true">
          <Photo name={photo} sizes="(min-width: 960px) 48vw, 100vw" eager className="v4-door-img" />
          <div className="v4-door-mark">{mark}</div>
        </div>
      </div>
    </div>
  )
}
