// Calcul complet d'un mois : heures, rémunération, cotisations, indemnités, net.

import { cleMois, iso, joursDansMois } from "./dates.js";
import { centimes, montantMinutes, nombreSaisi, pourcentage } from "./unites.js";
import { STATUTS, baremePour, mensualisation, parametresPour } from "./contrat.js";
import { calculerJours, entretienMinimum } from "./jour.js";
import { calculerCotisations, coefficientNet, fiscalPajemploi } from "./cotisations.js";

const jourMois = (date) => date.slice(8) + "/" + date.slice(5, 7);

function totaliser(jours, bareme, alertes) {
  const t = {
    joursAccueil: 0, joursAbsenceDeduite: 0, presenceMin: 0, travailMin: 0,
    complementairesMin: 0, majoreesMin: 0, deduitMin: 0, theoriqueMin: 0,
    entretien: 0, repas: 0, gouter: 0, km: 0, kmNombre: 0, majorationFerie: 0,
    jours8h: 0, heuresMoins8hMin: 0, conges: [], paliersEntretien: [],
  };
  const parMontant = {};
  let entretienInsuffisant = null;

  jours.forEach((j) => {
    t.theoriqueMin += j.prevuMin;
    t.deduitMin += j.deduitMin;
    if (j.statut === STATUTS.ABSENCE_DEDUITE || (j.statut === STATUTS.HORS_CONTRAT && j.prevuMin > 0)) t.joursAbsenceDeduite++;
    if (j.statut === STATUTS.CONGE_PAYE) t.conges.push(j.date);
    if (j.anomalie) alertes.push(jourMois(j.date) + " : " + j.anomalie + ".");
    if (j.statut !== STATUTS.ACCUEIL) return;

    t.joursAccueil++;
    t.presenceMin += j.presenceMin;
    t.travailMin += j.travailMin;
    t.complementairesMin += j.complementairesMin;
    t.majoreesMin += j.majoreesMin;
    t.entretien += j.entretien;
    t.repas += j.repas;
    t.gouter += j.gouter;
    t.km += j.km;
    t.kmNombre += j.kmNombre;
    t.majorationFerie += j.majorationFerie;
    // Repères pour l'abattement fiscal des assistants maternels
    if (j.presenceMin >= 480) t.jours8h++;
    else t.heuresMoins8hMin += j.presenceMin;

    if (j.presenceMin > 0) {
      const groupe = parMontant[j.entretien] || (parMontant[j.entretien] = { montant: j.entretien, jours: 0, presenceMin: j.presenceMin, presenceMax: j.presenceMin });
      groupe.jours++;
      groupe.presenceMin = Math.min(groupe.presenceMin, j.presenceMin);
      groupe.presenceMax = Math.max(groupe.presenceMax, j.presenceMin);
      if (!entretienInsuffisant && j.entretien < entretienMinimum(j.presenceMin, bareme.minimumGaranti)) entretienInsuffisant = j;
    }
  });

  t.paliersEntretien = Object.values(parMontant).sort((a, b) => a.montant - b.montant);
  if (entretienInsuffisant) {
    alertes.push("L'indemnité d'entretien du " + jourMois(entretienInsuffisant.date) +
      " est inférieure au minimum conventionnel (90 % du minimum garanti pour 9 h, au prorata).");
  }
  return t;
}

// Indemnité de précarité : 10 % du brut total du contrat, versée le dernier mois d'un CDD.
// Elle se calcule avant l'indemnité de congés payés du dernier mois (règle Urssaf).
function indemnitePrecarite(donnees, annee, mois, contrat, brutDuMois) {
  const cle = cleMois(annee, mois);
  if (contrat.type !== "CDD" || !contrat.dateFin || contrat.dateFin.slice(0, 7) !== cle) return 0;
  let total = brutDuMois;
  if (contrat.dateDebut) {
    let a = +contrat.dateDebut.slice(0, 4), m = +contrat.dateDebut.slice(5, 7), garde = 0;
    while (cleMois(a, m) < cle && garde++ < 600) {
      total += calculerMois(donnees, a, m, { sansPrecarite: true }).remuneration.brut;
      m++;
      if (m > 12) {
        m = 1;
        a++;
      }
    }
  }
  return Math.round(total / 10);
}

export function calculerMois(donnees, annee, mois, options = {}) {
  const cle = cleMois(annee, mois);
  const params = parametresPour(donnees, cle);
  const contrat = params.contrat;
  const debut = iso(annee, mois, 1);
  const fin = iso(annee, mois, joursDansMois(annee, mois));
  const enregistrement = (donnees.mois && donnees.mois[cle]) || {};
  const aj = enregistrement.ajustements || {};
  const alertes = [];

  let bareme = baremePour(params.baremes, debut);
  if (!bareme) {
    alertes.push("Aucun barème de cotisations n'est défini.");
    bareme = { pmss: 0, assietteCsg: 98.25, tauxReductionHeuresSup: 0, cotisations: [] };
  }

  const mens = mensualisation(contrat);
  const jours = calculerJours(donnees, debut, fin);
  const t = totaliser(jours, bareme, alertes);

  // ---- rémunération brute
  const base = mens.salaire;
  const complementaires = montantMinutes(t.complementairesMin, mens.taux10k, contrat.tauxMajorationComplementaires);
  const majorees = montantMinutes(t.majoreesMin, mens.taux10k, contrat.tauxMajoration);
  // Retenue pour absence : salaire mensualisé × heures d'absence / heures qui auraient dû être travaillées dans le mois
  const retenue = t.theoriqueMin > 0 ? Math.round((base * Math.min(t.deduitMin, t.theoriqueMin)) / t.theoriqueMin) : 0;
  const regularisation = centimes(aj.regularisation);
  const congesPayes = centimes(aj.congesPayes);
  const brutSansPrecarite = base + complementaires + majorees + t.majorationFerie - retenue + regularisation + congesPayes;
  const precarite = options.sansPrecarite ? 0 : indemnitePrecarite(donnees, annee, mois, contrat, brutSansPrecarite - congesPayes);
  const brut = brutSansPrecarite + precarite;

  if (bareme.salaireHoraireMinimum && contrat.tauxHoraireBrut < bareme.salaireHoraireMinimum) {
    alertes.push("Le taux horaire brut est inférieur au minimum conventionnel (" + bareme.salaireHoraireMinimum + " €).");
  }
  if (brut < 0) alertes.push("Le salaire brut du mois est négatif : vérifier les heures à déduire et la régularisation.");

  const cotisations = calculerCotisations(brut, bareme);
  const netDeclare = brut - cotisations.totalSalarie;

  // ---- valeurs à déclarer à Pajemploi
  const coef = coefficientNet(bareme);
  const tauxNet = Math.round((mens.taux10k * coef) / 100); // centimes par heure
  const brutHeuresSup = complementaires + majorees;
  // Heures normales : rémunération hors heures en plus ÷ taux horaire, à l'entier le plus proche
  const heuresNormales = mens.taux10k > 0 ? Math.round((Math.max(0, brut - brutHeuresSup - precarite) * 100) / mens.taux10k) : 0;
  const heuresComplementaires = Math.round(t.complementairesMin / 60);
  const heuresMajorees = Math.round(t.majoreesMin / 60);
  // Jours d'activité : jours mensualisés, arrondis au-dessus, moins les jours entiers d'absence déduite
  const joursActivite = Math.max(0, Math.ceil(mens.joursMensuels - 1e-9) - t.joursAbsenceDeduite);

  const fiscal = fiscalPajemploi({
    brut: brut - precarite,
    netDeclare,
    csgNonDeductible: cotisations.csgNonDeductible,
    heuresNormales,
    heuresSup: heuresComplementaires + heuresMajorees,
    tauxNet,
    coefficientNet: coef,
    tauxReduction: bareme.tauxReductionHeuresSup,
    indemnitesImposables: t.entretien + t.repas + t.gouter,
  });
  // Les valeurs relevées sur le bulletin Pajemploi, si elles sont saisies, remplacent l'estimation.
  const exonerationSaisie = nombreSaisi(aj.exonerationPajemploi);
  const netImposableSaisi = nombreSaisi(aj.netImposablePajemploi);
  const exoneration = exonerationSaisie === null ? fiscal.exoneration : centimes(exonerationSaisie);
  const netImposable = netImposableSaisi === null ? fiscal.netImposable : centimes(netImposableSaisi);

  // ---- indemnités et net à payer
  const rupture = centimes(aj.indemniteRupture);
  const divers = centimes(aj.divers);
  const totalIndemnites = t.entretien + t.repas + t.gouter + t.km + rupture + divers;
  const netAvantImpot = netDeclare + totalIndemnites + exoneration;
  const tauxPas = Number(params.salarie && params.salarie.tauxPas) || 0;
  const impot = pourcentage(Math.max(0, netImposable), tauxPas);
  const acompte = centimes(aj.acompte);

  return {
    annee, mois, cle, debut, fin,
    valide: !!enregistrement.valide,
    parametres: params,
    bareme,
    ajustements: aj,
    jours,
    totaux: t,
    mensualisation: mens,
    remuneration: {
      base, complementaires, majorees, majorationFerie: t.majorationFerie,
      retenue, regularisation, congesPayes, precarite, brut,
      tauxComplementaires10k: Math.round((mens.taux10k * (100 + (Number(contrat.tauxMajorationComplementaires) || 0))) / 100),
      tauxMajorees10k: Math.round((mens.taux10k * (100 + (Number(contrat.tauxMajoration) || 0))) / 100),
    },
    cotisations,
    netDeclare,
    indemnites: {
      entretien: t.entretien, paliersEntretien: t.paliersEntretien,
      repas: t.repas, gouter: t.gouter, km: t.km, kmNombre: t.kmNombre,
      rupture, divers, total: totalIndemnites,
    },
    netAvecIndemnites: netDeclare + totalIndemnites,
    exoneration,
    exonerationEstimee: fiscal.exoneration,
    exonerationLegale: pourcentage(brutHeuresSup, bareme.tauxReductionHeuresSup),
    netAvantImpot,
    netImposable,
    netImposableEstime: fiscal.netImposable,
    tauxPas,
    impot,
    acompte,
    netSocial: netDeclare + exoneration,
    netAPayer: netAvantImpot - impot - acompte,
    coutEmployeur: brut + cotisations.totalEmployeur + totalIndemnites,
    pajemploi: {
      joursActivite, heuresNormales, heuresComplementaires, heuresMajorees,
      tauxHoraireNet: tauxNet,
      salaireNet: netDeclare,
      entretien: t.entretien,
      repas: t.repas + t.gouter,
      km: t.km,
      acompte,
    },
    alertes,
  };
}
