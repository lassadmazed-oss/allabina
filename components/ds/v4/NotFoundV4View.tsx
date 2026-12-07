'use client'

import dynamic from 'next/dynamic'
import type { NotFoundV4Texts } from '@/components/ds/v4/NotFoundV4'

export type { NotFoundV4Texts }

/**
 * «ما لقيناهاش» خفيفة: Next يحضّر حدود not-found مع كلّ صفحة تحت [locale] (الفضاءات والإدارة زادة)، فكلّ ما تستوردو
 * هذي الورقة يتحمّل في كلّ صفحة. الشاشة، الـCSS متاعها والشريحة في NotFoundV4، ويتحمّلو كي الصفحة فعلاً ما تتلقاش.
 */
const NotFoundV4 = dynamic(() => import('@/components/ds/v4/NotFoundV4'))

export default function NotFoundV4View({ texts }: { texts: { ar: NotFoundV4Texts; fr: NotFoundV4Texts } }) {
  return <NotFoundV4 texts={texts} />
}
