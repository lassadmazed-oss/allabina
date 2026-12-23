'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** «توّا في الموقع» يتجدّد وحدو كلّ دقيقة، كي الصفحة ظاهرة برك */
export default function KeepFresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, seconds * 1000)
    return () => window.clearInterval(id)
  }, [router, seconds])
  return null
}
