'use client'

import { useParams } from 'next/navigation'

/** «الصفحة تتحمّل» لقارئ الشاشة، بلغة الصفحة (loading.tsx ما ياخوش params: نقراوها هنا) — components/PageSkeleton.tsx */
export default function SkeletonLabel() {
  const fr = useParams<{ locale?: string }>()?.locale === 'fr'
  return (
    <p className="sr-only" role="status">
      {fr ? 'Chargement de la page…' : 'الصفحة تتحمّل…'}
    </p>
  )
}
