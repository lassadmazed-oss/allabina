# فضاء الفريق — المهام بالكعبة (T0 … T8)

Branche `feature/espaces-equipe` · 07/12/2026 · source : `public/pitch/design-proposal.html` (objets `T0` … `T8`, non versionné).

## L'idée

Le directeur possède toutes les tâches. Il donne n'importe laquelle des huit tâches à n'importe qui, sur tous les chantiers
ou sur certains, sans poste fixe. La personne ne voit que les écrans de ses tâches.

- Une tâche **ajoute** un écran et ses actions. Elle ne retire aucune permission, ne change aucun rôle, ne touche à aucune RLS.
- **Compte « tâches seulement »** = au moins une tâche et aucun droit d'équipe (`tasksOnly`, `lib/tache.ts`).
  `requireStaff` le renvoie vers `/tache` : toutes les pages `/admin` et toutes les actions qui passent par `requireStaff` lui
  sont fermées. Seules les actions de ses tâches (`requireTask` / `requireRapport`) l'acceptent.
- Le directeur (`users.manage`) a les huit tâches sur tous les chantiers, implicitement.
- Un compte qui a déjà l'administration garde tout et gagne en plus « مهامي » dans ses espaces.
- Un compte normal (citoyen, trouvé par téléphone) peut recevoir des tâches : il entre alors sur `/tache` (connexion sans
  `next`), et son espace client reste à lui.

## Où

| Code | Écran | Fichier |
|---|---|---|
| T0 | Carte de la personne, section `#taches` | `app/[locale]/admin/utilisateurs/[id]/page.tsx`, `components/tache/TaskPanel.tsx` |
| — | « مهامي » (une carte par tâche, redirection si une seule) | `app/[locale]/tache/page.tsx`, `layout.tsx` |
| T1 | Photos/vidéos terrain | `tache/photo` + `components/tache/FieldUpload.tsx` |
| T2 | Histoires et montage | `tache/histoires` |
| T3 | Commercial en 4 étapes | `tache/commercial` |
| T4 | Présence et paie du samedi | `tache/khlas` (`?ouvrier=…&ecran=avance|payer`) |
| T5 | Matériaux du chantier | `tache/besoins` |
| T6 | Rapport du vendredi | `tache/rapport` + `components/tache/WeeklyClient.tsx` sur `/citoyen/chantier` |
| T7 | Achats | `tache/achats` (`?besoin=…`, `&ecran=camion`) |
| T8 | Métré et devis | `tache/devis` (`?metre=…`) |

Modèle pur : `lib/tache.ts`. Accès : `lib/tache-access.ts`. Lectures : `lib/tache-queries.ts`. Actions :
`lib/actions/taches.ts`. Textes : `lib/i18n/esp-equipe.ts` (ar + fr). Tests : `tests/espaces-equipe.test.ts`.

## Base de données

Migration `supabase/migrations/20270404090000_taches_personne.sql` (additive, rejouable) :

- `user_tasks` (personne × tâche × chantier facultatif), RLS activée, aucun accès client.
- `site_needs` : `material_key`, `quantity`, `unit`, `material_id`, `order_id`, `transport_id`, `arrived_at`, `arrived_by`.
- `site_weekly_reports` (rapport du vendredi : semaine, étape, résumé, photos, statut `sent/validated/returned`).
- `success_stories` et `metres` : `submitted_at`, `submitted_by` (« envoyer au directeur »).

Les 20 étapes viennent de `getPhases()` (migration `20270405090000_marahil_20.sql`, autre branche) : rien n'est codé en dur.

## Chaînes

- **T5 → T7 → camion → T5** : la demande (matériau rapide, quantité, unité) arrive dans T7 ; « قارن وثبّت » compare les prix
  partenaires validés (le meilleur en or, la référence admin affichée sans être achetable) ; un clic crée le bon de commande
  (envoyé, comme « ابعث الطلبية ») ; « عيّن الكميون » crée un transport approuvé ; T5 voit « 🚚 في الطريق » puis « ✓ وصلت ».
  Une demande approuvée par l'ancien écran admin sans bon de commande peut aussi être commandée depuis T7 ; si elle n'a ni
  quantité ni unité, T7 les saisit avec le bon.
- **T1 → T2 / T6** : une photo envoyée arrive dans l'inbox de T2 (le chantier le plus récent s'ouvre par défaut) et dans
  le choix de photos du rapport T6, sans nouvel envoi.
- **T6 → client** : envoyé → validé par qui a `sites.validate` (ou publié tout de suite si l'auteur valide lui-même) →
  visible dans « حضيرتك » avec l'étape n/20 ; les étapes jusqu'à celle choisie passent à 100 % ; le client est notifié.

## Décisions

- T4 paie depuis la caisse de celui qui paie (`source = float`) ; la caisse et l'alerte « ينقص مال » viennent des écrans
  existants (`getFloats`) ; la demande de rallonge passe par `site_advance_requests`.
- T7 : offres = prix `fournisseur` validés d'un partenaire actif, même unité, en cours de validité.
- T8 : seulement les métrés autonomes en brouillon (sans devis ni version) ; coût = quantité × (main-d'œuvre + fourniture)
  de la bibliothèque ; aucun prix de vente ni marge ; le calcul du devis et de l'estimation n'est pas touché.
- WhatsApp seulement par lien `wa.me` ouvert sur le téléphone : la plateforme n'envoie rien. Aucun SMS ni e-mail.
- Journal : les actions `tache.*` (assign, feedback, video, story_save, story_send, weekly_send, weekly_validate,
  weekly_return, metre_*)
  et `prospect.pack_offer` s'affichent en code brut tant que leurs libellés ne sont pas dans `lib/i18n/ar.ts` / `fr.ts`
  (interdits à cette branche) — à ajouter à la fusion. Les autres réutilisent des actions existantes (`site.delivery`,
  `site.transport_approve`, `purchase.order_create`, `site.worker_pay`…).
- `components/TaskPresetPicker.tsx` supprimé (il retirait des droits) ; les anciennes clés `rights.taskPresets` et
  `tache.*` de ar/fr ne sont plus lues.

## Essai local (07/12/2026, port 3533, hôte `[::1]`)

Le directeur a donné T1+T5 (PRJ-0001), T3 et T7 au citoyen de démo (compte tâches seulement) et T4+T6 (PRJ-0001) au
chef de chantier de démo ; chacun ne voyait que ses cartes ; le citoyen était renvoyé de toutes les pages `/admin` et des
écrans des autres tâches. Chaînes jouées : T1 → T2/T6, T5 → T7 → camion → arrivé, T6 envoyé → validé → visible chez le
client avec sa photo, T3 (pack + visite), T4 (présence, paie), T8 (quantités, envoi). Tâches retirées à la fin
(`user_tasks` vide). Restent en base locale, marqués « تجربة محلّية » : BES-00004 et son bon de commande, le transport,
3 photos de test, JMA-00001/00002, une présence et une paie, la visite Carthage Cement, MET-00010 envoyé.
