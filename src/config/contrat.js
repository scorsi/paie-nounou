/*
 * CONTRAT — valeurs proposées à la première ouverture de l'outil.
 * Elles se modifient ensuite dans l'écran « Paramètres », sans toucher au code.
 */

const JOURNEE = { debut: "10:00", fin: "17:00" };

export const CONTRAT = {
  dateDebut: "", // "AAAA-MM-JJ", vide = non renseignée
  tauxHoraireBrut: 4.4803, // euros par heure

  // Horaires prévus au contrat. 1 = lundi … 7 = dimanche, null = jour non prévu.
  planning: { 1: JOURNEE, 2: JOURNEE, 3: JOURNEE, 4: JOURNEE, 5: JOURNEE, 6: null, 7: null },

  seuilHeuresMajorees: 45, // heures par semaine ; la majoration commence à l'heure suivante (la 46e)
  tauxMajoration: 10, // % de majoration au-delà du seuil
  tauxMajorationComplementaires: 0, // % de majoration entre le contrat et le seuil
  majorationFerie: 10, // % pour un jour férié travaillé (le 1er mai est toujours à 100 %)
  modeReglement: "Virement bancaire",
};

/*
 * Grilles d'indemnité d'entretien, selon la durée de présence de l'enfant.
 * Une grille s'applique à partir de sa date « depuis », jusqu'à la grille suivante.
 *   forfait   : montant sous le premier palier
 *   paliers   : montant à partir d'une durée de présence, en minutes
 *   pasAuDela : supplément par quart d'heure au-delà du dernier palier (0 = aucun)
 */

// Jusqu'en octobre 2026 : 3,40 € par jour d'accueil, quelle que soit la durée.
const GRILLE_FORFAITAIRE = { depuis: "2026-01-01", forfait: 3.4, paliers: [], pasAuDela: 0 };

// En novembre 2026 : moins de 9 h 3,40 €, de 9 h à 10 h 3,92 €, 10 h et plus 4,35 €.
const GRILLE_PAR_PALIERS = {
  depuis: "2026-11-01",
  forfait: 3.4,
  paliers: [{ minutes: 540, montant: 3.92 }, { minutes: 600, montant: 4.35 }],
  pasAuDela: 0,
};

// Depuis décembre 2026, au quart d'heure : moins de 8 h 3,40 €, 8 h 3,52 €,
// puis + 0,11 € par quart d'heure (5,50 € à 12 h 30).
const PALIERS_QUART_HEURE = [];
for (let k = 0; k <= 18; k++) {
  PALIERS_QUART_HEURE.push({ minutes: 480 + 15 * k, montant: (352 + 11 * k) / 100 });
}
const GRILLE_AU_QUART_HEURE = { depuis: "2026-12-01", forfait: 3.4, paliers: PALIERS_QUART_HEURE, pasAuDela: 0.11 };

export const INDEMNITES = {
  grillesEntretien: [GRILLE_FORFAITAIRE, GRILLE_PAR_PALIERS, GRILLE_AU_QUART_HEURE],
  repas: 0, // euros par jour d'accueil (0 = repas fournis par les parents)
  gouter: 0, // euros par jour d'accueil
  km: 0, // euros par kilomètre
};
