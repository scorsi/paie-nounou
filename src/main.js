// Point d'entrée : état de l'application, navigation, enregistrement.

import { cleMois } from "./calcul/index.js";
import { nouvellesDonnees, normaliser } from "./donnees/modele.js";
import * as stockage from "./donnees/stockage.js";
import { h } from "./ui/format.js";
import * as vueMois from "./ui/vue-mois.js";
import * as vueBulletin from "./ui/vue-bulletin.js";
import * as vueParametres from "./ui/vue-parametres.js";
import * as vueDonnees from "./ui/vue-donnees.js";

const VUES = { mois: vueMois, bulletin: vueBulletin, parametres: vueParametres, donnees: vueDonnees };

const zone = document.getElementById("vue");
const zoneEtat = document.getElementById("etat-sauvegarde");
const aujourdhui = new Date();

function chargerDonnees() {
  try {
    const locales = stockage.chargerLocal();
    return locales ? normaliser(locales) : nouvellesDonnees();
  } catch {
    return nouvellesDonnees();
  }
}

const etat = {
  donnees: chargerDonnees(),
  vue: "mois",
  annee: aujourdhui.getFullYear(),
  mois: aujourdhui.getMonth() + 1,
  indexBareme: null,
  fichier: { supporte: stockage.fichierSupporte(), nom: "", autorise: false, message: "" },
};

// ---------------------------------------------------------------- adresse

// L'écran et le mois affichés sont notés dans l'adresse (index.html#bulletin/2026-12) :
// recharger la page ou garder un favori ramène au même endroit.
function lireAdresse() {
  const m = /^#(mois|bulletin|parametres|donnees)(?:\/(\d{4})-(\d{2}))?$/.exec(location.hash);
  if (!m) return;
  etat.vue = m[1];
  if (m[2] && +m[3] >= 1 && +m[3] <= 12) {
    etat.annee = +m[2];
    etat.mois = +m[3];
  }
}

function ecrireAdresse() {
  try {
    history.replaceState(null, "", "#" + etat.vue + "/" + cleMois(etat.annee, etat.mois));
  } catch {
    // certains navigateurs refusent de modifier l'adresse d'un fichier local : sans gravité
  }
}

// ---------------------------------------------------------------- affichage

function rendre() {
  // Après reconstruction de l'écran, on rend le focus au champ qui l'avait.
  const actif = document.activeElement;
  const repere = actif && actif.dataset && actif.dataset.jour ? '[data-jour="' + actif.dataset.jour + '"][data-champ="' + actif.dataset.champ + '"]' : null;
  document.querySelectorAll("[data-vue]").forEach((onglet) => {
    onglet.setAttribute("aria-current", onglet.dataset.vue === etat.vue ? "page" : "false");
  });
  zone.innerHTML = VUES[etat.vue].rendre(app);
  ecrireAdresse();
  if (repere) {
    const champ = zone.querySelector(repere);
    if (champ) champ.focus();
  }
  afficherEtat();
}

function afficherEtat() {
  const f = etat.fichier;
  if (f.nom && f.autorise) zoneEtat.innerHTML = '<span class="ok">Enregistré dans ' + h(f.nom) + "</span>";
  else if (f.nom) zoneEtat.innerHTML = '<span class="attention">' + h(f.nom) + ' n\'est pas reconnecté</span> <button type="button" data-action="reconnecter-entete">Reconnecter</button>';
  else zoneEtat.innerHTML = '<span class="attention">Enregistré dans ce navigateur uniquement</span>' + (f.supporte ? ' <button type="button" data-vue="donnees">Lier un fichier</button>' : "");
  if (f.message) zoneEtat.innerHTML += ' <span class="attention">' + h(f.message) + "</span>";
}

function changerMois(ecart) {
  const total = etat.annee * 12 + (etat.mois - 1) + ecart;
  etat.annee = Math.floor(total / 12);
  etat.mois = (total % 12) + 1;
  etat.indexBareme = null;
  rendre();
}

// ---------------------------------------------------------------- enregistrement

let ecritureDifferee = null;

async function ecrireFichier() {
  if (!etat.fichier.nom || !etat.fichier.autorise) return;
  try {
    await stockage.ecrireFichier(etat.donnees);
    etat.fichier.message = "";
  } catch (erreur) {
    etat.fichier.message = "Écriture du fichier impossible (" + erreur.message + ").";
  }
  afficherEtat();
}

// Enregistre aussitôt dans le navigateur, et dans le fichier lié après une courte pause
// pour regrouper les modifications rapprochées.
function sauver() {
  etat.donnees.modifieLe = new Date().toISOString();
  if (!stockage.enregistrerLocal(etat.donnees) && !etat.fichier.autorise) {
    etat.fichier.message = "Le stockage du navigateur est indisponible : exporter les données avant de fermer.";
    afficherEtat();
  }
  clearTimeout(ecritureDifferee);
  ecritureDifferee = setTimeout(ecrireFichier, 400);
}

// Au raccordement du fichier : on garde la version la plus récente des deux.
async function synchroniser() {
  let contenu = null;
  try {
    contenu = await stockage.lireFichier();
  } catch {
    contenu = null; // fichier vide ou illisible : il sera réécrit
  }
  if (contenu && contenu.parametres && (contenu.modifieLe || "") > (etat.donnees.modifieLe || "")) {
    etat.donnees = normaliser(contenu);
    stockage.enregistrerLocal(etat.donnees);
  } else {
    await ecrireFichier();
  }
}

function annulation(erreur) {
  return erreur && erreur.name === "AbortError"; // l'utilisateur a fermé la fenêtre de choix
}

function remplacerDonnees(contenu, question) {
  const nouvelles = normaliser(contenu);
  const aDesSaisies = Object.keys(etat.donnees.jours).length || Object.keys(etat.donnees.mois).length;
  if (aDesSaisies && !confirm(question)) return false;
  etat.donnees = nouvelles;
  etat.indexBareme = null;
  stockage.enregistrerLocal(etat.donnees);
  return true;
}

const fichier = {
  async creer() {
    try {
      etat.fichier.nom = await stockage.creerFichier(etat.donnees);
      etat.fichier.autorise = true;
      etat.fichier.message = "";
    } catch (erreur) {
      if (!annulation(erreur)) etat.fichier.message = "Création du fichier impossible (" + erreur.message + ").";
    }
    rendre();
  },
  async ouvrir() {
    try {
      const contenu = await stockage.ouvrirFichier();
      if (!remplacerDonnees(contenu, "Remplacer les données affichées par celles du fichier ?")) {
        await stockage.delier();
      } else {
        etat.fichier.nom = stockage.nomFichier();
        etat.fichier.autorise = true;
        etat.fichier.message = "";
      }
    } catch (erreur) {
      if (!annulation(erreur)) {
        await stockage.delier();
        etat.fichier.message = "Ouverture du fichier impossible (" + erreur.message + ").";
      }
    }
    rendre();
  },
  async reconnecter() {
    try {
      etat.fichier.autorise = await stockage.autoriser();
      if (etat.fichier.autorise) await synchroniser();
    } catch (erreur) {
      etat.fichier.message = "Reconnexion impossible (" + erreur.message + ").";
    }
    rendre();
  },
  async delier() {
    await stockage.delier();
    etat.fichier.nom = "";
    etat.fichier.autorise = false;
    etat.fichier.message = "";
    rendre();
  },
};

async function toutEffacer() {
  if (!confirm("Effacer toutes les données enregistrées dans ce navigateur ?")) return;
  await stockage.delier(); // le fichier lié reste intact
  stockage.effacerLocal();
  etat.donnees = nouvellesDonnees();
  etat.fichier.nom = "";
  etat.fichier.autorise = false;
  etat.indexBareme = null;
  rendre();
}

const app = {
  etat,
  rendre,
  sauver,
  fichier,
  toutEffacer,
  remplacerDonnees(contenu, question) {
    if (remplacerDonnees(contenu, question)) {
      sauver();
      rendre();
    }
  },
};

// ---------------------------------------------------------------- événements

document.addEventListener("click", (evenement) => {
  const onglet = evenement.target.closest("[data-vue]");
  if (onglet) {
    etat.vue = onglet.dataset.vue;
    rendre();
    return;
  }
  const bouton = evenement.target.closest("[data-action]");
  if (!bouton) return;
  const action = bouton.dataset.action;
  if (action === "mois-precedent") changerMois(-1);
  else if (action === "mois-suivant") changerMois(1);
  else if (action === "mois-courant") changerMois((aujourdhui.getFullYear() - etat.annee) * 12 + aujourdhui.getMonth() + 1 - etat.mois);
  else if (action === "reconnecter-entete") fichier.reconnecter();
  else if (VUES[etat.vue].surClic) VUES[etat.vue].surClic(app, action, bouton, zone);
});

zone.addEventListener("change", (evenement) => {
  if (VUES[etat.vue].surChange) VUES[etat.vue].surChange(app, evenement.target, zone);
});

zone.addEventListener("focusout", (evenement) => {
  if (VUES[etat.vue].surSortie) VUES[etat.vue].surSortie(app, evenement.target, zone);
});

// Si l'onglet est fermé juste après une saisie, on n'attend pas la pause.
window.addEventListener("pagehide", () => {
  if (ecritureDifferee) ecrireFichier();
});

window.addEventListener("hashchange", () => {
  lireAdresse();
  rendre();
});

// ---------------------------------------------------------------- démarrage

lireAdresse();
rendre();

stockage.restaurerLien().then(async (lien) => {
  if (!lien) return;
  etat.fichier.nom = lien.nom;
  etat.fichier.autorise = lien.autorise;
  if (lien.autorise) await synchroniser();
  rendre();
}).catch(() => {
  // lien illisible : l'outil continue avec le stockage du navigateur
});
