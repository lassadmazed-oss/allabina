// Mock «send» of «المنزل الاقتصادي السريع» (13/12/2026): until the request goes to the database, it is kept on the
// visitor's own phone only (this browser), so the reference survives a reload and the form fills itself next time.
// Nothing leaves the device. One key, the last 20 requests.

const KEY = 'maison-eco.requests'

export type KeptRequest = {
  ref: string
  at: string
  size: number
  design: string
  plan: string
  /** house + pool estimate (midpoint), after the plan */
  total: number
  /** the pool, as in the link (poolToParam: «4x8-p-h»), when one was asked */
  pool?: string
  name: string
  phone: string
}

function readAll(): KeptRequest[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? (list as KeptRequest[]) : []
  } catch {
    return []
  }
}

export function keepRequest(request: KeptRequest): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...readAll(), request].slice(-20)))
  } catch {
    // private mode / storage full: the confirmation still shows its reference
  }
}

export function lastContact(): Pick<KeptRequest, 'name' | 'phone'> | null {
  const list = readAll()
  return list.length ? { name: list[list.length - 1].name, phone: list[list.length - 1].phone } : null
}
