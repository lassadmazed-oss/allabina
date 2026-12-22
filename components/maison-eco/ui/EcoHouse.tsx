'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState, type ComponentProps } from 'react'
import type MaisonEcoType from './MaisonEco'

const MaisonEco = dynamic(() => import('./MaisonEco'), { ssr: false })

/**
 * The houses are hidden for now (SHOW_HOUSES, Saif 22/12/2026). Two links still need a house's own window: the client who is
 * choosing his finishes for one (?choix=1) and the team's «شوف الدار» from a request (?step=plan). Nobody else loads it.
 */
export default function EcoHouse(props: Omit<ComponentProps<typeof MaisonEcoType>, 'windowOnly'>) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    setOn(!!p.get('d') && (p.get('choix') === '1' || p.get('step') === 'plan'))
  }, [])
  return on ? <MaisonEco {...props} windowOnly /> : null
}
