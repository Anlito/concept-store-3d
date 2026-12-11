# Concept Store 3D

<!-- suivi-maintenance:debut -->
## État du projet et améliorations documentées — 21 octobre 2026

- La version locale reprend la dernière version de la branche principale publiée sur GitHub.
- Le dernier correctif synchronisé fiabilise le test des cloisons : la vérification attend la fin du chargement du projet rouvert.
- Le fonctionnement du projet reste celui décrit ci-dessous : conception du magasin, plan A3, aménagement et objets 3D. Aucune fonction de l’application n’a été modifiée pendant cette intervention de synchronisation et de documentation.

### Version 1.15.0 — impression 3D des meubles (11 décembre 2026)

- **Imprimer en 3D** : bouton dans l'Atelier (panneau du meuble, aucun volume choisi) et en bas de la bibliothèque (meuble choisi). Format **STL** (binaire, pour Cura, PrusaSlicer, Bambu Studio…) ou **OBJ** ; échelle 1:20, 1:33, 1:50 ou 1:100, par défaut celle du plan A3 de la boutique, pour que la pièce aille dans la maquette carton.
- Fichier en millimètres, z vers le haut, face avant vers l'avant du plateau, posé sur le plateau (z = 0) et centré. Seule la forme est exportée : ni couleur, ni matière, ni dessin, ni image collée.
- Alertes : partie de moins de 0,8 mm d'épaisseur à l'échelle choisie (nommée pour les volumes de l'Atelier), meuble de plus de 22 cm.
- Limites : les volumes qui se chevauchent restent des pièces séparées (le trancheur les fusionne) ; pour les modèles du catalogue, l'alerte « trop fin » ne voit que les pièces entières du modèle (un pied fin dans une chaise d'un seul tenant n'est pas signalé).
- Vérifié : `tests/print3d.spec.ts` (STL 60 × 40 cm → 18 × 12 mm à 1:33, alerte à 1:100, OBJ du catalogue en mm) ; STL d'une chaise du catalogue contrôlé fermé et bien orienté (trimesh). 6 tests échouaient déjà avant ce changement dans cet environnement (atelier réouverture, import d'image, save, prof modèle absent) : non liés.

### Référence locale et maintenance

Dossier de travail de référence : **Documents/ConceptStore3D**. Dépôt : [Anlito/concept-store-3d](https://github.com/Anlito/concept-store-3d). La branche principale est **main**. Les copies temporaires d’un chat ou les worktrees servent au travail intermédiaire ; elles ne remplacent pas ce dossier.

À chaque intervention :

1. Vérifier les modifications locales et la version publiée avant de commencer ; sauvegarder le travail non enregistré.
2. Décrire dans ce README les améliorations, les vérifications, les limites et les opérations restantes.
3. Publier les changements autorisés, puis synchroniser le dossier local de référence avec le même commit.
4. Contrôler le commit local, le commit distant et les fichiers restants avant d’annoncer que le projet est à jour. Signaler explicitement tout décalage ou travail conservé hors publication.

Cette règle permet de reprendre le projet dans un autre outil local sans perdre les dernières améliorations. Une publication du site ne met pas automatiquement à jour les dossiers du PC.

<!-- suivi-maintenance:fin -->

Outil web pour le projet **« Concept Store »** en technologie (cycle 4) : les élèves dessinent la surface
de leur boutique, ses pièces et ses ouvertures, impriment le plan A3 qui sert de gabarit à la maquette
en carton, puis l'aménagent et la décorent en 3D.

Il fonctionne **sans installation ni Internet** : un double-clic sur `index.html` (Chrome ou Edge),
même depuis un dossier réseau du collège. Aucune donnée n'est envoyée en ligne.

**Essayer en ligne :** https://anlito.github.io/concept-store-3d/ (les projets restent enregistrés sur l'ordinateur de l'élève).

## Ce que font les élèves

1. **Surface** : tracé du contour (10 × 7 m au plus), des **cloisons** qui forment les pièces
   (réserve, toilettes, cabines…), hauteur des murs. Longueurs au clavier, aimantation réglable.
2. **Portes / fenêtres** : portes (sens d'ouverture, passage sans porte), fenêtres, vitrines, plusieurs styles.
3. **Plan A3** : PDF à l'échelle 1 m = 3 cm (murs de 10 cm = carton de 3 mm), cartouche obligatoire,
   enregistrement dans le dossier de l'équipe.
4. **Sol** et **Murs** : revêtements pièce par pièce ou pan de mur par pan de mur, façade côté rue.
5. **Mobilier** : bibliothèque de meubles, **Atelier** pour créer les siens : volumes simples, éléments tout faits (porte, tiroirs, étagère, pieds, poignée, rideau, claustra, portant, coussin), 48 couleurs et 14 matières (bois, métal, marbre, velours, cannage, verre…), un crayon pour dessiner ou écrire sur les faces (crayon, feutre, marqueur, craie, pinceau, texte), ou fichier Tinkercad OBJ. Chaque meuble (création de l'Atelier ou modèle de la bibliothèque) se télécharge en **STL ou OBJ pour l'imprimante 3D**, à l'échelle du plan A3 par défaut.
6. **Images** : affiches, tapisseries, tapis, logos sur la vitrine (PNG ou JPG).
7. **Vue 3D** et **photos** du rendu (PNG ou JPG) pour la présentation.

Un bouton **Étape** rappelle la démarche en 7 étapes (du concept validé à l'installation du mobilier).
L'aide intégrée propose des **visites guidées** de chaque partie et des **questions fréquentes**.

## Installer au collège

Télécharger le zip de la dernière version (onglet **Releases**), le dézipper, puis copier le dossier
`Concept-Store-3D` dans le dossier de chaque classe :

- `index.html` : l'outil (un seul fichier, tout est dedans) ;
- `diagnostic.html` : test d'un PC du collège (navigateur, 3D, enregistrement) ;
- `Fiche-eleve.pdf` : fiche A4 à distribuer ;
- `Mobilier/` : modèles 3D ajoutés par le professeur (voir `Mobilier/LISEZMOI.txt`) ;
- `college.js` : copie de secours des **réglages du collège** (liste des classes, chemin des dossiers de classe).

Les projets des élèves sont des fichiers `.json`, rangés dans le dossier de leur équipe. À « Nouveau projet », l'équipe
écrit ses prénoms et choisit sa classe dans la liste des réglages du collège (communs à tous les outils, modifiés dans
l'accueil de Labo Blocs, « Réglages du collège » ; classes de 4e et de 3e, ou toutes s'il n'y en a aucune). Elle choisit ensuite
le dossier `CONCEPT STORE` de sa classe, ou celui de son équipe : **un seul dossier par équipe**, partagé avec Vitrine (`src/app/rangement.ts`, même code dans les deux outils). Le dossier de l'équipe est retrouvé quel que soit l'ordre des prénoms (« Malik et Léa » = `Lea_Malik`), sinon créé (`Lea_Malik`) ; le dossier de l'équipe choisi lui-même est accepté ; un dossier qui contient déjà un projet ne reçoit jamais de sous-dossier. Le plan A3 s'enregistre en ouvrant l'explorateur dans le dossier du projet.
Un groupe (`3D1`) range son dossier dans celui de sa classe : `Bureau › Classe › 3D › COMMUN › TECHNOLOGIE › 3D1 › CONCEPT STORE`.
Choisir directement le dossier de l'équipe est refusé ; un autre dossier → « Créer … dedans » ou en choisir un autre.
Une sauvegarde déjà présente n'est jamais écrasée. L'outil lit `college.js`, puis la version en ligne si internet
répond (simple lecture : rien n'est envoyé) ; sans internet, la copie de secours suffit.

## Développement

Pile : TypeScript, Three.js, jsPDF, fflate, Vite (fichier HTML unique). Pas de framework d'interface.

```
npm install
npm run build     # dist/index.html et dist/diagnostic.html
npm test          # tests Playwright, sur les fichiers construits ouverts en file://
npm run package   # build + fiche élève + livrables/Concept-Store-3D-<version>.zip
npm run dev       # serveur de développement
```

- `src/model/` : données du projet (surface, cloisons, pièces, ouvertures…), sans dépendance à l'affichage.
- `src/view2d/`, `src/view3d/` : plan 2D (SVG) et vue 3D (Three.js).
- `src/app/` : écrans, panneaux, aide (`guide/`).
- `src/export/` : plan A3 en PDF.
- `library/` : modèles 3D de la bibliothèque, leur inventaire et leurs licences.
- `fiche/` : fiche élève (HTML → PDF).

## Licence

Code sous licence **MIT** (voir `LICENSE`). Les éléments tiers gardent leur licence :
modèles 3D CC0 (Kenney, Kay Lousberg ; détail dans `library/inventaire.json`), police Nunito (SIL OFL 1.1),
icônes Material Symbols (Apache 2.0), Three.js, jsPDF et fflate (MIT).
