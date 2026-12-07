# Back-office de la direction — « استوديو التصميم » A1–A7 (07/12/2026)

Branche `feature/espaces-admin`. Source : `public/pitch/design-proposal.html` (objets `code: 'A1'` … `'A7'`, non versionné).
Règle du propriétaire : « l'organisation, les fonctions et comment ça marche », pas seulement le dessin. On a réorganisé
l'existant ; rien n'est refait de zéro, aucun calcul de devis ni d'estimation n'a changé.

## Les cinq portes

`lib/admin-doors.ts` : اليوم · الحرفاء والديفي · الورشات · الشركاء والعرض · المالية والباقات (packs, publicité et équipe
sous la finance). La porte « outils » disparaît : les pages rares sont repliées par porte (`DOOR_MORE`) sous « أدوات أخرى »
→ `/admin/outils?door=…` (« كلّ الصفحات », regroupées par porte). Sur téléphone, la barre des portes prend des noms courts
(`doorsShort`). Le badge de « اليوم » = somme des autres portes.

## Écrans

| Code | Écran | Ce qu'il fait |
| --- | --- | --- |
| A1 | `/admin` | Phrase « الخطوة الجاية اليوم » selon le rôle (`adminRoleOf` : direction · commercial · chef de chantier) ; 3 compteurs (dossiers en attente de devis · chantiers en cours · partenaires à suivre) ; tableau du jour, une ligne = un bouton, avec la paie du samedi (`/chantiers/<id>/khlas`) et les partenaires à relancer (`/prospection/<ref>/pack`). |
| A2 | `/admin/prospection/<ref>` + `/pack` | Barre 5 étapes (étape · offre de pack · contacts · invitation · activation, `pitchSteps`) ; un bouton : présentation `/presentations/<deck>(-ar).html` + PDF `/pitch/allabina-<deck>-<locale>.pdf` + lien `wa.me` prêt (rien n'est envoyé) ; écran « عرض الباك والإشهار » avec les prix réels (packs, `ad_spaces`) et le pack proposé enregistré (`offerPackAction`, audit). |
| A3 | `/admin/projets/<id>` (+ `/admin/demandes/<id>`) | Barre du dossier (طلب جديد ← دراسة ومتري ← ديفي جاهز ← عرض مرسَل ← ورشة) ; carte résumé client : choix du catalogue, total HT / TVA / TTC / marge lus de la version existante (`versionTotals`) ; un bouton doré « ولّد العرض وابعث للحريف » / « حوّله لورشة ». |
| A4 | `/admin/chantiers/<id>` + `/tasleem` | 3 cartes (الفرقة والخلاص · تصاور وقصّة الورشة · الاحتياجات والمهام) ; barre des étapes lue de `project_phases` (x / n, n jamais écrit à la main — 20 aujourd'hui) ; carte « تقرير الجمعة » → `/tache/rapport?chantier=<id>` + dernier rapport validé ; « محضر التسليم » à la dernière étape (nouvelle table `site_handovers`, une fois par projet, imprimable). |
| A5 | `/chantiers/<id>/khlas · /kashf · /ahda` | Un seul sélecteur (خلاص الفرقة · كشف الشاف · العهدة, `ChefTabs`) ; alerte rouge si la caisse < paie du samedi (`payShortfall`) avec bouton qui pré-remplit le manque (demande du chef, ou « اعطي عهدة » du bureau) ; cartes ouvriers sur téléphone : « باقي » / « ✓ خالص », jours × tarif, acompte, gros boutons « + أكونت » et « خلّص الباقي », « شوف كشف العامل ». |
| A6 | `/chantiers/<id>/histoire` | Barre 3 étapes (التصاور والفيديو ← المعطيات والعنوان ← النشر) ; pour le responsable de publication, carte de l'histoire en haut (photos choisies + « زيد صورة / فيديو », contrôle qualité, bouton doré) ; pour le photographe, écran léger (envoi en un geste, réglages verrouillés repliés). Contrôle qualité : l'obligatoire = la condition de publication existante (`storyReady`), le conseillé ne bloque pas. |
| A7 | `/admin/finances` + `/admin/utilisateurs#roles-matrix` | Indicateurs : factures de packs à encaisser · dépenses des chantiers du mois · revenus du mois · publicité en ligne ; un seul tableau packs + espaces bannière + équipe, prix de la base (en lettres), comparaison avec les prix des présentations imprimées (`DECK_PRICES`) ; matrice lecture seule rôle × service (✓ · ◐ · —). |

## Base de données

`supabase/migrations/20270403090000_admin_espaces.sql` (additive, idempotente, appliquée en local seulement) :
`partner_prospects.offered_pack / offered_at / offered_by` et la table `site_handovers` (RLS activée, service role seul).

## Fichiers nouveaux

`lib/esp-admin.ts` (fonctions pures), `lib/esp-admin-queries.ts` (lectures serveur), `lib/actions/esp-admin.ts`
(`offerPackAction`, `saveHandoverAction`), `lib/i18n/esp-admin.ts` (AR + FR), `components/EspAdminParts.tsx`
(StepBar, NextBanner, Kpi, Tag, TabLinks, ChefTabs), `app/[locale]/admin/prospection/[ref]/pack/page.tsx`,
`app/[locale]/admin/chantiers/[id]/tasleem/page.tsx`, `tests/espaces-admin.test.ts`.

## Fichiers partagés touchés

`components/AdminDoors.tsx` (portes, noms courts), `components/ProjectFile.tsx` (prop `goLabels`),
`components/QuickWorkerMove.tsx` (prop `wide`), `app/[locale]/admin/layout.tsx` (commentaire),
`app/[locale]/admin/journal/page.tsx` (libellés d'audit de `espAdmin().journal` fusionnés),
`app/[locale]/admin/projets/[id]/ahda/page.tsx` (montant pré-rempli par `?montant=`). Pas de changement dans
`components/ui.tsx`, `components/Shell.tsx`, `app/globals.css`, `docs/PLAN.md`, `lib/i18n/ar.ts`, `lib/i18n/fr.ts`.

## Tests anciens mis à jour (changement voulu par la proposition)

- `tests/admin-v3.test.ts` : portes (matériaux → dossiers, page inconnue → finance, `DOOR_MORE` au lieu de `TOOL_GROUPS`).
- `tests/admin-split.test.ts` : plus de `today-numbers` ; `today-kpis` avant `today-list`.
- `tests/mashrou3-maqboul.test.ts` : le compteur des dossiers vient de `lib/today-queue.ts`.
- `tests/dossier-projet.test.ts` : `ProjectFileHead` reçoit `goLabels`.
- `tests/kashf-chef.test.ts` : le lien d'en-tête « كشف حسابي » devient un onglet du sélecteur unique.
- `tests/format-i18n.test.ts` : les libellés d'audit incluent ceux de `lib/i18n/esp-admin.ts` (`site.handover`).
- `tests/rbac.test.ts` : deux lignes au tableau des actions (`offerPackAction` → `suppliers.followup`,
  `saveHandoverAction` → `sites.work`).

## Mise en page

Les barres défilantes (`StepBar`, `TabLinks`, tableau de la matrice) sont `relative` : sinon les textes `sr-only`
(positionnés en absolu) sortent du conteneur et élargissent la page sur téléphone (630 px au lieu de 375).

## Reste à faire / à décider
- Le commercial de démo n'a pas `suppliers.followup` : il voit l'écran du pack en lecture seule (le directeur peut
  lui donner ce droit sur sa fiche).
- Aucun projet local n'est en statut `active` : « ورشات في التنفيذ » affiche 0 et le chef de chantier n'a pas de
  ligne « rapport du jour » sur « اليوم » (comportement attendu avec ces données).

- Prix des espaces bannière : `ad_spaces.monthly_price` = 0 → « اتّصل بنا » partout ; à fixer par le propriétaire.
- `pack_settings.annual_discount_rate` = 0 en local : la règle « بالعام −x % » n'apparaît que s'il la règle.
- Les revenus du mois ne comptent que les factures de packs payées (les bannières sont vendues dans les packs ; pas de
  facture publicitaire séparée aujourd'hui).
