// «المنزل الاقتصادي السريع» — design system v2 tokens for the drawings and spec tables (agent 2, 14/12).
// Server-safe (no 'use client'): server components import these values directly.
// Source: docs/maison-eco/DESIGN-SYSTEM.md §2.
import type { CSSProperties } from 'react'

export type PlanLocale = 'ar' | 'fr'
export type PlanVariant = 'stage' | 'inline'

export const T = {
  ink: '#0A0A0B',
  ink2: '#27272A',
  muted: '#71717A',
  faint: '#A1A1AA',
  line: '#E4E4E7',
  line2: '#F0F0F1',
  bg: '#FFFFFF',
  bg2: '#F6F6F7',
  /** v3: the drawing's light paper, shown as a sheet on the dark stage. */
  paper: '#F4F4F5',
  accent: '#F6C324',
} as const

export const NUM: CSSProperties = { fontVariantNumeric: 'tabular-nums' }
