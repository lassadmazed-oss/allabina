import type { PickTexts } from '@/components/ds/choix/PickToggle'
import { pick } from '@/components/ds/light'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * The words of «زيد لمشروعي» and of its small note: one set for the catalogue's cards and tray (choix-view.tsx) and
 * the article's page (ArticleAdd), which use the same button (PickToggle) since 09/12/2026.
 */
export function pickTextsOf(t: Dict, locale: Locale): PickTexts {
  const L = pick(locale)
  const err = t.err as Record<string, string>
  return {
    add: t.cat.add,
    inProject: t.cat.inProject,
    pendingPick: t.basket.pendingPick,
    added: L('زِدناها لمشروعك', 'Ajouté à votre projet'),
    removed: L('نحّيناها من مشروعك', 'Retiré de votre projet'),
    seeCart: L('شوف السلّة', 'Voir le panier'),
    generic: err.generic,
    errors: Object.fromEntries(['choice_client_only', 'not_found', 'article_gone', 'basket_full', 'project_missing'].map((code) => [code, err[code] ?? err.generic])),
  }
}
