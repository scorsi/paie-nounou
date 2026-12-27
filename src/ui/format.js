// Mise en forme des valeurs pour l'affichage.

import { deux, jourSemaine } from "../calcul/index.js";

export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const JOURS = ["", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
export const JOURS_LONGS = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

const ECHAPPEMENTS = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

// Échappe un texte avant de l'insérer dans du HTML.
export function h(valeur) {
  return String(valeur ?? "").replace(/[&<>"']/g, (c) => ECHAPPEMENTS[c]);
}

export function nombre(n, decimales = 2) {
  return Number(n).toLocaleString("fr-FR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

// Deux décimales, tronquées et non arrondies : 3,988 → "3,98". Sert à afficher sur
// le bulletin des valeurs qui ont plus de deux décimales (taux horaire, heures lissées).
export function tronque(n) {
  // On passe par un arrondi au millionième pour qu'un 1,15 stocké 1,1499999 reste 1,15.
  return nombre(Math.trunc(Math.round(Number(n) * 1e6) / 1e4) / 100);
}

// centimes → "1 234,56 €"
export function euros(centimes) {
  return nombre(centimes / 100) + " €";
}

// 6.9 → "6,90 %", 0.016 → "0,016 %"
export function taux(t) {
  return Number(t).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + " %";
}

// minutes → "7h15"
export function duree(minutes) {
  return Math.floor(minutes / 60) + "h" + deux(minutes % 60);
}

// minutes → nombre d'heures : "8" ou "8,25"
export function heures(minutes) {
  return minutes % 60 === 0 ? String(minutes / 60) : nombre(minutes / 60);
}

// "2026-12-25" → "25/12/2026". Toute autre valeur donne une chaîne vide : le
// résultat peut donc être inséré tel quel dans la page.
export function dateFr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}

export function titreMois(annee, mois) {
  const nom = MOIS[mois - 1];
  return nom.charAt(0).toUpperCase() + nom.slice(1) + " " + annee;
}

// Vrai si seuls un samedi et un dimanche séparent les deux dates (ou rien).
function seSuivent(avant, apres) {
  const ecart = Math.round((Date.parse(apres) - Date.parse(avant)) / 86400000);
  return ecart === 1 || (ecart === 3 && jourSemaine(avant) === 5);
}

// Regroupe des dates en périodes : "du 28/12 au 31/12 inclus". Seul un week-end ne coupe pas
// la période. « inclus » lève le doute sur le dernier jour, qui fait partie de la période.
export function periodes(dates) {
  const groupes = [];
  dates.slice().sort().forEach((date) => {
    const dernier = groupes[groupes.length - 1];
    if (dernier && seSuivent(dernier.fin, date)) dernier.fin = date;
    else groupes.push({ debut: date, fin: date });
  });
  const court = (d) => d.slice(8) + "/" + d.slice(5, 7);
  return groupes.map((g) => (g.debut === g.fin ? "le " + court(g.debut) : "du " + court(g.debut) + " au " + court(g.fin) + " inclus")).join(", ");
}
