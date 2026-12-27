// Congés payés : compteurs du bulletin et aide au calcul de l'indemnité.
// La période de référence va du 1er juin au 31 mai.

import { ajouterJours, cleMois, iso, joursDansMois } from "./dates.js";
import { montantMinutes } from "./unites.js";
import { STATUTS, debutContrat, mensualisation, parametresPour } from "./contrat.js";
import { calculerMois } from "./mois.js";

// Année du 1er juin qui ouvre la période de référence contenant le mois donné
export function debutPeriode(annee, mois) {
  return mois >= 6 ? annee : annee - 1;
}

// Les douze mois d'une période de référence, de juin à mai
function moisDeLaPeriode(anneeDebut) {
  const liste = [];
  for (let i = 0; i < 12; i++) {
    const annee = anneeDebut + (i >= 7 ? 1 : 0), mois = ((5 + i) % 12) + 1;
    liste.push({ annee, mois, premier: iso(annee, mois, 1), dernier: iso(annee, mois, joursDansMois(annee, mois)) });
  }
  return liste;
}

// Vrai si le contrat a commencé au plus tard pendant ce mois
function dansContrat(contrat, m) {
  const debut = debutContrat(contrat);
  return !(debut && m.dernier < debut);
}

/*
 * Compteurs affichés sur le bulletin : 2,5 jours ouvrables acquis par mois,
 * 30 au maximum. Les jours pris depuis le 1er juin soldent d'abord la période
 * précédente (N-1), puis sont pris par anticipation sur la période en cours.
 * Un jour posé dans l'outil est converti en jours ouvrables (une semaine
 * complète de congé = 6 jours ouvrables).
 */
export function compteursConges(donnees, annee, mois) {
  const fige = donnees.mois && donnees.mois[cleMois(annee, mois)] && donnees.mois[cleMois(annee, mois)].valide;
  if (fige && fige.conges) return fige.conges;

  const params = parametresPour(donnees, cleMois(annee, mois));
  const contrat = params.contrat;
  const anneePeriode = debutPeriode(annee, mois);
  const finMois = iso(annee, mois, joursDansMois(annee, mois));
  const joursSemaine = mensualisation(contrat).joursSemaine || 5;

  let poses = 0;
  for (let date = iso(anneePeriode, 6, 1); date <= finMois; date = ajouterJours(date, 1)) {
    const saisie = donnees.jours && donnees.jours[date];
    if (saisie && saisie.statut === STATUTS.CONGE_PAYE) poses++;
  }
  const nonSaisis = Number(params.conges && params.conges.prisNonSaisis && params.conges.prisNonSaisis[anneePeriode]) || 0;
  const pris = Math.round((poses * 12) / joursSemaine) / 2 + nonSaisis;

  const moisN1 = moisDeLaPeriode(anneePeriode - 1).filter((m) => dansContrat(contrat, m)).length;
  const moisEnCours = moisDeLaPeriode(anneePeriode).filter((m) => m.premier <= finMois && dansContrat(contrat, m)).length;
  const acquisN1 = Math.min(30, Math.ceil(2.5 * moisN1));
  const acquisEnCours = Math.min(30, 2.5 * moisEnCours);
  const prisN1 = Math.min(acquisN1, pris);
  return {
    anneePeriode,
    n1: { mois: moisN1, acquis: acquisN1, pris: prisN1, reste: acquisN1 - prisN1 },
    enCours: { mois: moisEnCours, acquis: acquisEnCours, pris: pris - prisN1, reste: acquisEnCours - (pris - prisN1) },
  };
}

/*
 * Aide au calcul de l'indemnité de congés payés de la période close au 31 mai :
 * on retient le plus favorable entre le maintien de salaire et le dixième du
 * brut de la période. En année complète le maintien est déjà versé avec le
 * salaire : seul le complément éventuel reste à payer.
 */
export function aideCongesPayes(donnees, anneeFin) {
  const contrat = donnees.parametres.contrat;
  const datesSaisies = Object.keys(donnees.jours || {});
  let brutReference = 0, moisSaisis = 0, moisComptes = 0;
  moisDeLaPeriode(anneeFin - 1).filter((m) => dansContrat(contrat, m)).forEach((m) => {
    const cle = cleMois(m.annee, m.mois);
    moisComptes++;
    brutReference += calculerMois(donnees, m.annee, m.mois).remuneration.brut;
    if ((donnees.mois && donnees.mois[cle]) || datesSaisies.some((d) => d.slice(0, 7) === cle)) moisSaisis++;
  });
  const mens = mensualisation(contrat);
  const joursAcquis = Math.min(30, Math.ceil(2.5 * moisComptes));
  const maintien = montantMinutes((joursAcquis * mens.hebdoMin) / 6, mens.taux10k, 0);
  const dixieme = Math.round(brutReference / 10);
  return {
    debut: iso(anneeFin - 1, 6, 1),
    fin: iso(anneeFin, 5, 31),
    moisComptes, moisSaisis, joursAcquis, brutReference, dixieme, maintien,
    complement: Math.max(0, dixieme - maintien),
  };
}
