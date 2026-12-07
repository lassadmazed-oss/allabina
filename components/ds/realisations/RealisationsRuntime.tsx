'use client'

import { useEffect } from 'react'
import { closeGallery, openGallery } from '@/components/ds/gallery/gallery'

/** صورة في العارض: [المعرّف، «25/11»، «25/11/2026»، تعليق] */
export type StoryPhotoRef = [string, string, string, string]

/**
 * realisations.js متاع التصميم (07/12/2026): أيّ `[data-photo="n"]` في بطاقة قصّة يحلّ الصورة n متاعها في العارض
 * المشترك، بفرز بالأيّام، والسكّان يطير للخانة اللي تورّيها. الصور تجي من القاعدة (كلّ بطاقة وقائمتها).
 */
export default function RealisationsRuntime({ stories, fr }: { stories: { title: string; photos: StoryPhotoRef[] }[]; fr: boolean }) {
  useEffect(() => {
    const ac = new AbortController()
    const url = (id: string, w: number) => `/api/files/site/${id}?w=${w}`
    document.addEventListener(
      'click',
      (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('.ds-c-realisations [data-rs] [data-photo]')
        if (!b) return
        const card = b.closest<HTMLElement>('[data-rs]')
        const story = card ? stories[Number(card.dataset.rs)] : undefined
        if (!card || !story || !story.photos.length) return
        e.preventDefault()
        const N = story.photos.length
        openGallery({
          items: story.photos.map(([id, dm, full, cap], i) => ({
            src: url(id, 1280),
            thumb: url(id, 320),
            cap: cap ? `${full} · ${cap}` : full,
            group: dm,
            alt: fr ? `Photo ${i + 1} sur ${N}, ${dm}` : `صورة ${i + 1} من ${N}، ${dm}`,
          })),
          index: Number(b.dataset.photo) || 0,
          title: story.title,
          opener: b,
          // السكّان يطير للخانة اللي فيها الصورة، كان موجودة
          tile: (i) => card.querySelector(`.rs-tile[data-photo="${i}"]`),
        })
      },
      { signal: ac.signal },
    )
    return () => {
      ac.abort()
      closeGallery()
    }
  }, [stories, fr])
  return null
}
