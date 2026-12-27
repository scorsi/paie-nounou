// Structure des données enregistrées, et remise à niveau d'un fichier chargé.

import { BAREMES } from "../config/baremes.js";
import { CONTRAT, INDEMNITES } from "../config/contrat.js";

export function copie(valeur) {
  return JSON.parse(JSON.stringify(valeur));
}

export function parametresParDefaut() {
  return copie({
    employeur: { nom: "", adresse: "", numeroPajemploi: "", ville: "" },
    salarie: {
      nom: "", adresse: "", numeroSalarie: "", numeroSecu: "",
      emploi: "Assistant(e) maternel(le) agréé(e)",
      tauxPas: 0, // taux de prélèvement à la source, en %
    },
    enfant: { nom: "", dateNaissance: "" },
    contrat: CONTRAT,
    indemnites: INDEMNITES,
    // Jours ouvrables de congés déjà pris et non saisis dans l'outil, par période
    // de référence (clé = année du 1er juin qui ouvre la période).
    conges: { prisNonSaisis: {} },
    baremes: BAREMES,
  });
}

/*
 * donnees.jours : { "AAAA-MM-JJ": { statut, arrivee, depart, heuresDeduites, motif, note, … } }
 *                 seuls les jours modifiés sont enregistrés, les autres suivent le contrat.
 * donnees.mois  : { "AAAA-MM": { ajustements: { … }, valide: { le, parametres } } }
 */
export function nouvellesDonnees() {
  return { version: 1, modifieLe: "", parametres: parametresParDefaut(), jours: {}, mois: {} };
}

// Ajoute à un objet chargé les champs apparus depuis son enregistrement.
function completer(cible, modele) {
  Object.keys(modele).forEach((cle) => {
    const defaut = modele[cle];
    if (cible[cle] === undefined) cible[cle] = copie(defaut);
    else if (defaut && typeof defaut === "object" && !Array.isArray(defaut) && cible[cle] && typeof cible[cle] === "object") completer(cible[cle], defaut);
  });
  return cible;
}

export function normaliser(donnees) {
  if (!donnees || typeof donnees !== "object" || !donnees.parametres || typeof donnees.parametres !== "object") {
    throw new Error("Ce fichier n'est pas un fichier de données de l'application.");
  }
  completer(donnees, nouvellesDonnees());
  if (!Array.isArray(donnees.parametres.baremes) || !donnees.parametres.baremes.length) {
    donnees.parametres.baremes = copie(BAREMES);
  }
  return donnees;
}
