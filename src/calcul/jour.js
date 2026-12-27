// Calcul d'une journée, et répartition hebdomadaire des heures en plus.

import { ajouterJours, jourSemaine, lundiDe, nomFerie } from "./dates.js";
import { arrondirArrivee, arrondirDepart, centimes, heureDe, minutesDe, nombreSaisi } from "./unites.js";
import { STATUTS, mensualisation, parametresPour, plagePrevue } from "./contrat.js";

const PLANCHER_ENTRETIEN = 265; // centimes par jour, article 114.1 de la convention

// Indemnité d'entretien selon la durée de présence de l'enfant (grille du contrat).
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

// Minimum conventionnel : 90 % du minimum garanti pour 9 h, au prorata, plancher de 2,65 €
export function entretienMinimum(presenceMin, minimumGaranti) {
  if (presenceMin <= 0 || !minimumGaranti) return 0;
  return Math.max(PLANCHER_ENTRETIEN, Math.round((0.9 * minimumGaranti * 100 * presenceMin) / 540));
}

export function calculerJour(date, saisie, params) {
  const contrat = params.contrat;
  const s = saisie || {};
  const prevu = plagePrevue(contrat, date);
  const prevuMin = prevu ? prevu.fin - prevu.debut : 0;
  const ferie = nomFerie(date);
  const dansContrat = (!contrat.dateDebut || date >= contrat.dateDebut) && (!contrat.dateFin || date <= contrat.dateFin);

  let statut = s.statut || (prevu ? (ferie ? STATUTS.FERIE : STATUTS.ACCUEIL) : STATUTS.REPOS);
  if (!dansContrat) statut = STATUTS.HORS_CONTRAT;

  const jour = {
    date,
    jourSemaine: jourSemaine(date),
    ferie,
    statut,
    prevu: prevu ? { debut: heureDe(prevu.debut), fin: heureDe(prevu.fin) } : null,
    prevuMin,
    arrivee: "",
    depart: "",
    presenceMin: 0,
    travailMin: 0,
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
    motif: s.motif || "",
    note: s.note || "",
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

    // Le travail commence à l'heure prévue, ou à l'arrivée si elle est plus tôt,
    // et finit à l'heure prévue, ou au départ s'il est plus tard.
    const debutTravail = prevu ? Math.min(prevu.debut, arrivee) : arrivee;
    const finTravail = prevu ? Math.max(prevu.fin, depart) : depart;
    const unite = Number(contrat.arrondiTravailMinutes) > 0 ? Number(contrat.arrondiTravailMinutes) : 1;
    jour.travailMin = Math.ceil(Math.max(0, finTravail - debutTravail) / unite) * unite;
    jour.supMin = Math.max(0, jour.travailMin - prevuMin);

    const ind = params.indemnites || {};
    jour.entretien = indemniteEntretien(jour.presenceMin, ind.entretien || {});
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
  }

  // Heures à déduire : absence non rémunérée, ou jour prévu hors des dates du contrat.
  const heuresSaisies = nombreSaisi(s.heuresDeduites);
  if (statut === STATUTS.HORS_CONTRAT) jour.deduitMin = prevuMin;
  else if (statut === STATUTS.ABSENCE_DEDUITE) jour.deduitMin = heuresSaisies === null ? prevuMin : Math.round(heuresSaisies * 60);
  else if (statut === STATUTS.ACCUEIL && heuresSaisies) jour.deduitMin = Math.round(heuresSaisies * 60);
  jour.deduitMin = Math.max(0, Math.min(jour.deduitMin, prevuMin));
  return jour;
}

// Au-delà du seuil hebdomadaire, les heures en plus sont majorées : on part de
// la fin de la semaine, les dernières heures faites étant celles qui dépassent.
function repartirSemaine(semaine) {
  let travail = 0, sup = 0;
  semaine.forEach((j) => {
    travail += j.travailMin;
    sup += j.supMin;
  });
  let aMajorer = Math.min(sup, Math.max(0, travail - semaine[0].seuilMin));
  for (let i = semaine.length - 1; i >= 0; i--) {
    const j = semaine[i];
    j.majoreesMin = Math.min(j.supMin, aMajorer);
    j.complementairesMin = j.supMin - j.majoreesMin;
    aMajorer -= j.majoreesMin;
  }
}

// Calcule les jours de [debut, fin]. Les semaines sont traitées en entier, du lundi
// au dimanche, même lorsqu'elles débordent sur le mois voisin.
export function calculerJours(donnees, debut, fin) {
  let jours = [];
  let semaine = [];
  const dernier = ajouterJours(lundiDe(fin), 6);
  for (let date = lundiDe(debut); date <= dernier; date = ajouterJours(date, 1)) {
    const params = parametresPour(donnees, date.slice(0, 7));
    const jour = calculerJour(date, donnees.jours && donnees.jours[date], params);
    jour.seuilMin = (Number(params.contrat.seuilHeuresMajorees) || 45) * 60;
    semaine.push(jour);
    if (jour.jourSemaine === 7) {
      repartirSemaine(semaine);
      jours = jours.concat(semaine);
      semaine = [];
    }
  }
  return jours.filter((j) => j.date >= debut && j.date <= fin);
}
