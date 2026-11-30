import { convertTax } from '@/lib/calc'

/** المبلغ بالأساس الآخر: دون أداء ← بالأداء، ولّا العكس، بنسبة الأداء المعطاة، للملّيم (components/OtherTax.tsx) */
export const otherTax = (amount: number, mode: 'ht' | 'ttc', vatRate: number): number =>
  mode === 'ht' ? convertTax(amount, 'HT', 'TTC', vatRate) : convertTax(amount, 'TTC', 'HT', vatRate)
