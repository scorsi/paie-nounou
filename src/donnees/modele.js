// Structure des données enregistrées, contrôle et remise à niveau d'un fichier chargé.

import { BAREMES } from "../config/baremes.js";
import { CONTRAT, INDEMNITES } from "../config/contrat.js";

export const VERSION = 1;

export function copie(valeur) {
  return JSON.parse(JSON.stringify(valeur));
}

export function parametresParDefaut() {
  return copie({
    // adresseDeclaration : code postal et ville du centre Pajemploi, rappelés sur le bulletin
    employeur: { nom: "", adresse: "", numeroPajemploi: "", adresseDeclaration: "", ville: "" },
    salarie: {
      nom: "", adresse: "", numeroSalarie: "", numeroSecu: "",
      emploi: "Assistant(e) maternel(le) agréé(e)",
      tauxPas: 0, // taux de prélèvement à la source, en %
    },
    enfant: { nom: "", dateNaissance: "" },
    contrat: CONTRAT,
    indemnites: INDEMNITES,
    // Jours de congés pris sans avoir été saisis dans l'outil (par exemple avant sa
    // mise en service), par année civile où ils ont été pris.
    conges: { prisHorsOutil: {} },
    baremes: BAREMES,
  });
}

/*
 * donnees.jours : { "AAAA-MM-JJ": { statut, arrivee, depart, heuresDeduites, motif, note, … } }
 *                 seuls les jours modifiés sont enregistrés, les autres suivent le contrat.
 * donnees.mois  : { "AAAA-MM": { ajustements: { … }, valide: { le, parametres, resultat, conges } } }
 */
export function nouvellesDonnees() {
  return { version: VERSION, modifieLe: "", parametres: parametresParDefaut(), jours: {}, mois: {} };
}

const estObjet = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function exiger(condition, message) {
  if (!condition) throw new Error("Fichier de données invalide : " + message + ".");
}

// Ajoute à un objet chargé les champs apparus depuis son enregistrement. Un champ
// attendu comme objet mais vide ou d'un autre type est remplacé par sa valeur par défaut.
function completer(cible, modele) {
  Object.keys(modele).forEach((cle) => {
    const defaut = modele[cle];
    if (estObjet(defaut)) {
      if (!estObjet(cible[cle])) cible[cle] = copie(defaut);
      else completer(cible[cle], defaut);
    } else if (cible[cle] === undefined) {
      cible[cle] = copie(defaut);
    }
  });
  return cible;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/*
 * Les premières versions n'avaient qu'une grille d'entretien, sans date
 * (indemnites.entretien). Elle devient la grille en vigueur depuis décembre 2026,
 * précédée des grilles antérieures fournies avec l'outil. Dans l'instantané d'un
 * mois validé, elle reste seule : c'est celle qui a servi au calcul.
 */
function migrerEntretien(parametres, instantane) {
  const ind = parametres.indemnites;
  if (!estObjet(ind)) return;
  const ancienne = ind.entretien;
  if (!Array.isArray(ind.grillesEntretien) && estObjet(ancienne) && Array.isArray(ancienne.paliers)) {
    ind.grillesEntretien = instantane
      ? [{ ...ancienne, depuis: "2000-01-01" }]
      : [...copie(INDEMNITES.grillesEntretien.slice(0, -1)), { ...ancienne, depuis: "2026-12-01" }];
  }
  delete ind.entretien;
}

function completerParametres(parametres, modele, instantane = false) {
  migrerEntretien(parametres, instantane);
  // L'ancien suivi des congés, par période du 1er juin au 31 mai, est abandonné :
  // ses jours « déjà pris » n'ont pas le même sens dans le suivi par année civile.
  if (estObjet(parametres.conges)) delete parametres.conges.prisNonSaisis;
  // Dans le planning, « null » veut dire « jour non prévu » : on le conserve.
  // Un jour absent du fichier, lui, reçoit l'horaire par défaut.
  const saisi = estObjet(parametres.contrat) && estObjet(parametres.contrat.planning) ? { ...parametres.contrat.planning } : {};
  completer(parametres, modele);
  for (let j = 1; j <= 7; j++) {
    if (!(j in saisi)) continue;
    const plage = saisi[j];
    parametres.contrat.planning[j] = estObjet(plage) && typeof plage.debut === "string" && typeof plage.fin === "string" ? plage : null;
  }
  if (!Array.isArray(parametres.baremes) || !parametres.baremes.length) parametres.baremes = copie(BAREMES);
  parametres.baremes.forEach((b) => {
    exiger(estObjet(b) && DATE.test(b.depuis), "un barème n'a pas de date d'effet");
    exiger(Array.isArray(b.cotisations) && b.cotisations.every(estObjet), "un barème n'a pas de liste de cotisations");
  });
  const grilles = parametres.indemnites.grillesEntretien;
  if (!Array.isArray(grilles) || !grilles.length) parametres.indemnites.grillesEntretien = copie(INDEMNITES.grillesEntretien);
  parametres.indemnites.grillesEntretien.forEach((g) => {
    exiger(estObjet(g) && DATE.test(g.depuis), "une grille d'entretien n'a pas de date d'effet");
    exiger(Array.isArray(g.paliers) && g.paliers.every(estObjet), "une grille d'entretien est illisible");
  });
}

// Contrôle un contenu chargé (stockage du navigateur, fichier lié ou import) et le
// met au format courant. Lève une erreur sans rien modifier d'autre si le contenu
// n'est pas exploitable : l'appelant garde alors ses données.
export function normaliser(contenu) {
  exiger(estObjet(contenu) && estObjet(contenu.parametres), "ce n'est pas un fichier de l'outil");
  exiger(!(Number(contenu.version) > VERSION), "il vient d'une version plus récente de l'outil");
  const donnees = copie(contenu);
  const modele = nouvellesDonnees();

  completerParametres(donnees.parametres, modele.parametres);
  donnees.version = VERSION;
  if (typeof donnees.modifieLe !== "string") donnees.modifieLe = "";

  if (donnees.jours === undefined) donnees.jours = {};
  if (donnees.mois === undefined) donnees.mois = {};
  exiger(estObjet(donnees.jours) && Object.values(donnees.jours).every(estObjet), "les jours saisis sont illisibles");
  exiger(estObjet(donnees.mois) && Object.values(donnees.mois).every(estObjet), "les mois sont illisibles");

  Object.values(donnees.mois).forEach((m) => {
    if (m.ajustements !== undefined && !estObjet(m.ajustements)) m.ajustements = {};
    if (m.valide === undefined) return;
    exiger(estObjet(m.valide) && estObjet(m.valide.parametres), "un mois validé est illisible");
    // Les premières versions de l'outil ne figeaient que les paramètres, et
    // arrondissaient les heures autrement. Un tel mois ne peut pas être restitué
    // à l'identique : il est rouvert, ses saisies sont conservées.
    if (m.valide.resultat === undefined) {
      delete m.valide;
      return;
    }
    completerParametres(m.valide.parametres, modele.parametres, true);
    const r = m.valide.resultat;
    exiger(estObjet(r) && Array.isArray(r.jours) && estObjet(r.totaux) && estObjet(r.remuneration) && estObjet(r.cotisations) && estObjet(r.pajemploi),
      "le résultat d'un mois validé est illisible");
  });
  return donnees;
}

/*
 * Complément d'historique : un fichier { complement: true, jours, mois } apporte
 * des mois entiers (en général validés, avec les paramètres de leur époque) à
 * ajouter aux données en place. Les paramètres courants ne sont pas touchés, et
 * un mois qui existe déjà n'est jamais remplacé.
 * Renvoie les nouvelles données, les mois ajoutés et les mois ignorés.
 */
export function fusionner(donnees, complement) {
  exiger(estObjet(complement) && complement.complement === true, "ce n'est pas un complément d'historique");
  const apport = normaliser({ version: complement.version, parametres: {}, jours: complement.jours, mois: complement.mois });
  const resultat = copie(donnees);
  const moisDe = (d) => new Set([...Object.keys(d.mois), ...Object.keys(d.jours).map((date) => date.slice(0, 7))]);
  const presents = moisDe(donnees);
  const ajoutes = [], ignores = [];

  [...moisDe(apport)].sort().forEach((cle) => {
    exiger(/^\d{4}-\d{2}$/.test(cle), "un mois du complément est mal nommé");
    if (presents.has(cle)) {
      ignores.push(cle);
      return;
    }
    ajoutes.push(cle);
    Object.keys(apport.jours).forEach((date) => {
      if (date.slice(0, 7) === cle) resultat.jours[date] = apport.jours[date];
    });
    const mois = apport.mois[cle];
    if (!mois) return;
    // Un mois validé venu d'ailleurs n'a pas forcément les identités : on reprend celles en place.
    if (mois.valide) {
      ["employeur", "salarie", "enfant"].forEach((bloc) => {
        Object.keys(donnees.parametres[bloc]).forEach((champ) => {
          const valeur = mois.valide.parametres[bloc][champ];
          if (champ !== "tauxPas" && (valeur === "" || valeur === undefined)) mois.valide.parametres[bloc][champ] = donnees.parametres[bloc][champ];
        });
      });
    }
    resultat.mois[cle] = mois;
  });
  return { donnees: resultat, ajoutes, ignores };
}
