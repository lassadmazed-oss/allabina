'use client'

import { useEffect } from 'react'

/**
 * Turns one field off while another is on a given value, and empties it: «بلا مشروع (مصاريف عامّة)» has no lot,
 * so the lot list goes grey instead of taking a choice the server then drops (money walk, 09/12/2026).
 * A disabled field is not sent; the server already ignores it in that case.
 */
export default function OffWhen({ watch, value, target }: { watch: string; value: string; target: string }) {
  useEffect(() => {
    const source = document.getElementById(watch) as HTMLSelectElement | null
    const field = document.getElementById(target) as HTMLSelectElement | HTMLInputElement | null
    if (!source || !field) return
    const sync = () => {
      const off = source.value === value
      field.disabled = off
      if (off) field.value = ''
    }
    sync()
    source.addEventListener('change', sync)
    return () => source.removeEventListener('change', sync)
  }, [watch, value, target])
  return null
}
