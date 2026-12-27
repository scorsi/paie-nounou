# Paie nounou

Calcul du salaire mensuel d'une assistante maternelle employée par un particulier, et édition d'un bulletin de salaire détaillé.

L'outil est **un seul fichier HTML** (`dist/nounou.html`) qu'on ouvre par double-clic dans un navigateur. Rien à installer sur l'ordinateur qui l'utilise, pas de serveur, pas de connexion : tout reste sur la machine.

Il sert à trois choses :

1. saisir les heures d'arrivée et de départ de chaque jour du mois ;
2. obtenir les valeurs à déclarer à Pajemploi (Urssaf) ;
3. imprimer un bulletin détaillé, plus complet que celui de Pajemploi.

Le bulletin officiel reste celui que Pajemploi émet après la déclaration. Celui de l'outil en est le détail et le contrôle.

## Utiliser l'outil

Ouvrir `dist/nounou.html` dans Chrome ou Edge (recommandés), Firefox ou Safari.

| Écran | Rôle |
|---|---|
| **Mois** | Saisie jour par jour, éléments du mois (régularisation, congés payés, acompte…), résumé du calcul et valeurs à déclarer à Pajemploi. « Réinitialiser le mois » efface les saisies du mois affiché. |
| **Bulletin** | Le bulletin du mois. « Imprimer ou enregistrer en PDF » ouvre la fenêtre d'impression du navigateur. Il tient sur deux pages A4. Les taux horaires et les heures lissées y sont affichés avec deux décimales tronquées (4,4803 € s'affiche 4,48 €) ; les calculs gardent les valeurs exactes. |
| **Paramètres** | Identités, contrat, horaires prévus, indemnités, barèmes de cotisations. |
| **Données** | Fichier de données, export, import. |

Un mois se déroule ainsi :

1. Saisir les jours. Un jour non modifié suit le contrat (10 h – 17 h par défaut). Dans un champ d'heure, la flèche du bas avance d'un quart d'heure et celle du haut recule, comme dans la liste déroulante du navigateur.
2. Reporter dans Pajemploi les valeurs du cadre « À déclarer à Pajemploi ».
3. Si le bulletin Pajemploi donne une exonération ou un net imposable différents de l'estimation, les saisir dans « Après la déclaration Pajemploi ». On peut y reporter aussi le cumul imposable de l'année fiscale et sa date d'arrêté : ces deux champs restent modifiables après la validation du mois, puisqu'ils arrivent avec le document de l'Urssaf.
4. Imprimer le bulletin, puis **valider le mois** : son résultat complet est enregistré et il n'est plus jamais recalculé. Ni un changement de contrat ou de taux, ni une saisie dans un autre mois ne peuvent le modifier. Pour le corriger, il faut le rouvrir.

### Où sont les données

- **Dans le navigateur**, automatiquement. C'est pratique mais lié à ce navigateur sur cet ordinateur.
- **Dans un fichier `nounou.json`**, à créer depuis l'écran « Données » (Chrome et Edge). Chaque modification y est écrite. Placé dans un dossier synchronisé (Google Drive pour ordinateur, OneDrive…), il est sauvegardé sans rien faire de plus. Le navigateur peut redemander l'autorisation d'accès à l'ouverture : un clic sur « Reconnecter ».
  À l'ouverture, l'outil compare le fichier et le navigateur et garde la version la plus récente. Il n'écrit jamais dans le fichier s'il n'a pas pu le lire, si son contenu est illisible, ou si rien ne permet de dire quelle version est la plus récente : dans ce dernier cas il pose la question.
- **Par export et import manuels** du même fichier, pour Firefox et Safari qui ne savent pas écrire directement dans un fichier.

**Ajouter un historique.** « Importer un fichier » accepte aussi un complément d'historique : un fichier `{ "complement": true, "jours": …, "mois": … }` dont les mois s'ajoutent aux données en place. Les paramètres ne sont pas touchés et un mois déjà présent n'est jamais remplacé. C'est le moyen de reprendre d'anciens bulletins : chaque mois y est validé avec les paramètres de son époque (horaires, taux horaire, grille d'entretien), ce qui permet de garder des mois calculés sous un contrat différent de l'actuel.

L'écran « Données » exporte aussi le détail d'un mois en CSV, lisible par Excel. Un fichier importé est contrôlé en entier avant de remplacer quoi que ce soit ; s'il est invalide, les données en place sont conservées.

## Modifier l'outil

Le fichier `dist/nounou.html` est **généré** : on ne le modifie pas à la main. Le code est dans `src/`, découpé en petits modules, et un script les assemble. Il faut [Node.js](https://nodejs.org) 20 ou plus récent, uniquement sur la machine de développement.

```sh
npm install      # une fois
npm run build    # génère dist/nounou.html
npm run dev      # régénère à chaque modification de src/
npm test         # reconstruit, puis lance tous les tests
```

```
src/
  config/        valeurs de départ : barèmes de cotisations, contrat, indemnités
  calcul/        moteur de calcul, sans aucun lien avec la page
    dates.js       dates et jours fériés
    unites.js      conversions (centimes, minutes)
    contrat.js     mensualisation, barème en vigueur
    jour.js        calcul d'une journée, heures complémentaires et majorées
    cotisations.js cotisations, exonération et net imposable façon Pajemploi
    mois.js        calcul complet d'un mois
    conges.js      congés payés
    validation.js  instantané d'un mois validé
  donnees/       structure des données, enregistrement, exports
  ui/            un fichier par écran
  styles/        feuilles de style, dont la mise en page du bulletin
  index.html     gabarit de la page
tests/
  calcul.test.js     règles de calcul, contrôlées sur des bulletins d'exemple fictifs
  interface.test.js  scénarios d'utilisation joués dans un navigateur simulé
build.mjs        assemblage (esbuild)
```

### Changer une valeur

Il y a deux niveaux de configuration.

- **Dans l'outil, écran « Paramètres »** : c'est la voie normale. Tout ce que le calcul utilise s'y modifie (taux horaire, horaires, seuil et taux de majoration, grilles d'entretien datées, chaque taux de cotisation, plafond de la Sécurité sociale, minimum garanti…). Les valeurs sont enregistrées avec les données.
- **Dans `src/config/`** : ce sont les valeurs proposées à la première ouverture, ou après « Rétablir les barèmes d'origine ». À modifier pour changer les valeurs par défaut de l'outil lui-même, puis `npm run build`.

**Quand les taux changent** (chaque 1er janvier en général), créer dans « Paramètres > Barèmes » un nouveau barème à la date du changement, puis y corriger les taux. Ne pas modifier l'ancien : les mois passés gardent ainsi leurs taux. Les barèmes fournis vont jusqu'à décembre 2026. Même principe pour les grilles d'indemnité d'entretien.

## Règles de calcul

Convention collective des particuliers employeurs et de l'emploi à domicile (IDCC 3239), assistant maternel agréé, code NAF 88.91A. Elle a remplacé au 1er janvier 2022 la convention des assistants maternels du particulier employeur.

L'outil est taillé pour un contrat précis : CDI, année complète, un enfant, horaires fixes.

### Les heures

- **Les heures du contrat sont dues.** De 10 h à 17 h par défaut : un enfant repris à 16 h 30 compte quand même jusqu'à 17 h.
- **Le travail déborde avec la présence.** Il commence à l'arrivée si elle est avant l'heure prévue, et finit au départ s'il est après (article 99).
- **Tout se compte au quart d'heure**, sans autre arrondi : l'arrivée est ramenée au quart d'heure précédent, le départ au quart d'heure suivant. Les heures en plus sont payées au quart d'heure près.
- **Heures complémentaires** : les heures en plus, tant que la semaine ne dépasse pas 45 h. Elles sont payées au taux normal.
- **Heures majorées** : à partir de la 46e heure de la semaine, du lundi au dimanche, à + 10 %. Les heures payées sans accueil (férié chômé, congé, absence) et les heures déduites ne comptent pas dans les 45 h.
- **Pajemploi impose des heures entières** : le total du mois des heures complémentaires, et celui des heures majorées, sont arrondis à l'heure supérieure dans la déclaration. La fraction d'heure ajoutée est payée, sur une ligne « Arrondi à l'heure supérieure », pour que le salaire déclaré corresponde aux heures déclarées. C'est le seul arrondi d'heures.

Une **semaine à cheval sur deux mois** est soldée dans le mois où elle se termine, puisqu'on ne sait qu'à ce moment-là si elle dépasse 45 h. Dans le premier mois, ses heures en plus sont payées au taux normal. Dans le second, les heures majorées qui tombent sur des jours du premier mois ne donnent lieu qu'au supplément de 10 %, sur une ligne à part. Un mois ne dépend donc jamais des saisies d'un mois suivant.

### Les autres règles

| Sujet | Règle appliquée |
|---|---|
| Salaire de base | Mensualisation en année complète : taux horaire × heures par semaine × 52 ÷ 12. |
| Férié chômé, congé payé, absence rémunérée | Les heures du contrat sont payées sans accueil : le salaire mensualisé reste entier. Pas d'indemnité d'entretien. |
| Jour férié travaillé | + 10 % sur les heures du jour, + 100 % le 1er mai. |
| Absence non rémunérée | Retenue = salaire mensualisé × heures d'absence ÷ heures qui auraient dû être travaillées dans le mois (article 111). S'applique aussi aux jours précédant le début du contrat. |
| Indemnité d'entretien | Selon la présence de l'enfant, d'après la grille en vigueur le jour même. Due seulement les jours d'accueil. |
| Cotisations | Taux Urssaf 2026 des assistants maternels, ligne par ligne comme sur le bulletin Pajemploi. |
| Prélèvement à la source | Net imposable × taux saisi dans les paramètres. |

### Les grilles d'indemnité d'entretien

Les grilles sont datées, comme les barèmes : chacune s'applique à partir de sa date d'effet, jusqu'à la suivante. Un mois ancien garde ainsi la grille de son époque. Trois grilles sont fournies :

| Période | Grille |
|---|---|
| Jusqu'au 31 octobre 2026 inclus | Forfaitaire : 3,40 € par jour d'accueil, quelle que soit la durée. |
| Du 1er au 30 novembre 2026 inclus | Par paliers : moins de 9 h 3,40 €, de 9 h à 10 h 3,92 €, 10 h et plus 4,35 €. |
| Depuis le 1er décembre 2026 | Au quart d'heure : moins de 8 h 3,40 €, 8 h 3,52 €, puis + 0,11 € par quart d'heure. |

Une grille se définit par un montant sous le premier palier, des paliers (« à partir de telle durée de présence »), et un supplément par quart d'heure au-delà du dernier palier, nul pour une grille par paliers. Elles se modifient dans « Paramètres > Grilles d'indemnité d'entretien » ; pour un changement de montants, créer une nouvelle grille à la date du changement.

### Les congés payés

Le suivi se fait **par année civile**, et non sur la période du 1er juin au 31 mai que retient la convention. C'est un choix de ce contrat ; il ne retire rien à la salariée.

- **Acquis** : 2,5 jours par mois travaillé dans l'année, 30 au maximum.
- **Pris** : un jour par jour marqué « Congé payé » (une semaine de congé compte 5 jours, pas 6), plus les jours pris hors de l'outil, à indiquer par année dans les paramètres.
- **Imputation** : les jours pris soldent d'abord l'année la plus ancienne. Le bulletin montre l'année précédente et l'année en cours.

C'est un registre tenu depuis la date de début du contrat : rien ne repart de zéro en cours de route. L'indemnité de congés payés elle-même se saisit à la main ; une aide compare, pour la dernière année civile close, le maintien de salaire et le dixième du brut.

### Le cumul imposable

Le bulletin rappelle le cumul imposable de l'année fiscale. Un salaire compte pour l'année où il est payé : celle de la date de paiement saisie, ou à défaut l'année suivante pour un mois de décembre.

L'outil additionne le net imposable des mois saisis depuis le début de l'année fiscale. S'il manque un mois, il s'arrête là et l'indique (« depuis 03/2027 ») plutôt que d'inventer les mois absents. Le cumul relevé sur un bulletin Pajemploi, une fois saisi dans un mois, remplace le calcul pour ce mois et sert de point de départ aux suivants.

### Les alertes

L'outil signale, sans bloquer la saisie :

- une indemnité d'entretien sous le minimum conventionnel (90 % du minimum garanti pour 9 h, au prorata de la présence, arrondi au centime supérieur, 2,65 € au moins) ;
- un taux horaire sous le minimum conventionnel ;
- un mois sans barème en vigueur à sa date ;
- un contrat prévoyant plus de 45 h par semaine, ou un brut au-dessus du plafond de la Sécurité sociale : deux cas que l'outil ne calcule pas ;
- un brut négatif, qui empêche de valider le mois.

### Ce que Pajemploi calcule de son côté

**Salaire brut corrigé URSSAF.** L'Urssaf ne reçoit que le salaire net. Il reconstitue le brut (net ÷ 0,7812) et calcule ses cotisations dessus. Ce brut peut différer d'un ou deux centimes du brut calculé par l'outil. Le bulletin affiche donc les deux : le « Total brut » calculé, puis le « Salaire brut corrigé URSSAF », qui sert de base aux cotisations et qu'on retrouve sur le bulletin Pajemploi.

On déclare à Pajemploi un salaire net **sans** l'exonération des heures complémentaires et majorées. Pajemploi calcule ensuite l'exonération et le net imposable, avec une méthode qui lui est propre : il ne connaît pas le détail des heures et traite comme heures complémentaires tout ce qui dépasse « heures normales déclarées × salaire horaire net déclaré ».

L'outil reproduit cette méthode pour estimer les deux montants. Le salaire horaire net est le taux brut converti en net et arrondi au centime, tel qu'il se déclare.

- exonération = (brut corrigé URSSAF − heures normales × salaire horaire net ÷ coefficient de conversion) × 11,31 % ;
- net imposable = net déclaré + CSG et RDS non déductibles + indemnités d'entretien et de repas − (net déclaré − heures normales × salaire horaire net).

Ces formules, et tous les taux de cotisations, sont contrôlés au centime dans les tests sur des bulletins d'exemple fictifs. Les montants estimés portent un astérisque sur le bulletin tant que les valeurs de Pajemploi n'ont pas été saisies. Avec un salaire horaire net qui ne tombe pas sur un centime rond, l'estimation peut s'écarter de quelques centimes de la formule légale.

Valeurs déclarées :

- **heures normales** : rémunération hors heures complémentaires et majorées ÷ taux horaire, arrondie à l'heure supérieure (152 pour un mois complet) ;
- **heures complémentaires, heures majorées** : total du mois arrondi à l'heure supérieure ;
- **jours d'activité** : lissés sur l'année comme le salaire (jours par semaine × 52 ÷ 12, arrondi à l'entier supérieur, soit 22), quelles que soient les absences du mois. Ce nombre n'entre dans aucun calcul de paie ; l'écran rappelle à côté le nombre de jours d'accueil réels.

## Limites connues

- **CDI en année complète uniquement.** Ni CDD (pas d'indemnité de précarité), ni accueil sur 46 semaines ou moins.
- **Un seul contrat** : une salariée, un enfant, des horaires qui ne dépassent pas 45 h par semaine.
- **Congés payés** : pas de demi-journée dans la saisie des jours (les demi-journées passent par les jours pris hors de l'outil), pas de jours de fractionnement, et l'indemnité elle-même se saisit à la main.
- **Régularisation, indemnité de rupture** : montants à saisir, non calculés.
- **Règles conventionnelles non contrôlées** : la limite de 5 jours d'absence pour enfant malade, et les conditions de paiement d'un férié chômé. C'est le statut choisi pour le jour qui décide.
- **Plafond annuel d'exonération fiscale** des heures complémentaires (7 500 €) : non suivi.
- **Alsace-Moselle** : la cotisation maladie salariale de 1,30 % n'est pas dans le barème par défaut ; elle peut être ajoutée comme une ligne de cotisation.
- L'outil ne remplace pas une vérification du bulletin : en cas de doute, la convention collective et Pajemploi font foi.

## Sources

- Urssaf, [taux de cotisations d'un assistant maternel agréé](https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/taux-baremes-assistant-maternel.html)
- Urssaf, [gérer les absences du salarié](https://www.urssaf.fr/accueil/particulier/particulier-employeur/gerer-les-absences/absences-salaries-domicile.html) et [déclarer avec Pajemploi](https://www.urssaf.fr/accueil/services/services-particuliers/service-pajemploi/declarer-service-pajemploi.html)
- Service-public, [salaire de l'assistante maternelle](https://www.service-public.gouv.fr/particuliers/vosdroits/F12812), [temps de travail](https://www.service-public.gouv.fr/particuliers/vosdroits/F838), [congés payés](https://www.service-public.gouv.fr/particuliers/vosdroits/F31655)
- Convention collective IDCC 3239, socle assistant maternel : articles 96.4 (heures complémentaires et majorées), 99 (décompte du temps de travail), 109 (mensualisation), 111 (absences), 114 (indemnités)
