// Écran « Données » : fichier de données lié, sauvegarde manuelle, export pour Excel.

import * as C from "../calcul/index.js";
import { csvMois, telecharger } from "../donnees/export.js";
import { dateFr, h, titreMois } from "./format.js";

function carteFichier(f) {
  if (!f.supporte) {
    return '<div class="carte"><h2>Fichier de données</h2><p>Ce navigateur ne permet pas d\'écrire directement dans un fichier. ' +
      "Les données restent enregistrées dans le navigateur : pensez à les exporter régulièrement ci-dessous. " +
      "Chrome et Edge permettent l'enregistrement automatique dans un fichier.</p></div>";
  }
  let etat, boutons;
  if (f.nom && f.autorise) {
    etat = "Chaque modification est enregistrée dans <b>" + h(f.nom) + "</b>.";
    boutons = '<button type="button" data-action="delier">Ne plus utiliser ce fichier</button>';
  } else if (f.nom) {
    etat = f.erreur
      ? "Le fichier <b>" + h(f.nom) + "</b> est lié, mais il n'est pas utilisé : " + h(f.erreur) + ". Les données restent enregistrées dans ce navigateur."
      : "Le fichier <b>" + h(f.nom) + "</b> est lié, mais le navigateur demande de confirmer l'accès.";
    boutons = '<button type="button" class="principal" data-action="reconnecter">Reconnecter le fichier</button>' +
      '<button type="button" data-action="delier">Ne plus utiliser ce fichier</button>';
  } else {
    etat = "Aucun fichier n'est lié : les données ne sont enregistrées que dans ce navigateur.";
    boutons = '<button type="button" class="principal" data-action="creer-fichier">Créer un fichier de données…</button>' +
      '<button type="button" data-action="ouvrir-fichier">Ouvrir un fichier existant…</button>';
  }
  return '<div class="carte"><h2>Fichier de données</h2><p>' + etat + "</p>" +
    (f.nom && f.autorise && f.erreur ? '<p class="alerte">Dernière écriture en échec : ' + h(f.erreur) + "</p>" : "") +
    '<div class="barre">' + boutons + "</div>" +
    '<p class="aide">Le fichier (par exemple <code>nounou.json</code>) contient tout : paramètres, saisies et mois validés. ' +
    "Placé dans un dossier synchronisé (Google Drive pour ordinateur, OneDrive…), il est sauvegardé automatiquement. " +
    "Le navigateur peut redemander l'autorisation d'accès à chaque ouverture : un clic suffit.</p></div>";
}

export function rendre(app) {
  const { donnees, annee, mois, fichier } = app.etat;
  const nbJours = Object.keys(donnees.jours).length;
  const valides = Object.keys(donnees.mois).filter((cle) => donnees.mois[cle].valide).length;
  return '<section class="barre-mois"><h1>Données</h1></section>' +
    carteFichier(fichier) +
    '<div class="carte"><h2>Sauvegarde manuelle</h2><p>' + nbJours + " jour(s) saisi(s), " + valides + " mois validé(s)" +
    (donnees.modifieLe ? ", dernière modification le " + dateFr(donnees.modifieLe.slice(0, 10)) : "") + ".</p>" +
    '<div class="barre"><button type="button" data-action="exporter">Exporter toutes les données (JSON)</button>' +
    '<button type="button" data-action="importer">Importer un fichier…</button>' +
    '<input type="file" id="fichier-import" accept=".json,application/json" hidden></div>' +
    '<p class="aide">Importer une sauvegarde remplace toutes les données. Importer un complément d\'historique ajoute seulement des mois : ' +
    "ni les paramètres ni les mois déjà présents ne sont modifiés.</p></div>" +
    '<div class="carte"><h2>Export pour Excel</h2><p>Détail jour par jour et totaux de ' + titreMois(annee, mois).toLowerCase() + ", au format CSV.</p>" +
    '<div class="barre"><button type="button" data-action="csv">Exporter le mois affiché (CSV)</button></div></div>' +
    '<div class="carte"><h2>Tout effacer</h2><p>Efface les données enregistrées dans ce navigateur et revient aux valeurs d\'origine. ' +
    "Le fichier lié, s'il y en a un, n'est pas modifié.</p>" +
    '<div class="barre"><button type="button" class="danger" data-action="tout-effacer">Tout effacer…</button></div></div>';
}

export function surClic(app, action, bouton, zone) {
  const { donnees, annee, mois } = app.etat;
  if (action === "creer-fichier") app.fichier.creer();
  else if (action === "ouvrir-fichier") app.fichier.ouvrir();
  else if (action === "reconnecter") app.fichier.reconnecter();
  else if (action === "delier") app.fichier.delier();
  else if (action === "exporter") telecharger("nounou-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify(donnees, null, 2), "application/json");
  else if (action === "importer") zone.querySelector("#fichier-import").click();
  else if (action === "csv") telecharger("nounou-" + C.cleMois(annee, mois) + ".csv", csvMois(C.calculerMois(donnees, annee, mois)), "text/csv;charset=utf-8");
  else if (action === "tout-effacer") app.toutEffacer();
}

export function surChange(app, cible) {
  if (cible.id !== "fichier-import" || !cible.files.length) return;
  cible.files[0].text().then((texte) => app.importer(texte)).catch((erreur) => alert("Lecture du fichier impossible : " + erreur.message));
  cible.value = "";
}
