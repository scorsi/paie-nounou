// Congés payés : compteurs du bulletin et aide au calcul de l'indemnité.
// Le suivi se fait par année civile.

import { cleMois, iso, joursDansMois } from "./dates.js";
import { montantMinutes } from "./unites.js";
import { STATUTS, debutContrat, mensualisation, parametresPour } from "./contrat.js";
import { calculerMois } from "./mois.js";

const JOURS_PAR_MOIS = 2.5;
const PLAFOND_ANNUEL = 30;

// Nombre de mois de l'année couverts par le contrat, jusqu'au mois « jusquA » inclus.
function moisTravailles(debut, annee, jusquA = 12) {
  let n = 0;
  for (let m = 1; m <= jusquA; m++) {
    if (!debut || iso(annee, m, joursDansMois(annee, m)) >= debut) n++;
  }
  return n;
}

/*
 * Compteurs affichés sur le bulletin, par année civile : l'année précédente et
 * l'année en cours.
 *
 *  - Acquis : 2,5 jours par mois travaillé dans l'année, 30 au maximum.
 *  - Pris   : un jour par jour marqué « Congé payé », jusqu'à la fin du mois du
 *             bulletin, plus les jours pris sans avoir été saisis dans l'outil
 *             (paramètre, par année).
 *  - Les jours pris soldent d'abord l'année la plus ancienne, puis la suivante.
 *
 * C'est un registre tenu depuis le début du contrat : rien ne repart de zéro
 * en cours de route.
 */
export function compteursConges(donnees, annee, mois) {
  const cle = cleMois(annee, mois);
  const fige = donnees.mois && donnees.mois[cle] && donnees.mois[cle].valide;
  // Un instantané d'avant le passage à l'année civile n'a pas de champ « annee » : il est recalculé.
  if (fige && fige.conges && fige.conges.annee !== undefined) return fige.conges;

  // Le registre est global : il se lit dans les paramètres courants, pas dans ceux d'un mois validé.
  const debut = debutContrat(donnees.parametres.contrat) || debutContrat(parametresPour(donnees, cle).contrat);
  const horsOutil = (donnees.parametres.conges && donnees.parametres.conges.prisHorsOutil) || {};
  const finMois = iso(annee, mois, joursDansMois(annee, mois));

  const poses = Object.keys(donnees.jours || {}).filter((date) => date <= finMois && donnees.jours[date].statut === STATUTS.CONGE_PAYE);
  let pris = poses.length;
  const anneesConnues = [annee - 1];
  Object.keys(horsOutil).forEach((an) => {
    const jours = Number(horsOutil[an]) || 0;
    if (+an > annee || !jours) return;
    pris += jours;
    anneesConnues.push(+an);
  });
  poses.forEach((date) => anneesConnues.push(+date.slice(0, 4)));

  // Première année du registre : celle du début du contrat, ou à défaut la plus ancienne connue.
  const premiere = debut ? Math.min(+debut.slice(0, 4), annee) : Math.min(...anneesConnues);
  const registre = {};
  let aImputer = pris;
  for (let an = premiere; an <= annee; an++) {
    const n = moisTravailles(debut, an, an === annee ? mois : 12);
    const acquis = Math.min(PLAFOND_ANNUEL, JOURS_PAR_MOIS * n);
    // La dernière année absorbe le reliquat : des jours pris par anticipation donnent un reste négatif.
    const imputes = an === annee ? aImputer : Math.min(acquis, aImputer);
    aImputer -= imputes;
    registre[an] = { mois: n, acquis, pris: imputes, reste: acquis - imputes };
  }

  const vide = { mois: 0, acquis: 0, pris: 0, reste: 0 };
  const n1 = { ...(registre[annee - 1] || vide) };
  // Un reliquat d'années plus anciennes, s'il en reste, s'ajoute à celui de l'année précédente.
  for (let an = premiere; an < annee - 1; an++) n1.reste += registre[an].reste;
  return { annee, n1, enCours: registre[annee] };
}

/*
 * Aide au calcul de l'indemnité de congés payés d'une année civile close : on
 * retient le plus favorable entre le maintien de salaire et le dixième du brut
 * de l'année. En année complète le maintien est déjà versé avec le salaire :
 * seul le complément éventuel reste à payer.
 */
export function aideCongesPayes(donnees, annee) {
  const contrat = donnees.parametres.contrat;
  const debut = debutContrat(contrat);
  const datesSaisies = Object.keys(donnees.jours || {});
  let brutReference = 0, moisSaisis = 0, moisComptes = 0;
  for (let m = 1; m <= 12; m++) {
    if (debut && iso(annee, m, joursDansMois(annee, m)) < debut) continue;
    const cle = cleMois(annee, m);
    moisComptes++;
    brutReference += calculerMois(donnees, annee, m).remuneration.brut;
    if ((donnees.mois && donnees.mois[cle]) || datesSaisies.some((d) => d.slice(0, 7) === cle)) moisSaisis++;
  }
  const mens = mensualisation(contrat);
  const joursAcquis = Math.min(PLAFOND_ANNUEL, JOURS_PAR_MOIS * moisComptes);
  // Maintien : le salaire des semaines de congé acquises, à raison de 5 jours posés par semaine
  const maintien = montantMinutes((joursAcquis * mens.hebdoMin) / (mens.joursSemaine || 5), mens.taux10k, 0);
  const dixieme = Math.round(brutReference / 10);
  return {
    annee,
    debut: iso(annee, 1, 1),
    fin: iso(annee, 12, 31),
    moisComptes, moisSaisis, joursAcquis, brutReference, dixieme, maintien,
    complement: Math.max(0, dixieme - maintien),
  };
}
