import 'server-only'
import { after } from 'next/server'

/**
 * Work the person does not wait for (Saif 22/12/2026: «حتى في الوقت اللي نصادقوا على حاجة تقعدوا قيّد باش تتعدى»):
 * an e-mail that only confirms what is already saved leaves after the page has its answer. The decision itself, the
 * audit line and anything whose result is shown on the screen (a code, «الإيميل ما تبعثش») stay before the answer.
 */
export function afterAnswer(label: string, run: () => Promise<unknown>): void {
  after(() => run().catch((error) => console.error('after answer', label, error)))
}
