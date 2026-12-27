// Lecture des paramètres : contrat applicable, barème en vigueur, mensualisation.

import { jourSemaine } from "./dates.js";
import { minutesDe } from "./unites.js";

export const STATUTS = {
  ACCUEIL: "accueil",
  ABSENCE_PAYEE: "absence_payee",
  ABSENCE_DEDUITE: "absence_deduite",
  CONGE_PAYE: "conge_paye",
  FERIE: "ferie",
  REPOS: "repos",
  HORS_CONTRAT: "hors_contrat",
};

// Statuts qu'on peut saisir pour un jour ; "hors_contrat" est déduit de la date de début.
const SAISISSABLES = [STATUTS.ACCUEIL, STATUTS.ABSENCE_PAYEE, STATUTS.ABSENCE_DEDUITE, STATUTS.CONGE_PAYE, STATUTS.FERIE, STATUTS.REPOS];

export function statutValide(statut) {
  return SAISISSABLES.includes(statut);
}

// Date de début du contrat, ou "" si elle n'est pas renseignée correctement.
export function debutContrat(contrat) {
  return /^\d{4}-\d{2}-\d{2}$/.test(contrat.dateDebut || "") ? contrat.dateDebut : "";
}

// Un mois validé garde les paramètres du jour de sa validation.
export function parametresPour(donnees, cle) {
  const m = donnees.mois && donnees.mois[cle];
  return (m && m.valide && m.valide.parametres) || donnees.parametres;
}

// Barème en vigueur à une date : le plus récent dont la date d'effet est passée.
// S'il n'y en a aucun, le plus ancien est renvoyé : l'appelant le signale.
export function baremePour(baremes, date) {
  const tries = (baremes || []).slice().sort((a, b) => (a.depuis < b.depuis ? -1 : 1));
  let choisi = tries[0] || null;
  tries.forEach((b) => {
    if (b.depuis <= date) choisi = b;
  });
  return choisi;
}

// Grille d'indemnité d'entretien en vigueur à une date. Comme pour les barèmes,
// la plus ancienne est renvoyée s'il n'y en a aucune en vigueur.
export function grilleEntretien(indemnites, date) {
  const grilles = ((indemnites && indemnites.grillesEntretien) || []).slice().sort((a, b) => (a.depuis < b.depuis ? -1 : 1));
  let choisie = grilles[0] || null;
  grilles.forEach((g) => {
    if (g.depuis <= date) choisie = g;
  });
  return choisie || { depuis: "", forfait: 0, paliers: [], pasAuDela: 0 };
}

function plage(contrat, jour) {
  const p = contrat.planning && contrat.planning[jour];
  if (!p) return null;
  const debut = minutesDe(p.debut), fin = minutesDe(p.fin);
  if (debut === null || fin === null || fin <= debut) return null;
  return { debut, fin };
}

export function plagePrevue(contrat, date) {
  return plage(contrat, jourSemaine(date));
}

// Salaire mensualisé en année complète : taux × heures par semaine × 52 / 12
export function mensualisation(contrat) {
  let hebdoMin = 0, joursSemaine = 0, premierePlage = null;
  for (let j = 1; j <= 7; j++) {
    const p = plage(contrat, j);
    if (!p) continue;
    hebdoMin += p.fin - p.debut;
    joursSemaine++;
    if (!premierePlage) premierePlage = p;
  }
  const taux10k = Math.round((Number(contrat.tauxHoraireBrut) || 0) * 10000);
  return {
    hebdoMin,
    joursSemaine,
    premierePlage,
    heuresMensuellesMin: (hebdoMin * 52) / 12,
    joursMensuels: (joursSemaine * 52) / 12,
    taux10k,
    salaire: Math.round((hebdoMin * 52 * taux10k) / (12 * 6000)),
  };
}
