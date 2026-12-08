import SkeletonHeader from '@/components/SkeletonHeader'
import SkeletonLabel from '@/components/SkeletonLabel'
import '@/styles/v4/page-skeleton.css'

/**
 * هيكل الصفحة العمومية وقت تتحمّل (صاحب المشروع 08/12/2026: «routing is super super slow»): كي تضغط، الصفحة القديمة
 * تمشي فوراً وفي بلاصتها شكل الصفحة الجاية: الرأس الحقيقي (SkeletonHeader، بلا معطيات)، وتحتو كتل كريمية — الواجهة
 * والبدن (شبكة، صفحة شريك، مقال، جدول، باكات).
 * بلا معطيات وبلا await (loading.tsx في دوسي كلّ صفحة، تحت تخطيط [locale]): يتبعث مع الضغطة. الكتل تطلع بعد 80 جزء من
 * الثانية (الصفحة اللي تجي فوراً ما تبرقش)، ولمعتها تقف لمن طلب بلا حركة. styles/v4/page-skeleton.css.
 */
export type SkeletonKind = 'grid' | 'detail' | 'article' | 'table' | 'packs'

const Lines = ({ n, cls = '' }: { n: number; cls?: string }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <i key={i} className={`sk-line${cls}${i === n - 1 ? ' sk-short' : ''}`} />
    ))}
  </>
)

function Body({ kind }: { kind: SkeletonKind }) {
  switch (kind) {
    case 'grid':
      return (
        <>
          <div className="sk-chips">
            {Array.from({ length: 5 }, (_, i) => (
              <i key={i} className="sk-chip" />
            ))}
          </div>
          <div className="sk-grid">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="sk-card">
                <i className="sk-ph" />
                <Lines n={2} />
              </div>
            ))}
          </div>
        </>
      )
    case 'detail':
      return (
        <div className="sk-detail">
          <i className="sk-cover" />
          <div className="sk-cols">
            <div className="sk-text">
              <Lines n={6} />
            </div>
            <div className="sk-side">
              <Lines n={3} />
              <i className="sk-btn" />
            </div>
          </div>
        </div>
      )
    case 'article':
      return (
        <div className="sk-article">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="sk-row">
              <div className="sk-text">
                <i className="sk-line sk-head-line" />
                <Lines n={4} />
              </div>
              <i className="sk-media" />
            </div>
          ))}
        </div>
      )
    case 'table':
      return (
        <div className="sk-table">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="sk-tr">
              <i className="sk-dot" />
              <i className="sk-line" />
              <i className="sk-num" />
            </div>
          ))}
        </div>
      )
    case 'packs':
      return (
        <div className="sk-packs">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={`sk-pack${i === 1 ? ' sk-pack--mid' : ''}`}>
              <i className="sk-line sk-head-line" />
              <i className="sk-price" />
              <Lines n={5} />
              <i className="sk-btn" />
            </div>
          ))}
        </div>
      )
  }
}

export default function PageSkeleton({ kind }: { kind: SkeletonKind }) {
  return (
    <div className={`sk sk--${kind}`} aria-busy="true">
      <SkeletonLabel />
      {/* the real header, drawn without data (08/12/2026: the blank pill read like a broken header) */}
      <SkeletonHeader />
      <div className="sk-hero" aria-hidden="true">
        <div className="sk-wrap">
          <i className="sk-line sk-kicker" />
          <i className="sk-line sk-title" />
          <i className="sk-line sk-title sk-short" />
          <i className="sk-line sk-lead" />
        </div>
      </div>
      <div className="sk-wrap sk-body" aria-hidden="true">
        <Body kind={kind} />
      </div>
    </div>
  )
}
