import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WIZARD_MEMORY_DAYS, forgetWizard, readWizard, writeWizard } from '@/lib/ds/wizard-memory'

/** ذاكرة المعالجين (lib/ds/wizard-memory.ts): تقعد كي تتسكّر الصفحة، وتتنسى بعد 30 يوم */

class MemoryStorage {
  private map = new Map<string, string>()
  getItem(k: string) {
    return this.map.has(k) ? (this.map.get(k) as string) : null
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v))
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
}

const g = globalThis as unknown as { localStorage?: MemoryStorage; sessionStorage?: MemoryStorage }

describe('ذاكرة «ابدأ مشروعك» في المتصفّح', () => {
  beforeEach(() => {
    g.localStorage = new MemoryStorage()
    g.sessionStorage = new MemoryStorage()
  })
  afterEach(() => {
    delete g.localStorage
    delete g.sessionStorage
  })

  it('تكتب وتقرا نفس الأجوبة', () => {
    writeWizard('alb-sim-construction', { step: 2, hs: { area: 180 } }, 1000)
    expect(readWizard('alb-sim-construction', 2000)).toEqual({ step: 2, hs: { area: 180 } })
  })

  it('بعد 30 يوم تتنسى (وتتمسح)', () => {
    const day = 24 * 60 * 60 * 1000
    writeWizard('k', { a: 1 }, 0)
    expect(readWizard('k', WIZARD_MEMORY_DAYS * day)).toEqual({ a: 1 })
    expect(readWizard('k', WIZARD_MEMORY_DAYS * day + 1)).toBeNull()
    expect(g.localStorage?.getItem('k')).toBeNull()
  })

  it('القديم (sessionStorage بلا وقت) ولّا المكسور ما يتقراش، و«من جديد» يمسح الزوز', () => {
    g.localStorage?.setItem('old', JSON.stringify({ step: 1 }))
    expect(readWizard('old')).toBeNull()
    g.localStorage?.setItem('bad', '{')
    expect(readWizard('bad')).toBeNull()
    writeWizard('k', { a: 1 })
    g.sessionStorage?.setItem('k', 'x')
    forgetWizard('k')
    expect(g.localStorage?.getItem('k')).toBeNull()
    expect(g.sessionStorage?.getItem('k')).toBeNull()
  })

  it('بلا ذاكرة (المتصفّح الخاصّ): تسكت', () => {
    delete g.localStorage
    expect(() => writeWizard('k', 1)).not.toThrow()
    expect(readWizard('k')).toBeNull()
    expect(() => forgetWizard('k')).not.toThrow()
  })
})
