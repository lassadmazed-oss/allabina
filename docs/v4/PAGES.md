# V4: every page, and what "done" means for each (manager, 07/12 evening)

This list comes from git (`app/[locale]/**/page.tsx` at the start of V4). **210 pages.** Every one of them is in someone's scope.
Copy your section into your log under `## Coverage` and keep it current. A page that is not in your Coverage table does not exist for the owner.

Status values (one per page, no others):
- `todo`: not looked at yet.
- `kept`: you opened it at 375 and 1366, compared it with its twin in the design folder, and it already meets the bar. Proof required, same as `done`.
- `wip`: being rebuilt.
- `done`: rebuilt **and** proven (see TRACKS.md, "The bar").
- `redirect`: now a thin redirect to a tab or sheet (say where).
- `blocked`: say by what, and what you did meanwhile.
- `unverified`: built, but not yet seen in the browser (for example: needs the local database). Never call this `done`.

Columns: `Route | Status | What changed (one line) | Proof (screenshot names, numbers)`.

## Agent 1, public pages: 51 pages

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/[...introuvable]` | todo | | |
| `/annuaire` | todo | | |
| `/application` | todo | | |
| `/architectes/f/[key]` | todo | | |
| `/architectes/filtre` | todo | | |
| `/architectes` | todo | | |
| `/brique-par-brique` | todo | | |
| `/choix/[ref]/devis` | todo | | |
| `/choix/[ref]/devis/suite` | todo | | |
| `/choix/[ref]` | todo | | |
| `/choix/f/[key]` | todo | | |
| `/choix/filtre` | todo | | |
| `/choix` | todo | | |
| `/commencer/f/[key]` | todo | | |
| `/commencer/filtre` | todo | | |
| `/commencer` | todo | | |
| `/comment-ca-marche` | todo | | |
| `/conditions` | todo | | |
| `/confidentialite` | todo | | |
| `/connexion` | todo | | |
| `/contact` | todo | | |
| `/etapes` | todo | | |
| `/financement` | todo | | |
| `/interdit` | todo | | |
| `/methodes/[code]` | todo | | |
| `/methodes` | todo | | |
| `/modeles/[slug]` | todo | | |
| `/modeles` | todo | | |
| `/modeles/s/[band]` | todo | | |
| `/offres` | todo | | |
| `/packs/m/[audience]` | todo | | |
| `/packs` | todo | | |
| `/ (home)` | todo | | |
| `/partenaires/[ref]` | todo | | |
| `/partenaires/f/[key]` | todo | | |
| `/partenaires/filtre` | todo | | |
| `/partenaires` | todo | | |
| `/presentation` | todo | | |
| `/prix` | todo | | |
| `/pro` | todo | | |
| `/professionnels` | todo | | |
| `/projet/[token]` | todo | | |
| `/projet` | todo | | |
| `/publicite` | todo | | |
| `/realisations/[slug]` | todo | | |
| `/realisations` | todo | | |
| `/simulateur/consultation` | todo | | |
| `/simulateur/imprimer` | todo | | |
| `/simulateur/k/[kind]` | todo | | |
| `/simulateur` | todo | | |
| `/simulateur/r/[key]` | todo | | |

## Agent 2, client / partner / team-task spaces: 50 pages

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/citoyen/(espace)/avis` | todo | | |
| `/citoyen/(espace)/chantier` | todo | | |
| `/citoyen/(espace)/demandes/[id]/chantier` | todo | | |
| `/citoyen/(espace)/demandes/[id]/complement` | todo | | |
| `/citoyen/(espace)/demandes/[id]/offre/[offre]` | todo | | |
| `/citoyen/(espace)/demandes/[id]` | todo | | |
| `/citoyen/(espace)/demandes/nouvelle` | todo | | |
| `/citoyen/(espace)/devis` | todo | | |
| `/citoyen/(espace)` | todo | | |
| `/citoyen/(espace)/profil` | todo | | |
| `/citoyen/(espace)/projet` | todo | | |
| `/citoyen/entrer/code` | todo | | |
| `/citoyen/entrer/email` | todo | | |
| `/citoyen/entrer` | todo | | |
| `/citoyen/inscription` | todo | | |
| `/citoyen/mot-de-passe` | todo | | |
| `/fournisseur/(portal)/abonnement/facture/[id]` | todo | | |
| `/fournisseur/(portal)/abonnement/kashf` | todo | | |
| `/fournisseur/(portal)/abonnement` | todo | | |
| `/fournisseur/(portal)/abonnement/proforma` | todo | | |
| `/fournisseur/(portal)/articles/[id]` | todo | | |
| `/fournisseur/(portal)/articles` | todo | | |
| `/fournisseur/(portal)/commandes/[id]` | todo | | |
| `/fournisseur/(portal)/commandes` | todo | | |
| `/fournisseur/(portal)/contacts` | todo | | |
| `/fournisseur/(portal)/demandes/[id]` | todo | | |
| `/fournisseur/(portal)/demandes` | todo | | |
| `/fournisseur/(portal)/entreprise` | todo | | |
| `/fournisseur/(portal)/missions/[ref]` | todo | | |
| `/fournisseur/(portal)/missions` | todo | | |
| `/fournisseur/(portal)/modeles/[id]` | todo | | |
| `/fournisseur/(portal)/modeles` | todo | | |
| `/fournisseur/(portal)` | todo | | |
| `/fournisseur/(portal)/parrainage` | todo | | |
| `/fournisseur/(portal)/portfolio` | todo | | |
| `/fournisseur/(portal)/produits` | todo | | |
| `/fournisseur/(portal)/projets` | todo | | |
| `/fournisseur/(portal)/vitrine` | todo | | |
| `/fournisseur/confirmer` | todo | | |
| `/fournisseur/inscription` | todo | | |
| `/fournisseur/inscription/verifier` | todo | | |
| `/tache/achats` | todo | | |
| `/tache/besoins` | todo | | |
| `/tache/commercial` | todo | | |
| `/tache/devis` | todo | | |
| `/tache/histoires` | todo | | |
| `/tache/khlas` | todo | | |
| `/tache` | todo | | |
| `/tache/photo` | todo | | |
| `/tache/rapport` | todo | | |

## Agent 3, admin frame + clients/projects/worksites: 52 pages

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/admin/chantiers/[id]/ahda` | todo | | |
| `/admin/chantiers/[id]/besoin/[need]` | todo | | |
| `/admin/chantiers/[id]/besoin` | todo | | |
| `/admin/chantiers/[id]/dossier` | todo | | |
| `/admin/chantiers/[id]/equipe` | todo | | |
| `/admin/chantiers/[id]/etapes` | todo | | |
| `/admin/chantiers/[id]/histoire` | todo | | |
| `/admin/chantiers/[id]/histoire/photos` | todo | | |
| `/admin/chantiers/[id]/histoire/video` | todo | | |
| `/admin/chantiers/[id]/kashf` | todo | | |
| `/admin/chantiers/[id]/khlas/[wid]` | todo | | |
| `/admin/chantiers/[id]/khlas` | todo | | |
| `/admin/chantiers/[id]` | todo | | |
| `/admin/chantiers/[id]/rapport/[date]` | todo | | |
| `/admin/chantiers/[id]/rapport/[date]/video` | todo | | |
| `/admin/chantiers/[id]/reception/[order]` | todo | | |
| `/admin/chantiers/[id]/taches/[task]` | todo | | |
| `/admin/chantiers/[id]/taches/nouvelle` | todo | | |
| `/admin/chantiers/[id]/transport/[transport]` | todo | | |
| `/admin/chantiers/[id]/transport` | todo | | |
| `/admin/chantiers` | todo | | |
| `/admin/citoyens/[id]/email` | todo | | |
| `/admin/citoyens/[id]` | todo | | |
| `/admin/citoyens/[id]/supprimer` | todo | | |
| `/admin/citoyens` | todo | | |
| `/admin/consultations/[id]` | todo | | |
| `/admin/consultations` | todo | | |
| `/admin/demandes/[id]` | todo | | |
| `/admin/demandes/[id]/supprimer` | todo | | |
| `/admin/demandes` | todo | | |
| `/admin/devis/[id]/imprimer` | todo | | |
| `/admin/devis/[id]/offre` | todo | | |
| `/admin/devis/[id]` | todo | | |
| `/admin/devis` | todo | | |
| `/admin/kashf` | todo | | |
| `/admin/metres/[id]/import` | todo | | |
| `/admin/metres/[id]/imprimer` | todo | | |
| `/admin/metres/[id]` | todo | | |
| `/admin/missions/[ref]` | todo | | |
| `/admin/missions` | todo | | |
| `/admin/montage/[id]` | todo | | |
| `/admin/montage` | todo | | |
| `/admin` | todo | | |
| `/admin/projets/[id]/ahda` | todo | | |
| `/admin/projets/[id]/budget/ahda/[rid]` | todo | | |
| `/admin/projets/[id]/budget` | todo | | |
| `/admin/projets/[id]/modifier` | todo | | |
| `/admin/projets/[id]` | todo | | |
| `/admin/projets/[id]/supprimer` | todo | | |
| `/admin/projets/nouveau` | todo | | |
| `/admin/projets` | todo | | |
| `/admin/suivi` | todo | | |

## Agent 4, admin partners/catalogue/money/settings: 57 pages

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/admin/abonnements` | todo | | |
| `/admin/achats/[id]` | todo | | |
| `/admin/achats` | todo | | |
| `/admin/candidatures` | todo | | |
| `/admin/categories` | todo | | |
| `/admin/choix` | todo | | |
| `/admin/commandes/[id]/imprimer` | todo | | |
| `/admin/commandes/[id]` | todo | | |
| `/admin/compte` | todo | | |
| `/admin/corbeille/[id]` | todo | | |
| `/admin/corbeille` | todo | | |
| `/admin/corbeille/projet/[id]` | todo | | |
| `/admin/depenses` | todo | | |
| `/admin/emails` | todo | | |
| `/admin/factures/[id]` | todo | | |
| `/admin/factures` | todo | | |
| `/admin/finances` | todo | | |
| `/admin/fournisseurs/[id]/email` | todo | | |
| `/admin/fournisseurs/[id]` | todo | | |
| `/admin/fournisseurs` | todo | | |
| `/admin/hasiba` | todo | | |
| `/admin/journal` | todo | | |
| `/admin/lbina` | todo | | |
| `/admin/lots` | todo | | |
| `/admin/materiaux/[id]` | todo | | |
| `/admin/materiaux/nouveau` | todo | | |
| `/admin/materiaux` | todo | | |
| `/admin/modeles/[id]` | todo | | |
| `/admin/modeles` | todo | | |
| `/admin/notifications` | todo | | |
| `/admin/offres/[id]` | todo | | |
| `/admin/offres` | todo | | |
| `/admin/outils` | todo | | |
| `/admin/packs/factures/[id]` | todo | | |
| `/admin/packs` | todo | | |
| `/admin/postes/nisab` | todo | | |
| `/admin/postes` | todo | | |
| `/admin/prestataires` | todo | | |
| `/admin/prix-marche/[id]` | todo | | |
| `/admin/prix-marche/nouveau` | todo | | |
| `/admin/prix-marche` | todo | | |
| `/admin/prix` | todo | | |
| `/admin/prospection/[ref]` | todo | | |
| `/admin/prospection/import` | todo | | |
| `/admin/prospection/ouverture` | todo | | |
| `/admin/prospection` | todo | | |
| `/admin/prospection/presentation` | todo | | |
| `/admin/prospection/rapport` | todo | | |
| `/admin/publications` | todo | | |
| `/admin/publicite` | todo | | |
| `/admin/reponses` | todo | | |
| `/admin/simulateur` | todo | | |
| `/admin/sms` | todo | | |
| `/admin/tarifs` | todo | | |
| `/admin/unites` | todo | | |
| `/admin/utilisateurs/[id]` | todo | | |
| `/admin/utilisateurs` | todo | | |
