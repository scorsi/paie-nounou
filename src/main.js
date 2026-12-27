// Point d'entrée : état de l'application, navigation, enregistrement.

import { cleMois, heureDe, minutesDe } from "./calcul/index.js";
import { fusionner, nouvellesDonnees, normaliser } from "./donnees/modele.js";
import { titreMois } from "./ui/format.js";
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

const etat = {
  donnees: nouvellesDonnees(),
  vue: "mois",
  annee: aujourdhui.getFullYear(),
  mois: aujourdhui.getMonth() + 1,
  indexBareme: null, // barème et grille d'entretien affichés dans les paramètres
  indexGrille: null,
  localOk: true, // la dernière écriture dans le navigateur a réussi
  message: "", // information à afficher dans l'en-tête
  // Fichier lié : « autorise » = on peut y écrire ; « enAttente » = une écriture est prévue ou en cours
  fichier: { supporte: stockage.fichierSupporte(), nom: "", autorise: false, enAttente: false, erreur: "" },
};

// Données du navigateur. Un contenu illisible est mis de côté plutôt qu'écrasé.
(function chargerDonnees() {
  const texte = stockage.lireLocal();
  if (!texte) return;
  try {
    etat.donnees = normaliser(JSON.parse(texte));
  } catch (erreur) {
    stockage.mettreDeCote(texte);
    etat.message = "Les données enregistrées dans ce navigateur étaient illisibles : elles ont été mises de côté et l'outil repart des valeurs d'origine.";
  }
})();

// ---------------------------------------------------------------- adresse

// L'écran et le mois affichés sont notés dans l'adresse (nounou.html#bulletin/2026-12) :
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
  document.querySelectorAll("nav [data-vue]").forEach((onglet) => {
    onglet.setAttribute("aria-current", onglet.dataset.vue === etat.vue ? "page" : "false");
  });
  try {
    zone.innerHTML = VUES[etat.vue].rendre(app);
  } catch (erreur) {
    // Des données incohérentes ne doivent pas laisser un écran vide et sans issue.
    zone.innerHTML = '<div class="carte"><h2>Affichage impossible</h2><p class="alerte">' + h(erreur.message) + "</p>" +
      "<p>Les données de cet écran sont incohérentes. L'écran « Données » permet de les exporter, d'importer une sauvegarde ou de tout effacer.</p>" +
      (etat.vue === "donnees" ? "" : '<button type="button" data-vue="donnees">Ouvrir l\'écran Données</button>') + "</div>";
  }
  ecrireAdresse();
  if (repere) {
    const champ = zone.querySelector(repere);
    if (champ) champ.focus();
  }
  afficherEtat();
}

function afficherEtat() {
  const f = etat.fichier;
  const local = etat.localOk ? "" : " Le stockage du navigateur est indisponible.";
  let html;
  if (f.nom && f.autorise && f.erreur) {
    html = '<span class="attention">Non enregistré dans ' + h(f.nom) + " : " + h(f.erreur) + "</span>";
  } else if (f.nom && f.autorise) {
    html = f.enAttente ? '<span class="discret">Enregistrement dans ' + h(f.nom) + "…</span>" : '<span class="ok">Enregistré dans ' + h(f.nom) + "</span>";
    if (local) html += ' <span class="attention">' + local + "</span>";
  } else if (f.nom) {
    html = '<span class="attention">' + h(f.nom) + ' n\'est pas reconnecté' + (f.erreur ? " : " + h(f.erreur) : "") +
      '</span> <button type="button" data-action="reconnecter-entete">Reconnecter</button>';
  } else if (etat.localOk) {
    html = '<span class="attention">Enregistré dans ce navigateur uniquement</span>' + (f.supporte ? ' <button type="button" data-vue="donnees">Lier un fichier</button>' : "");
  } else {
    html = '<span class="attention">Non enregistré : le stockage du navigateur est indisponible. Exporter les données avant de fermer.</span>';
  }
  if (etat.message) html += ' <span class="attention">' + h(etat.message) + "</span>";
  zoneEtat.innerHTML = html;
}

function changerMois(ecart) {
  const total = etat.annee * 12 + (etat.mois - 1) + ecart;
  etat.annee = Math.floor(total / 12);
  etat.mois = (total % 12) + 1;
  etat.indexBareme = etat.indexGrille = null;
  rendre();
}

// ---------------------------------------------------------------- enregistrement

let minuterie = null; // écriture prévue après une courte pause
let file = Promise.resolve(); // écritures en cours, exécutées l'une après l'autre

function fichierActif() {
  return !!etat.fichier.nom && etat.fichier.autorise;
}

// Ajoute une écriture à la file. Chaque écriture enregistre l'état du moment où
// elle démarre : la dernière de la file contient donc toujours les données les
// plus récentes, quel que soit le temps mis par les précédentes.
function ecrireFichier() {
  file = file.then(async () => {
    if (!fichierActif()) return;
    try {
      await stockage.ecrireFichier(etat.donnees);
      etat.fichier.erreur = "";
    } catch (erreur) {
      etat.fichier.erreur = erreur.message || "écriture impossible";
    }
  });
  const derniere = file;
  file.then(() => {
    if (derniere !== file || minuterie) return; // une écriture plus récente est prévue
    etat.fichier.enAttente = false;
    afficherEtat();
  });
  return file;
}

function annulerEcriturePrevue() {
  clearTimeout(minuterie);
  minuterie = null;
  etat.fichier.enAttente = false;
}

// Enregistre aussitôt dans le navigateur, et dans le fichier lié après une courte
// pause pour regrouper les modifications rapprochées.
function sauver() {
  etat.donnees.modifieLe = new Date().toISOString();
  etat.localOk = stockage.enregistrerLocal(etat.donnees);
  etat.message = "";
  if (fichierActif()) {
    etat.fichier.enAttente = true;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      minuterie = null;
      ecrireFichier();
    }, 400);
  }
  afficherEtat();
}

function chargerDepuisFichier(contenu) {
  etat.donnees = contenu;
  etat.indexBareme = etat.indexGrille = null;
  etat.localOk = stockage.enregistrerLocal(etat.donnees);
}

// Le fichier n'est plus utilisé pour écrire tant que le problème n'est pas réglé.
// Rien n'y est écrit : c'est lui la sauvegarde.
function suspendre(raison) {
  annulerEcriturePrevue();
  etat.fichier.autorise = false;
  etat.fichier.erreur = raison;
}

/*
 * Au raccordement du fichier lié, on compare son contenu à celui du navigateur.
 * Règle : ne jamais écrire dans le fichier sans être sûr que le navigateur a la
 * version la plus récente.
 */
async function synchroniser() {
  const nom = etat.fichier.nom;
  let texte;
  try {
    texte = await stockage.lireFichier();
  } catch (erreur) {
    suspendre("lecture impossible (" + (erreur.message || "erreur") + "). Le fichier n'a pas été modifié");
    return;
  }
  if (!texte.trim()) {
    await ecrireFichier(); // fichier neuf, encore vide
    return;
  }
  let contenu;
  try {
    contenu = normaliser(JSON.parse(texte));
  } catch (erreur) {
    suspendre("son contenu n'est pas lisible par l'outil. Le fichier n'a pas été modifié");
    return;
  }
  const local = etat.donnees;
  if (JSON.stringify(contenu) === JSON.stringify(local)) return;

  const dateFichier = contenu.modifieLe, dateLocale = local.modifieLe;
  if (!dateLocale || (dateFichier && dateFichier > dateLocale)) {
    chargerDepuisFichier(contenu); // navigateur jamais modifié, ou fichier plus récent
  } else if (dateFichier && dateLocale > dateFichier) {
    await ecrireFichier(); // le navigateur a des modifications que le fichier n'a pas encore
  } else if (confirm("Le fichier « " + nom + " » et ce navigateur contiennent des données différentes, sans date pour les départager.\n\n" +
      "OK : utiliser les données du fichier.\nAnnuler : garder celles du navigateur et ne plus lier ce fichier (il ne sera pas modifié).")) {
    chargerDepuisFichier(contenu);
  } else {
    await delierFichier();
    etat.message = "Le fichier « " + nom + " » n'est plus lié. Il n'a pas été modifié.";
  }
}

function annulation(erreur) {
  return erreur && erreur.name === "AbortError"; // l'utilisateur a fermé la fenêtre de choix
}

// Vrai si le navigateur contient quelque chose qu'un remplacement ferait perdre.
function aDesDonnees() {
  return !!etat.donnees.modifieLe;
}

async function delierFichier() {
  annulerEcriturePrevue();
  await file;
  await stockage.delier();
  etat.fichier.nom = "";
  etat.fichier.autorise = false;
  etat.fichier.erreur = "";
}

const fichier = {
  async creer() {
    try {
      annulerEcriturePrevue();
      etat.fichier.nom = await stockage.creerFichier(etat.donnees);
      etat.fichier.autorise = true;
      etat.fichier.erreur = "";
      etat.message = "";
    } catch (erreur) {
      if (!annulation(erreur)) etat.message = "Création du fichier impossible (" + erreur.message + ").";
    }
    rendre();
  },
  async ouvrir() {
    try {
      annulerEcriturePrevue();
      const texte = await stockage.ouvrirFichier();
      const nom = stockage.nomFichier();
      let contenu;
      try {
        contenu = normaliser(JSON.parse(texte));
      } catch (erreur) {
        await stockage.delier();
        etat.message = "« " + nom + " » n'est pas un fichier de données lisible. Il n'a pas été modifié.";
        rendre();
        return;
      }
      if (aDesDonnees() && !confirm("Remplacer les données de ce navigateur (paramètres compris) par celles de « " + nom + " » ?")) {
        await stockage.delier();
      } else {
        chargerDepuisFichier(contenu);
        etat.fichier.nom = nom;
        etat.fichier.autorise = true;
        etat.fichier.erreur = "";
        etat.message = "";
      }
    } catch (erreur) {
      if (!annulation(erreur)) {
        await stockage.delier();
        etat.message = "Ouverture du fichier impossible (" + erreur.message + ").";
      }
    }
    rendre();
  },
  async reconnecter() {
    try {
      etat.fichier.erreur = "";
      etat.fichier.autorise = await stockage.autoriser();
      if (etat.fichier.autorise) await synchroniser();
    } catch (erreur) {
      suspendre("reconnexion impossible (" + erreur.message + ")");
    }
    rendre();
  },
  async delier() {
    await delierFichier();
    etat.message = "";
    rendre();
  },
};

async function toutEffacer() {
  if (!confirm("Effacer toutes les données enregistrées dans ce navigateur ?")) return;
  await delierFichier(); // le fichier lié reste intact
  stockage.effacerLocal();
  etat.donnees = nouvellesDonnees();
  etat.indexBareme = etat.indexGrille = null;
  etat.localOk = true;
  etat.message = "";
  rendre();
}

// Complément d'historique : des mois entiers s'ajoutent aux données en place.
function ajouterHistorique(complement) {
  const { donnees, ajoutes, ignores } = fusionner(etat.donnees, complement);
  const nommer = (cles) => cles.map((cle) => titreMois(+cle.slice(0, 4), +cle.slice(5)).toLowerCase()).join(", ");
  if (!ajoutes.length) {
    alert("Rien à ajouter : tous les mois de ce fichier existent déjà (" + nommer(ignores) + ").");
    return;
  }
  const question = "Ajouter " + ajoutes.length + " mois d'historique aux données actuelles ?\n" + nommer(ajoutes) +
    "\n\nLes paramètres et les autres mois ne sont pas modifiés." +
    (ignores.length ? "\nDéjà présents, laissés tels quels : " + nommer(ignores) + "." : "");
  if (!confirm(question)) return;
  etat.donnees = donnees;
  sauver();
  rendre();
}

// Import manuel : rien n'est remplacé tant que le fichier n'a pas été contrôlé en entier.
function importer(texte) {
  let contenu;
  try {
    const brut = JSON.parse(texte);
    if (brut && brut.complement === true) {
      ajouterHistorique(brut);
      return;
    }
    contenu = normaliser(brut);
  } catch (erreur) {
    alert("Import impossible : " + (erreur instanceof SyntaxError ? "ce n'est pas un fichier JSON valide." : erreur.message) + "\nLes données actuelles sont conservées.");
    return;
  }
  const question = "Remplacer toutes les données actuelles (paramètres, saisies et mois validés) par celles du fichier importé ?" +
    (fichierActif() ? "\n\nLe fichier lié « " + etat.fichier.nom + " » sera réécrit avec ces données." : "");
  if (aDesDonnees() && !confirm(question)) return;
  etat.donnees = contenu;
  etat.indexBareme = etat.indexGrille = null;
  sauver();
  rendre();
}

const app = { etat, rendre, sauver, fichier, toutEffacer, importer };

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

/*
 * Flèches haut et bas dans un champ d'heure : la flèche du bas avance d'un quart
 * d'heure, celle du haut recule, dans le même sens que la liste déroulante du
 * navigateur (où descendre mène aux heures plus tardives). Sans cela, le champ
 * ferait l'inverse de sa propre liste.
 */
zone.addEventListener("keydown", (evenement) => {
  const champ = evenement.target;
  const sens = evenement.key === "ArrowDown" ? 1 : evenement.key === "ArrowUp" ? -1 : 0;
  if (!sens || champ.type !== "time" || champ.disabled || evenement.altKey || evenement.ctrlKey || evenement.metaKey) return;
  const minutes = minutesDe(champ.value);
  if (minutes === null) return;
  evenement.preventDefault();
  const suivant = sens > 0 ? Math.floor(minutes / 15) * 15 + 15 : Math.ceil(minutes / 15) * 15 - 15;
  champ.value = heureDe(Math.min(1425, Math.max(0, suivant)));
  champ.dispatchEvent(new Event("change", { bubbles: true }));
});

// Si l'onglet est fermé juste après une saisie, on n'attend pas la fin de la pause.
window.addEventListener("pagehide", () => {
  if (!minuterie) return;
  clearTimeout(minuterie);
  minuterie = null;
  ecrireFichier();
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
