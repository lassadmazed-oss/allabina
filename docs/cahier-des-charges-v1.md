<!--
  Cahier des charges AL LABINA V1 — texte intégral, tel que remis le 17/11/2026.
  C'est LA référence du projet : ne pas le reformuler ici. Toute décision qui s'en
  écarte est consignée dans docs/PLAN.md (section « Écarts et décisions »).
  La dernière ligne (« Prototype V1 – ») est arrivée tronquée dans le message d'origine.
-->

# CAHIER DES CHARGES FONCTIONNEL ET TECHNIQUE
## AL LABINA – V1
### Plateforme intelligente de logement, de construction et de gestion des projets immobiliers

**Version :** 1.0  
**Date :** Novembre 2026  
**Marché cible :** Tunisie  
**Devise :** Dinar tunisien (TND)  
**Périmètre :** Espace Citoyen + Espace Administration + Espace Fournisseurs.

---

# 1. PRÉSENTATION GÉNÉRALE DU PROJET

## 1.1. Objectif

AL LABINA est une plateforme numérique intégrée destinée à faciliter l'accès au logement, à simplifier l'estimation des coûts de construction et à permettre à l'entreprise de gérer ses projets immobiliers.

La plateforme doit réunir dans un seul système :

- Un catalogue national des matériaux de construction.
- Une base de données des prix et des fournisseurs.
- Un système de calcul des quantités et des coûts.
- Un simulateur de budget de construction.
- Un système de gestion des demandes des citoyens.
- Un outil de gestion des projets immobiliers.
- Un système de gestion des achats, des dépenses et des fournisseurs.
- Un tableau de bord de suivi et de reporting.

## 1.2. Objectifs stratégiques

1. Permettre au citoyen d'estimer le coût de construction de son logement.
2. Donner à AL LABINA une vision précise des coûts de ses projets.
3. Constituer une base de données évolutive des matériaux et des prix en Tunisie.
4. Comparer les offres des fournisseurs.
5. Contrôler les budgets prévisionnels et les dépenses réelles.
6. Centraliser les informations techniques, commerciales et financières.

# 2. ARCHITECTURE GÉNÉRALE

La plateforme sera développée comme une application centralisée avec trois espaces distincts.

## 2.1. Espace Citoyen – Portail public

Fonctionnalités :

- Création d'un compte.
- Dépôt d'une demande de logement.
- Simulation de construction.
- Consultation des coûts estimatifs.
- Consultation des offres de logement.
- Suivi du dossier.
- Téléchargement des documents.
- Notifications sur l'évolution du dossier.

## 2.2. Espace Administration – AL LABINA

Fonctionnalités :

- Gestion des citoyens et des demandes.
- Gestion du catalogue des matériaux.
- Gestion des prix.
- Gestion des fournisseurs.
- Gestion des projets immobiliers.
- Gestion des quantités.
- Gestion des devis.
- Gestion des budgets.
- Gestion des achats.
- Gestion des dépenses.
- Suivi des chantiers.
- Rapports financiers et techniques.

## 2.3. Espace Fournisseur

Fonctionnalités :

- Création d'un compte fournisseur.
- Présentation de l'entreprise.
- Gestion des coordonnées et des zones de livraison.
- Consultation des catégories de produits.
- Ajout de produits.
- Proposition et mise à jour des prix.
- Transmission de devis.
- Réception des demandes de prix.
- Suivi des commandes.
- Historique des offres commerciales.

Les fournisseurs ne peuvent pas modifier directement les prix de référence validés par AL LABINA.

# 3. MODULE CATALOGUE DES MATÉRIAUX

## 3.1. Objectif

Créer une base de données centrale regroupant les matériaux, équipements et produits nécessaires aux travaux de construction et de finition.

Le catalogue doit être accessible à l'administration et, selon les autorisations, aux fournisseurs et aux citoyens.

## 3.2. Classification du catalogue

Le catalogue sera organisé selon les familles suivantes :

| Catégorie | Produits |
|---|---|
| Gros œuvre | Ciment, acier, briques, sable, gravier |
| Béton | Béton prêt à l'emploi, béton armé |
| Fondations | Matériaux et produits de fondation |
| Étanchéité | Produits d'étanchéité et isolation |
| Cloisons | Briques, blocs, plaques |
| Enduits | Plâtre, mortier, enduit |
| Électricité | Câbles, prises, interrupteurs, tableaux |
| Plomberie | Tubes, raccords, robinetterie |
| Menuiserie | Portes, fenêtres, aluminium |
| Revêtements | Carrelage, marbre, faïence |
| Peinture | Peintures, enduits, accessoires |
| Sanitaires | Lavabos, WC, douches |
| Finitions | Accessoires et décoration |
| Équipements | Pompes, chauffe-eau, équipements techniques |

Les catégories doivent être administrables et extensibles sans modification du code source.

## 3.3. Fiche produit

Chaque produit doit comporter :

- Identifiant unique.
- Référence produit.
- Nom en arabe.
- Nom en français.
- Catégorie et sous-catégorie.
- Description technique.
- Marque et fabricant, si disponibles.
- Photo du produit.
- Unité de mesure.
- Caractéristiques techniques.
- Prix indicatif.
- Prix minimum et maximum, si disponibles.
- Prix de référence validé.
- Fournisseurs associés.
- Région ou gouvernorat.
- Coût de transport, si renseigné.
- Date de dernière actualisation.
- Statut de validation.

## 3.4. Unités de mesure

Le système doit gérer :

- Pièce (U).
- Kilogramme (KG).
- Tonne (T).
- Sac (Sac).
- Mètre linéaire (ML).
- Mètre carré (M²).
- Mètre cube (M³).
- Litre (L).
- Lot.
- Forfait.

Les conversions doivent être paramétrables et validées. Il ne faut jamais convertir automatiquement des unités incompatibles.

## 3.5. Gestion des prix

Chaque prix doit être associé à :

- Un produit.
- Un fournisseur ou une source.
- Une zone géographique.
- Une date de validité.
- Une unité de mesure.
- Un statut de validation.
- Une indication HT ou TTC.
- Une indication sur le transport et les frais annexes.

Trois types de prix :

1. Prix indicatif : estimation de référence.
2. Prix fournisseur : proposition commerciale.
3. Prix vérifié : prix contrôlé et validé par l'administration.

Le système conserve l'historique des prix et ne supprime jamais les anciennes versions utilisées dans un devis validé.

# 4. MODULE FOURNISSEURS

## 4.1. Gestion des fournisseurs

L'administration peut :

- Ajouter un fournisseur.
- Modifier ses informations.
- Vérifier ses coordonnées.
- Activer ou suspendre son compte.
- Associer le fournisseur à des catégories.
- Consulter son historique de prix.
- Comparer ses offres.

## 4.2. Gestion autonome des fournisseurs

Le fournisseur peut :

- Modifier ses informations commerciales.
- Ajouter des produits.
- Proposer de nouveaux prix.
- Modifier ses tarifs.
- Ajouter des fiches techniques.
- Joindre des devis.
- Recevoir des demandes de prix.

Toute proposition de prix destinée à devenir un prix de référence passe par une validation administrative.

## 4.3. Comparateur des fournisseurs

Pour un même produit, le système doit permettre de comparer :

- Prix unitaire.
- Qualité et spécifications.
- Disponibilité.
- Zone géographique.
- Frais de transport.
- Délai de livraison.
- Conditions de paiement.

Le prix le plus bas ne doit pas automatiquement être considéré comme la meilleure offre.

# 5. MODULE CALCUL DES QUANTITÉS – MÉTHODE MANUELLE

## 5.1. Principe

Pour la V1, le calcul des quantités sera basé sur une saisie manuelle effectuée par un technicien, un ingénieur ou un administrateur autorisé.

Le système ne doit pas prétendre extraire automatiquement les quantités des plans architecturaux.

Les plans peuvent être joints au dossier comme documents de référence.

## 5.2. Création d'un projet

Champs obligatoires :

- Nom du projet.
- Type de construction.
- Gouvernorat.
- Surface bâtie.
- Nombre d'étages.
- Nombre de logements.
- Niveau de finition.
- Date de création.
- Responsable technique.

## 5.3. Décomposition des travaux

Le système doit proposer les lots suivants :

1. Installation et préparation du chantier.
2. Terrassement.
3. Fondations.
4. Structure en béton armé.
5. Maçonnerie.
6. Étanchéité et isolation.
7. Enduits et plâtrerie.
8. Électricité.
9. Plomberie.
10. Menuiserie.
11. Revêtements.
12. Peinture.
13. Équipements sanitaires.
14. Aménagements extérieurs.

L'administration peut ajouter, supprimer ou modifier les lots.

## 5.4. Saisie des quantités

Pour chaque poste, l'utilisateur saisit :

- Désignation des travaux.
- Matériaux nécessaires.
- Quantité.
- Unité.
- Taux de perte éventuel.
- Prix unitaire.
- Coût de main-d'œuvre.
- Coût des équipements.
- Observations techniques.

Exemple :

| Désignation | Quantité | Unité |
|---|---:|---|
| Ciment | 650 | Sacs |
| Acier | 5,2 | Tonnes |
| Sable | 80 | M³ |
| Gravier | 40 | M³ |
| Briques | 12 000 | Pièces |
| Carrelage | 132 | M² |

Ces valeurs sont des exemples de saisie, pas des quantités universelles.

## 5.5. Formules de calcul

Coût des matériaux :

Quantité × Prix unitaire.

Coût de la main-d'œuvre :

Quantité de travail × Tarif correspondant.

Coût d'un poste :

Matériaux + Main-d'œuvre + Équipements + Transport.

Coût total du projet :

Somme des postes + Frais indirects + Réserves éventuelles.

Le système doit permettre de recalculer automatiquement le budget après toute modification autorisée.

## 5.6. Validation technique

Un devis peut avoir les statuts suivants :

- Brouillon.
- En cours de préparation.
- En attente de validation.
- Validé.
- Refusé.
- Archivé.

Une fois validé, le devis doit conserver une version figée de ses quantités et de ses prix.

Toute modification ultérieure doit créer une nouvelle version.

# 6. MODULE SIMULATEUR CITOYEN

## 6.1. Objectif

Permettre au citoyen d'obtenir une première estimation du budget nécessaire à son projet.

## 6.2. Parcours utilisateur

Étape 1 : Type de logement.

- Maison individuelle.
- Appartement.
- Autre.

Étape 2 : Surface.

- 50 à 300 m² ou saisie libre.
- Nombre d'étages.

Étape 3 : Niveau de finition.

- Économique.
- Standard.
- Supérieur.

Étape 4 : Options.

- Nombre de chambres.
- Nombre de salles de bain.
- Cuisine.
- Isolation.
- Menuiserie.
- Équipements.

Étape 5 : Résultat.

Le système affiche :

- Estimation du gros œuvre.
- Estimation du second œuvre.
- Estimation des finitions.
- Main-d'œuvre.
- Frais complémentaires.
- Budget global estimatif.

## 6.3. Différence entre simulation et devis officiel

Le résultat du simulateur est indicatif.

Il ne constitue ni une offre contractuelle, ni un devis définitif.

Pour obtenir un devis détaillé, le citoyen peut transmettre son projet à AL LABINA pour étude technique.

# 7. MODULE GESTION DES PROJETS IMMOBILIERS

## 7.1. Gestion des projets

Chaque projet possède :

- Une référence unique.
- Un nom.
- Une localisation.
- Un terrain.
- Une surface.
- Un nombre de logements.
- Un responsable.
- Un budget prévisionnel.
- Un calendrier.
- Un état d'avancement.

## 7.2. Suivi des étapes

- Études.
- Autorisations.
- Préparation.
- Fondations.
- Gros œuvre.
- Second œuvre.
- Finitions.
- Réception.

Chaque étape doit comporter une date prévue, une date réelle, un responsable, un pourcentage d'avancement et des pièces justificatives éventuelles.

## 7.3. Gestion des budgets

Le système doit comparer :

- Budget initial.
- Budget actualisé.
- Dépenses engagées.
- Dépenses payées.
- Reste à engager.
- Coût final estimé.

Une alerte doit être générée lorsqu'un poste dépasse son budget autorisé.

# 8. MODULE ACHATS ET DÉPENSES

## 8.1. Demandes d'achat

Un responsable peut créer une demande comprenant :

- Projet concerné.
- Matériaux demandés.
- Quantités.
- Date souhaitée.
- Motif.
- Fournisseurs consultés.

## 8.2. Circuit de validation

1. Création de la demande.
2. Vérification du budget.
3. Comparaison des offres.
4. Validation par le responsable autorisé.
5. Création du bon de commande.
6. Réception des produits.
7. Enregistrement de la facture.
8. Enregistrement du paiement.

## 8.3. Contrôle des dépenses

Le système doit conserver les documents associés :

- Devis fournisseur.
- Bon de commande.
- Bon de livraison.
- Facture.
- Justificatif de paiement.

Il doit permettre de comparer les quantités commandées, livrées et facturées.

# 9. ESPACE CITOYEN ET GESTION DES DEMANDES

La plateforme doit conserver les fonctionnalités principales de demande de logement prévues dans le projet AL LABINA.

Données du citoyen :

- Nom et prénom.
- Téléphone.
- Email facultatif.
- Gouvernorat.
- Situation familiale.
- Revenus.
- Revenus du conjoint, si applicable.
- Charges financières.
- Apport personnel.
- Type de logement recherché.

Fonctionnalités :

- Création du dossier.
- Enregistrement des informations.
- Téléversement des pièces.
- Simulation financière.
- Suivi du dossier.
- Historique des échanges.
- Notifications.

Statuts :

- Nouvelle demande.
- En cours d'étude.
- Documents manquants.
- En attente de décision.
- Acceptée sous réserve.
- Refusée.
- En cours de réalisation.
- Terminée.

Les décisions d'acceptation et de financement doivent rester soumises à validation humaine et aux règles applicables.

# 10. ARCHITECTURE TECHNIQUE

## 10.1. Architecture recommandée

Application web centralisée, responsive et évolutive.

Composants :

- Frontend : application web moderne.
- Backend : API sécurisée.
- Base de données : PostgreSQL.
- Stockage : documents et images.
- Authentification : gestion des comptes et des rôles.
- Notifications : email et SMS selon les intégrations disponibles.
- Génération de documents : PDF et Excel.

Le choix définitif des technologies doit tenir compte de l'infrastructure déjà existante d'AL LABINA. Une migration complète n'est pas exigée sans audit préalable.

## 10.2. Séparation des modules

Les modules doivent être indépendants fonctionnellement mais partager les mêmes données centrales.

Principaux services :

- User Management.
- Citizen Management.
- Product Catalog.
- Supplier Management.
- Price Management.
- Quantity Management.
- Cost Estimation.
- Project Management.
- Procurement.
- Expense Management.
- Reporting.
- Document Management.

## 10.3. Sécurité

Exigences :

- Authentification sécurisée.
- Contrôle d'accès par rôle.
- Protection des données personnelles.
- Chiffrement des communications HTTPS.
- Sauvegardes régulières.
- Journalisation des actions sensibles.
- Protection contre les accès non autorisés.
- Validation des fichiers téléversés.
- Historique des modifications.
- Gestion des sessions.

Aucune donnée financière ou personnelle d'un citoyen ne doit être accessible à un fournisseur.

# 11. BASE DE DONNÉES – STRUCTURE PROPOSÉE

La base doit être relationnelle et normalisée.

## 11.1. Tables utilisateurs et accès

| Table | Fonction |
|---|---|
| users | Comptes utilisateurs |
| roles | Rôles |
| permissions | Autorisations |
| user_roles | Affectation des rôles |
| audit_logs | Journal des actions |

Rôles initiaux :

- Super Admin.
- Administrateur.
- Responsable financier.
- Responsable technique.
- Ingénieur.
- Responsable achats.
- Agent commercial.
- Fournisseur.
- Citoyen.

## 11.2. Tables Catalogue

| Table | Fonction |
|---|---|
| material_categories | Catégories |
| materials | Produits et matériaux |
| material_units | Unités de mesure |
| material_images | Images |
| material_specifications | Spécifications techniques |
| material_prices | Historique des prix |
| price_sources | Sources des prix |
| suppliers | Fournisseurs |
| supplier_products | Produits des fournisseurs |
| supplier_quotes | Offres commerciales |
| supplier_quote_items | Détail des offres |

## 11.3. Tables Construction

| Table | Fonction |
|---|---|
| projects | Projets immobiliers |
| project_types | Types de projets |
| project_phases | Phases de construction |
| work_categories | Catégories de travaux |
| work_items | Postes de travaux |
| project_quantities | Quantités par projet |
| labor_categories | Spécialités |
| labor_rates | Tarifs de main-d'œuvre |
| equipment_rates | Tarifs équipements |
| cost_estimates | Devis et estimations |
| estimate_versions | Versions des estimations |
| estimate_items | Lignes détaillées des devis |

## 11.4. Tables Gestion

| Table | Fonction |
|---|---|
| purchase_requests | Demandes d'achat |
| purchase_request_items | Détail des demandes |
| purchase_orders | Bons de commande |
| purchase_order_items | Lignes des commandes |
| deliveries | Réceptions |
| invoices | Factures |
| payments | Paiements |
| actual_expenses | Dépenses réelles |
| project_budgets | Budgets |
| project_documents | Documents des projets |

## 11.5. Tables Citoyens

| Table | Fonction |
|---|---|
| citizens | Informations citoyens |
| housing_requests | Demandes de logement |
| financial_profiles | Situation financière |
| housing_simulations | Simulations |
| application_documents | Documents |
| application_history | Historique des demandes |
| notifications | Notifications |

## 11.6. Relations principales

- Un fournisseur peut proposer plusieurs produits.
- Un produit peut avoir plusieurs fournisseurs.
- Un produit peut posséder plusieurs historiques de prix.
- Un projet peut avoir plusieurs estimations.
- Une estimation peut contenir plusieurs postes.
- Chaque poste peut utiliser plusieurs matériaux.
- Un projet peut posséder plusieurs demandes d'achat.
- Chaque achat peut être lié à une commande et à une facture.
- Un citoyen peut créer plusieurs simulations et demandes.

Toutes les tables financières doivent conserver les montants, la devise, la date, la source et la référence du projet concerné.

# 12. INTERFACES UTILISATEUR – UI/UX

## 12.1. Interface publique

Pages principales :

1. Accueil.
2. Présentation de AL LABINA.
3. Nos offres de logement.
4. Simulateur de construction.
5. Comment ça marche.
6. Déposer une demande.
7. Connexion et inscription.
8. Espace personnel.

L'interface doit être simple et compréhensible par des utilisateurs non techniques.

Langues prévues : arabe et français en priorité, avec architecture permettant l'ajout d'autres langues.

L'arabe doit être affiché en RTL.

## 12.2. Interface Administration

Menu principal :

- Dashboard.
- Citoyens.
- Demandes.
- Projets.
- Catalogue.
- Catégories.
- Prix.
- Fournisseurs.
- Estimations.
- Quantités.
- Achats.
- Commandes.
- Factures.
- Dépenses.
- Chantiers.
- Rapports.
- Paramètres.

Le tableau de bord doit afficher des indicateurs actualisés :

- Nombre de projets actifs.
- Nombre de demandes citoyennes.
- Budget total prévisionnel.
- Dépenses réelles.
- Montant des commandes.
- Écarts budgétaires.
- Alertes.

## 12.3. Interface Fournisseur

Menu :

- Tableau de bord.
- Mon entreprise.
- Mes produits.
- Mes prix.
- Mes offres.
- Demandes de devis.
- Commandes.
- Historique.

## 12.4. Documents générés

Le système doit pouvoir générer :

- Devis estimatif.
- Bordereau des prix.
- Détail quantitatif et estimatif (DQE).
- Bon de commande.
- Bon de réception.
- Rapport de dépenses.
- Rapport de suivi de projet.

Formats : PDF et Excel lorsque pertinent.

# 13. API ET INTÉGRATIONS

Prévoir des endpoints sécurisés pour les principaux modules.

Exemples de ressources :

- `/api/users`
- `/api/citizens`
- `/api/housing-requests`
- `/api/materials`
- `/api/categories`
- `/api/prices`
- `/api/suppliers`
- `/api/supplier-quotes`
- `/api/projects`
- `/api/quantities`
- `/api/estimates`
- `/api/purchase-requests`
- `/api/purchase-orders`
- `/api/invoices`
- `/api/payments`
- `/api/reports`

Les opérations de validation, modification des prix de référence et validation des commandes doivent être contrôlées par permissions.

Les API doivent être documentées et versionnées.

# 14. FONCTIONNALITÉS HORS PÉRIMÈTRE V1

Pour maîtriser les coûts et les délais, les fonctionnalités suivantes seront réservées aux versions ultérieures :

- Extraction automatique des quantités depuis PDF.
- Intelligence artificielle pour analyser les plans.
- Reconnaissance automatique des matériaux.
- Intégration BIM.
- Génération automatique de plans architecturaux.
- Application mobile native.
- Paiement bancaire automatisé.
- Marketplace publique avancée.
- Prévision automatique des prix par IA.

La V1 doit néanmoins être conçue pour permettre ces évolutions.

# 15. PHASAGE DU DÉVELOPPEMENT

## Phase 0 – Audit technique

- Audit de l'existant.
- Vérification de la base de données.
- Vérification de l'authentification.
- Vérification des fonctionnalités actuelles.
- Identification des éléments à conserver.

## Phase 1 – Fondations et Catalogue

- Base de données.
- Gestion des rôles.
- Catégories.
- Produits.
- Prix.
- Fournisseurs.

## Phase 2 – Construction et estimation

- Création de projets.
- Lots de travaux.
- Saisie des quantités.
- Gestion des tarifs de main-d'œuvre.
- Calcul automatique des coûts.
- Gestion des versions de devis.

## Phase 3 – Gestion administrative

- Gestion des demandes citoyennes.
- Gestion des projets.
- Gestion des budgets.
- Gestion des achats.
- Gestion des dépenses.

## Phase 4 – Portail citoyen et fournisseur

- Simulateur.
- Suivi des dossiers.
- Gestion des fournisseurs.
- Offres commerciales.
- Notifications.

## Phase 5 – Tests et déploiement

- Tests fonctionnels.
- Tests de sécurité.
- Tests de calcul.
- Vérification des données.
- Formation des administrateurs.
- Mise en production.

# 16. CRITÈRES DE VALIDATION ET DE RECETTE

La V1 sera considérée comme fonctionnelle lorsque les scénarios suivants auront été testés avec succès :

1. L'administration peut créer une catégorie et un matériau.
2. Un fournisseur peut proposer un prix sans modifier le prix de référence.
3. L'administration peut valider ou refuser ce prix.
4. Le système conserve l'historique des prix.
5. Un responsable technique peut créer un projet de 120 m².
6. Il peut saisir manuellement les quantités.
7. Le système calcule le coût des matériaux et de la main-d'œuvre.
8. Il peut produire un devis PDF détaillé.
9. Le devis validé conserve ses prix et quantités d'origine.
10. Une demande d'achat peut être créée à partir d'un projet.
11. Une dépense réelle peut être enregistrée.
12. Le tableau de bord compare le budget et les dépenses.
13. Le citoyen peut effectuer une simulation.
14. Le citoyen peut déposer et suivre une demande.
15. Les droits d'accès sont respectés entre les trois espaces.

Tous les calculs financiers doivent être vérifiables à partir des données sources.

# 17. EXIGENCES DE LIVRAISON AU PRESTATAIRE

Le développeur doit livrer :

- Code source complet.
- Base de données et migrations.
- Documentation technique.
- Documentation API.
- Comptes et rôles de démonstration.
- Environnement de test.
- Environnement de production.
- Guide d'administration.
- Guide utilisateur.
- Procédure de sauvegarde et restauration.
- Tests fonctionnels et résultats.
- Formation de l'équipe AL LABINA.

Le code, les données et les accès d'administration doivent être remis selon les conditions contractuelles convenues.

# 18. PRINCIPES FONDAMENTAUX DU PROJET

1. Aucun module existant ne doit être supprimé ou cassé sans autorisation.
2. Le catalogue doit être évolutif.
3. Les prix doivent être traçables.
4. Les devis validés doivent être conservés dans leur version d'origine.
5. Les quantités doivent pouvoir être vérifiées.
6. Les calculs doivent être transparents.
7. Les données financières doivent être protégées.
8. Les utilisateurs non techniques doivent pouvoir utiliser la plateforme.
9. Le système doit être adapté aux spécificités du marché tunisien.
10. L'architecture doit permettre une évolution nationale et internationale.

---

# CONCLUSION

AL LABINA V1 doit devenir un véritable outil de gestion et d'intelligence économique appliqué au secteur du logement et de la construction.

La plateforme ne doit pas se limiter à recevoir des demandes de logement.

Elle doit permettre à AL LABINA de connaître, calculer, comparer, contrôler et suivre le coût réel de ses projets immobiliers.

**Vision finale :**

Une seule plateforme pour le citoyen, les fournisseurs, les ingénieurs, les responsables techniques et la direction d'AL LABINA.

**AL LABINA – De la demande de logement à la maîtrise du coût de construction.**Prototype V1 –
