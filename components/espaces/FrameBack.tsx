'use client'

import { usePathname } from 'next/navigation'
import BackArrow from '@/components/BackArrow'

/**
 * The frame's back arrow in the order F frame (`SpaceFrame lean`): not on a door's own page — a door's page is a
 * home, the doors are the way around — and on every page under it (an offer, a request, a mission), as before.
 */
export default function FrameBack({ label, homes, className }: { label: string; homes: string[]; className?: string }) {
  const path = usePathname()
  if (homes.some((h) => h.split(/[?#]/)[0] === path)) return null
  return <BackArrow label={label} signedIn className={className} />
}
