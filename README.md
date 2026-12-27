# Paie nounou

Calcul du salaire mensuel d'une assistante maternelle employée par un particulier, et édition d'un bulletin de salaire détaillé.

L'outil est **un seul fichier HTML** (`dist/index.html`) qu'on ouvre par double-clic dans un navigateur. Rien à installer sur l'ordinateur qui l'utilise, pas de serveur, pas de connexion : tout reste sur la machine.

Il sert à trois choses :

1. saisir les heures d'arrivée et de départ de chaque jour du mois ;
2. obtenir les valeurs à déclarer à Pajemploi (Urssaf) ;
3. imprimer un bulletin détaillé, plus complet que celui de Pajemploi.

Le bulletin officiel reste celui que Pajemploi émet après la déclaration. Celui de l'outil en est le détail et le contrôle.

## Utiliser l'outil

Ouvrir `dist/index.html` dans Chrome ou Edge (recommandés), Firefox ou Safari.

| Écran | Rôle |
|---|---|
| **Mois** | Saisie jour par jour, éléments du mois (régularisation, congés payés, acompte…), résumé du calcul et valeurs à déclarer à Pajemploi. |
| **Bulletin** | Le bulletin du mois. « Imprimer ou enregistrer en PDF » ouvre la fenêtre d'impression du navigateur. Il tient sur deux pages A4. |
| **Paramètres** | Identités, contrat, horaires prévus, indemnités, barèmes de cotisations. |
| **Données** | Fichier de données, export, import. |

Un mois se déroule ainsi :

1. Saisir les jours. Un jour non modifié suit le contrat (10 h – 17 h par défaut).
2. Reporter dans Pajemploi les valeurs du cadre « À déclarer à Pajemploi ».
3. Si le bulletin Pajemploi donne une exonération ou un net imposable différents de l'estimation, les saisir dans « Après la déclaration Pajemploi ».
4. Imprimer le bulletin, puis **valider le mois** : il est figé et garde ses paramètres, même si le contrat ou les taux changent ensuite.

### Où sont les données

- **Dans le navigateur**, automatiquement. C'est pratique mais lié à ce navigateur sur cet ordinateur.
- **Dans un fichier `nounou.json`**, à créer depuis l'écran « Données » (Chrome et Edge). Chaque modification y est écrite. Placé dans un dossier synchronisé (Google Drive pour ordinateur, OneDrive…), il est sauvegardé sans rien faire de plus. Le navigateur peut redemander l'autorisation d'accès à l'ouverture : un clic sur « Reconnecter ».
- **Par export et import manuels** du même fichier, pour Firefox et Safari qui ne savent pas écrire directement dans un fichier.

L'écran « Données » exporte aussi le détail d'un mois en CSV, lisible par Excel.

## Modifier l'outil

Le fichier `dist/index.html` est **généré** : on ne le modifie pas à la main. Le code est dans `src/`, découpé en petits modules, et un script les assemble. Il faut [Node.js](https://nodejs.org) 20 ou plus récent, uniquement sur la machine de développement.

```sh
npm install      # une fois
npm run build    # génère dist/index.html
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

- **Dans l'outil, écran « Paramètres »** : c'est la voie normale. Tout ce que le calcul utilise s'y modifie (taux horaire, horaires, seuil et taux de majoration, grille d'entretien, chaque taux de cotisation, plafond de la Sécurité sociale, minimum garanti…). Les valeurs sont enregistrées avec les données.
- **Dans `src/config/`** : ce sont les valeurs proposées à la première ouverture, ou après « Rétablir les barèmes d'origine ». À modifier pour changer les valeurs par défaut de l'outil lui-même, puis `npm run build`.

**Quand les taux changent** (chaque 1er janvier en général), créer dans « Paramètres > Barèmes » un nouveau barème à la date du changement, puis y corriger les taux. Ne pas modifier l'ancien : les mois passés gardent ainsi leurs taux. Les barèmes fournis vont jusqu'à décembre 2026.

## Règles de calcul

Convention collective des particuliers employeurs et de l'emploi à domicile (IDCC 3239), assistant maternel agréé, code NAF 88.91A. Elle a remplacé au 1er janvier 2022 la convention des assistants maternels du particulier employeur.

| Sujet | Règle appliquée |
|---|---|
| Salaire de base | Mensualisation en année complète : taux horaire × heures par semaine × 52 ÷ 12. |
| Heures de travail | Le travail commence à l'heure prévue, ou à l'arrivée si elle est plus tôt ; il finit à l'heure prévue, ou au départ s'il est plus tard. La durée est arrondie à l'heure supérieure : toute heure entamée est due. |
| Heures complémentaires | Heures au-delà de l'horaire prévu du jour, tant que la semaine ne dépasse pas 45 h. Payées au taux normal. |
| Heures majorées | Heures au-delà de 45 h dans la semaine (du lundi au dimanche, même à cheval sur deux mois) : + 10 %. |
| Présence de l'enfant | Au quart d'heure : arrivée ramenée au quart d'heure précédent, départ au quart d'heure suivant. |
| Indemnité d'entretien | Selon la présence, d'après la grille du contrat. Due seulement les jours d'accueil. Une alerte signale un montant inférieur au minimum conventionnel. |
| Absence non rémunérée | Retenue = salaire mensualisé × heures d'absence ÷ heures qui auraient dû être travaillées dans le mois (article 111). S'applique aussi aux jours précédant le début du contrat. |
| Absence rémunérée, congé payé, férié chômé | Salaire maintenu, pas d'indemnité d'entretien. |
| Jour férié travaillé | + 10 % sur les heures du jour, + 100 % le 1er mai. |
| Indemnité de précarité | CDD uniquement, le mois de fin du contrat : 10 % du brut total, calculée avant les congés payés du dernier mois. |
| Cotisations | Taux Urssaf 2026 des assistants maternels, ligne par ligne comme sur le bulletin Pajemploi. |
| Prélèvement à la source | Net imposable × taux saisi dans les paramètres. |

### Ce que Pajemploi calcule de son côté

On déclare à Pajemploi un salaire net **sans** l'exonération des heures complémentaires et majorées. Pajemploi calcule ensuite l'exonération et le net imposable, avec une méthode qui lui est propre : il ne connaît pas le détail des heures et traite comme heures complémentaires tout ce qui dépasse « heures normales déclarées × salaire horaire net ».

L'outil reproduit cette méthode pour estimer les deux montants :

- exonération = (brut − heures normales × taux horaire brut) × 11,31 % ;
- net imposable = net déclaré + CSG et RDS non déductibles + indemnités d'entretien et de repas − (net déclaré − heures normales × taux horaire net).

Ces formules, et tous les taux de cotisations, sont contrôlés au centime dans les tests sur des bulletins d'exemple fictifs. Les montants estimés portent un astérisque sur le bulletin tant que les valeurs de Pajemploi n'ont pas été saisies.

Valeurs déclarées :

- **heures normales** : rémunération hors heures complémentaires et majorées ÷ taux horaire, arrondie à l'entier le plus proche (152 pour un mois complet) ;
- **jours d'activité** : jours mensualisés arrondis à l'entier supérieur (22), moins les journées entières d'absence déduite.

## Limites connues

- **Année complète uniquement.** L'accueil sur 46 semaines ou moins (mensualisation, retenue en jours, congés payés en plus, régularisation annuelle) n'est pas géré.
- **Un seul contrat** : une salariée, un enfant.
- **Congés payés** : les compteurs du bulletin sont indicatifs. Un jour posé est converti en jours ouvrables au prorata (6 pour une semaine complète), sans appliquer le décompte exact jour par jour ni le fractionnement. L'indemnité elle-même se saisit à la main, avec une aide qui compare maintien de salaire et dixième.
- **Régularisation, indemnité de rupture** : montants à saisir, non calculés.
- **Plafond annuel d'exonération fiscale** des heures complémentaires (7 500 €) : non suivi.
- **Alsace-Moselle** : la cotisation maladie salariale de 1,30 % n'est pas dans le barème par défaut ; elle peut être ajoutée comme une ligne de cotisation.
- L'outil ne remplace pas une vérification du bulletin : en cas de doute, la convention collective et Pajemploi font foi.

## Sources

- Urssaf, [taux de cotisations d'un assistant maternel agréé](https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/taux-baremes-assistant-maternel.html)
- Urssaf, [gérer les absences du salarié](https://www.urssaf.fr/accueil/particulier/particulier-employeur/gerer-les-absences/absences-salaries-domicile.html) et [déclarer avec Pajemploi](https://www.urssaf.fr/accueil/services/services-particuliers/service-pajemploi/declarer-service-pajemploi.html)
- Service-public, [salaire de l'assistante maternelle](https://www.service-public.gouv.fr/particuliers/vosdroits/F12812), [temps de travail](https://www.service-public.gouv.fr/particuliers/vosdroits/F838), [congés payés](https://www.service-public.gouv.fr/particuliers/vosdroits/F31655)
- Convention collective IDCC 3239, socle assistant maternel : articles 96.4 (heures complémentaires et majorées), 109 (mensualisation), 111 (absences), 114 (indemnités)
