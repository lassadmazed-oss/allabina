import type { RequestChoices } from '@/lib/finishes'
import type { Dict } from '@/lib/i18n'

/**
 * What the one finishes button of a request says (owner 09/12/2026, point 2: components/espaces/client/FinishesButton.tsx):
 * nothing yet → «اختار حاجاتك», pieces in his cart → «بدّل اختياراتك», sent to the team → «شوف اختياراتك».
 */
export function finishesAction(set: RequestChoices | null, fin: Dict['v4espaces']['cx']['fin']): string {
  if (set?.status === 'sent') return fin.seeMine
  return set && set.pieces > 0 ? fin.changeMine : fin.pickMine
}
