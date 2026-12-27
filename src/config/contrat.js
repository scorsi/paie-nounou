/*
 * CONTRAT — valeurs proposées à la première ouverture de l'outil.
 * Elles se modifient ensuite dans l'écran « Paramètres », sans toucher au code.
 */

const JOURNEE = { debut: "10:00", fin: "17:00" };

export const CONTRAT = {
  type: "CDI", // "CDI" ou "CDD"
  dateDebut: "", // "AAAA-MM-JJ", vide = non renseignée
  dateFin: "",
  tauxHoraireBrut: 4.4803, // euros par heure

  // Horaires prévus au contrat. 1 = lundi … 7 = dimanche, null = jour non prévu.
  planning: { 1: JOURNEE, 2: JOURNEE, 3: JOURNEE, 4: JOURNEE, 5: JOURNEE, 6: null, 7: null },

  arrondiTravailMinutes: 60, // 60 = toute heure de travail entamée est due ; 15 = au quart d'heure
  seuilHeuresMajorees: 45, // heures par semaine au-delà desquelles les heures sont majorées
  tauxMajoration: 10, // % de majoration au-delà du seuil
  tauxMajorationComplementaires: 0, // % de majoration entre le contrat et le seuil
  majorationFerie: 10, // % pour un jour férié travaillé (le 1er mai est toujours à 100 %)
  modeReglement: "Virement bancaire",
};

// Grille d'entretien : selon la durée de présence de l'enfant, au quart d'heure.
//   moins de 8 h : 3,40 €    8 h : 3,52 €    puis + 0,11 € par quart d'heure
const PALIERS_ENTRETIEN = [];
for (let k = 0; k <= 18; k++) {
  PALIERS_ENTRETIEN.push({ minutes: 480 + 15 * k, montant: (352 + 11 * k) / 100 });
}

export const INDEMNITES = {
  entretien: {
    forfait: 3.4, // sous le premier palier
    paliers: PALIERS_ENTRETIEN, // de 8 h (3,52 €) à 12 h 30 (5,50 €)
    pasAuDela: 0.11, // par quart d'heure au-delà du dernier palier
  },
  repas: 0, // euros par jour d'accueil (0 = repas fournis par les parents)
  gouter: 0, // euros par jour d'accueil
  km: 0, // euros par kilomètre
};
