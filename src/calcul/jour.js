// Calcul d'une journée, et répartition hebdomadaire des heures en plus.

import { ajouterJours, jourSemaine, lundiDe, nomFerie } from "./dates.js";
import { arrondirArrivee, arrondirDepart, centimes, heureDe, minutesDe, nombreSaisi } from "./unites.js";
import { STATUTS, debutContrat, grilleEntretien, mensualisation, parametresPour, plagePrevue, statutValide } from "./contrat.js";

const PLANCHER_ENTRETIEN = 265; // centimes par jour, article 114.1 de la convention

// Indemnité d'entretien selon la durée de présence de l'enfant, d'après une grille.
export function indemniteEntretien(presenceMin, entretien) {
  if (presenceMin <= 0) return 0;
  const paliers = (entretien.paliers || []).slice().sort((a, b) => a.minutes - b.minutes);
  if (!paliers.length || presenceMin < paliers[0].minutes) return centimes(entretien.forfait);
  const dernier = paliers[paliers.length - 1];
  if (presenceMin > dernier.minutes) {
    const quarts = Math.ceil((presenceMin - dernier.minutes) / 15);
    return centimes(dernier.montant) + quarts * centimes(entretien.pasAuDela);
  }
  let montant = paliers[0].montant;
  paliers.forEach((p) => {
    if (p.minutes <= presenceMin) montant = p.montant;
  });
  return centimes(montant);
}

// Minimum conventionnel : 90 % du minimum garanti pour 9 h, au prorata de la
// présence, arrondi au centime supérieur, avec un plancher de 2,65 € par jour.
export function entretienMinimum(presenceMin, minimumGaranti) {
  if (presenceMin <= 0 || !minimumGaranti) return 0;
  return Math.max(PLANCHER_ENTRETIEN, Math.ceil((9 * centimes(minimumGaranti) * presenceMin) / 5400));
}

/*
 * Règles du contrat :
 *  - les heures prévues sont dues, même si l'enfant arrive plus tard ou part plus tôt ;
 *  - le travail commence à l'arrivée si elle est avant l'heure prévue, et finit au
 *    départ s'il est après ;
 *  - arrivée et départ sont comptés au quart d'heure ; aucun autre arrondi.
 */
export function calculerJour(date, saisie, params) {
  const contrat = params.contrat;
  const s = saisie || {};
  const prevu = plagePrevue(contrat, date);
  const prevuMin = prevu ? prevu.fin - prevu.debut : 0;
  const ferie = nomFerie(date);

  let statut = statutValide(s.statut) ? s.statut : prevu ? (ferie ? STATUTS.FERIE : STATUTS.ACCUEIL) : STATUTS.REPOS;
  const debut = debutContrat(contrat);
  if (debut && date < debut) statut = STATUTS.HORS_CONTRAT;

  const jour = {
    date,
    jourSemaine: jourSemaine(date),
    ferie,
    statut,
    prevu: prevu ? { debut: heureDe(prevu.debut), fin: heureDe(prevu.fin) } : null,
    prevuMin,
    arrivee: "",
    depart: "",
    presenceMin: 0, // présence de l'enfant, base de l'indemnité d'entretien
    travailMin: 0, // heures de travail payées ce jour-là
    payeMin: 0, // heures prévues payées sans accueil : férié chômé, congé payé, absence rémunérée
    supMin: 0, // heures au-delà du prévu, avant répartition complémentaires / majorées
    complementairesMin: 0,
    majoreesMin: 0,
    deduitMin: 0,
    entretien: 0,
    repas: 0,
    gouter: 0,
    km: 0,
    kmNombre: 0,
    majorationFerie: 0,
    motif: typeof s.motif === "string" ? s.motif : "",
    note: typeof s.note === "string" ? s.note : "",
    anomalie: "",
  };

  if (statut === STATUTS.ACCUEIL) {
    const mens = mensualisation(contrat);
    const reference = prevu || mens.premierePlage || { debut: 540, fin: 1020 };
    const arriveeSaisie = minutesDe(s.arrivee), departSaisi = minutesDe(s.depart);
    const arrivee = arrondirArrivee(arriveeSaisie === null ? reference.debut : arriveeSaisie);
    const depart = arrondirDepart(departSaisi === null ? reference.fin : departSaisi);
    jour.arrivee = heureDe(arrivee);
    jour.depart = heureDe(depart);
    if (depart <= arrivee) jour.anomalie = "l'heure de départ est avant l'heure d'arrivée";
    else jour.presenceMin = depart - arrivee;

    const debutTravail = prevu ? Math.min(prevu.debut, arrivee) : arrivee;
    const finTravail = prevu ? Math.max(prevu.fin, depart) : depart;
    jour.travailMin = Math.max(0, finTravail - debutTravail);
    jour.supMin = Math.max(0, jour.travailMin - prevuMin);

    const ind = params.indemnites || {};
    jour.entretien = indemniteEntretien(jour.presenceMin, grilleEntretien(ind, date));
    if (jour.presenceMin > 0) {
      if (s.repas !== false) jour.repas = centimes(ind.repas);
      if (s.gouter !== false) jour.gouter = centimes(ind.gouter);
      jour.kmNombre = Number(s.km) || 0;
      jour.km = Math.round(jour.kmNombre * (Number(ind.km) || 0) * 100);
    }
    if (ferie) {
      const taux = date.slice(5) === "05-01" ? 100 : Number(contrat.majorationFerie) || 0;
      jour.majorationFerie = Math.round((jour.travailMin * mens.taux10k * taux) / 600000);
    }
  } else if (statut === STATUTS.FERIE || statut === STATUTS.CONGE_PAYE || statut === STATUTS.ABSENCE_PAYEE) {
    jour.payeMin = prevuMin;
  }

  // Heures à déduire : absence non rémunérée, ou jour prévu avant le début du contrat.
  const heuresSaisies = nombreSaisi(s.heuresDeduites);
  if (statut === STATUTS.HORS_CONTRAT) jour.deduitMin = prevuMin;
  else if (statut === STATUTS.ABSENCE_DEDUITE) jour.deduitMin = heuresSaisies === null ? prevuMin : Math.round(heuresSaisies * 60);
  else if (statut === STATUTS.ACCUEIL && heuresSaisies) jour.deduitMin = Math.round(heuresSaisies * 60);
  jour.deduitMin = Math.max(0, Math.min(jour.deduitMin, prevuMin));
  return jour;
}

// Heures majorées d'une semaine complète : ce qui dépasse le seuil hebdomadaire,
// pris sur les heures en plus en partant de la fin de la semaine. Les heures
// déduites ne comptent pas dans le total de la semaine.
function repartirSemaine(semaine, seuilMin) {
  let effectif = 0, sup = 0;
  semaine.forEach((j) => {
    effectif += j.travailMin - (j.statut === STATUTS.ACCUEIL ? j.deduitMin : 0);
    sup += j.supMin;
  });
  let aMajorer = Math.min(sup, Math.max(0, effectif - seuilMin));
  for (let i = semaine.length - 1; i >= 0; i--) {
    const j = semaine[i];
    j.majoreesMin = Math.min(j.supMin, aMajorer);
    j.complementairesMin = j.supMin - j.majoreesMin;
    aMajorer -= j.majoreesMin;
  }
}

/*
 * Calcule les jours de [debut, fin], qui forment un mois.
 *
 * Le dépassement des 45 heures ne se connaît qu'à la fin de la semaine. Une
 * semaine à cheval sur deux mois est donc soldée dans le mois où elle se termine :
 *  - dans le premier mois, ses heures en plus sont toutes payées au taux normal ;
 *  - dans le second, si la semaine dépasse le seuil, les heures majorées qui
 *    tombent sur des jours du premier mois ne donnent lieu qu'au supplément de
 *    majoration (« report »), puisqu'elles ont déjà été payées au taux normal.
 * Un mois ne dépend ainsi jamais des saisies d'un mois suivant.
 */
export function calculerJours(donnees, debut, fin) {
  const jours = [];
  let reportMajoreesMin = 0;
  const seuilMin = (Number(parametresPour(donnees, debut.slice(0, 7)).contrat.seuilHeuresMajorees) || 45) * 60;

  for (let lundi = lundiDe(debut); lundi <= fin; lundi = ajouterJours(lundi, 7)) {
    const semaine = [];
    for (let i = 0; i < 7; i++) {
      const date = ajouterJours(lundi, i);
      semaine.push(calculerJour(date, donnees.jours && donnees.jours[date], parametresPour(donnees, date.slice(0, 7))));
    }
    if (semaine[6].date <= fin) {
      repartirSemaine(semaine, seuilMin);
      semaine.forEach((j) => {
        if (j.date < debut) reportMajoreesMin += j.majoreesMin;
      });
    } else {
      semaine.forEach((j) => {
        j.complementairesMin = j.supMin;
      });
    }
    semaine.forEach((j) => {
      if (j.date >= debut && j.date <= fin) jours.push(j);
    });
  }
  return { jours, reportMajoreesMin };
}
