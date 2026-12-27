// Conversions. Conventions du moteur : montants en centimes entiers,
// durées en minutes entières, heures au format "HH:MM".

import { deux } from "./dates.js";

export function minutesDe(heure) {
  if (typeof heure !== "string" || !/^\d{1,2}:\d{2}$/.test(heure)) return null;
  const p = heure.split(":");
  return +p[0] * 60 + +p[1];
}

export function heureDe(minutes) {
  return deux(Math.floor(minutes / 60)) + ":" + deux(minutes % 60);
}

export function centimes(euros) {
  return Math.round((Number(euros) || 0) * 100);
}

// minutes × taux horaire (en dix-millièmes d'euro) × (100 + majoration) %  →  centimes
export function montantMinutes(minutes, taux10k, majoration) {
  return Math.round((minutes * taux10k * (100 + (Number(majoration) || 0))) / 600000);
}

// base en centimes × taux en %  →  centimes
export function pourcentage(base, taux) {
  return Math.round((base * Math.round((Number(taux) || 0) * 1000)) / 100000);
}

// Valeur d'un champ facultatif : null si rien n'a été saisi.
export function nombreSaisi(valeur) {
  return valeur === "" || valeur === null || valeur === undefined || isNaN(Number(valeur)) ? null : Number(valeur);
}

// Présence de l'enfant au quart d'heure : l'arrivée est ramenée au quart d'heure
// précédent, le départ au quart d'heure suivant.
export function arrondirArrivee(minutes) {
  return Math.floor(minutes / 15) * 15;
}

export function arrondirDepart(minutes) {
  return Math.min(Math.ceil(minutes / 15) * 15, 1425);
}
