/**
 * A read a page starts BEFORE its session check (speed, 11/12/2026, «routing is super slow»): the page's reads that need
 * no session (no rights, no viewer, nothing written) start together with `requireStaff(...)` instead of one round trip
 * after it. If the check refuses (redirect, not found), nobody awaits the read, so it must never reject unseen: the
 * rejection stays on the returned promise for whoever awaits it, and is ignored otherwise.
 */
export function started<T>(read: Promise<T>): Promise<T> {
  read.catch(() => {})
  return read
}
