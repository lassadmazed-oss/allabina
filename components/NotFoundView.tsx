'use client'

import dynamic from 'next/dynamic'
import type { NotFoundTexts } from '@/components/NotFoundDs'

export type { NotFoundTexts }

/**
 * «ما لقيناهاش» خفيفة: Next يحضّر حدود not-found مع كلّ صفحة تحت [locale] (الفضاءات والإدارة زادة)، فكلّ ما
 * تستوردو هذي الورقة يتحمّل في كلّ صفحة. CSS التصميم (144 KB) والشريحة (32 KB) في NotFoundDs، ويتحمّلو كي الصفحة
 * فعلاً ما تتلقاش (07/12/2026: قبل هذا كانو يتحمّلو حتّى في فضاء الحريف).
 */
const NotFoundDs = dynamic(() => import('@/components/NotFoundDs'))

export default function NotFoundView({ texts }: { texts: { ar: NotFoundTexts; fr: NotFoundTexts } }) {
  return <NotFoundDs texts={texts} />
}
