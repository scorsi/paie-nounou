// Calcul complet d'un mois : heures, rémunération, cotisations, indemnités, net.

import { cleMois, iso, joursDansMois } from "./dates.js";
import { centimes, montantMinutes, nombreSaisi, pourcentage } from "./unites.js";
import { STATUTS, baremePour, grilleEntretien, mensualisation, parametresPour } from "./contrat.js";
import { calculerJours, entretienMinimum } from "./jour.js";
import { calculerCotisations, coefficientNet, fiscalPajemploi } from "./cotisations.js";

const jourMois = (date) => date.slice(8) + "/" + date.slice(5, 7);
const enEuros = (c) => (c / 100).toFixed(2).replace(".", ",") + " €";

function totaliser(jours, bareme, alertes) {
  const t = {
    joursAccueil: 0, joursPrevus: 0, joursDeduits: 0, presenceMin: 0, travailMin: 0, payeMin: 0,
    complementairesMin: 0, majoreesMin: 0, deduitMin: 0, theoriqueMin: 0,
    entretien: 0, repas: 0, gouter: 0, km: 0, kmNombre: 0, nbRepas: 0, nbGouters: 0, majorationFerie: 0,
    jours8h: 0, heuresMoins8hMin: 0, conges: [], paliersEntretien: [],
  };
  const parMontant = {};
  let entretienInsuffisant = null;

  jours.forEach((j) => {
    t.theoriqueMin += j.prevuMin;
    t.deduitMin += j.deduitMin;
    t.payeMin += j.payeMin;
    if (j.prevuMin > 0) {
      t.joursPrevus++;
      if (j.deduitMin >= j.prevuMin) t.joursDeduits++; // journée entière non rémunérée
    }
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
    if (j.repas) t.nbRepas++;
    if (j.gouter) t.nbGouters++;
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
    const j = entretienInsuffisant;
    alertes.push("Indemnité d'entretien du " + jourMois(j.date) + " : " + enEuros(j.entretien) + " pour " +
      Math.floor(j.presenceMin / 60) + " h " + String(j.presenceMin % 60).padStart(2, "0") + " de présence, sous le minimum conventionnel de " +
      enEuros(entretienMinimum(j.presenceMin, bareme.minimumGaranti)) + ".");
  }
  return t;
}

export function calculerMois(donnees, annee, mois) {
  const cle = cleMois(annee, mois);
  const enregistrement = (donnees.mois && donnees.mois[cle]) || {};

  // Un mois validé n'est plus recalculé : on rend le résultat figé à la validation.
  const fige = enregistrement.valide;
  if (fige && fige.resultat) {
    return { ...fige.resultat, valide: true, parametres: fige.parametres, bareme: fige.parametres.baremes[0] };
  }

  const params = parametresPour(donnees, cle);
  const contrat = params.contrat;
  const debut = iso(annee, mois, 1);
  const fin = iso(annee, mois, joursDansMois(annee, mois));
  const aj = enregistrement.ajustements || {};
  const alertes = [];

  let bareme = baremePour(params.baremes, debut);
  if (!bareme) {
    alertes.push("Aucun barème de cotisations n'est défini.");
    bareme = { depuis: debut, pmss: 0, assietteCsg: 98.25, tauxReductionHeuresSup: 0, cotisations: [] };
  } else if (bareme.depuis > debut) {
    alertes.push("Aucun barème n'est en vigueur à cette date : celui du " + jourMois(bareme.depuis) + "/" + bareme.depuis.slice(0, 4) + " est appliqué.");
  }

  const grille = grilleEntretien(params.indemnites, debut);
  if (grille.depuis > debut) {
    alertes.push("Aucune grille d'entretien n'est en vigueur à cette date : celle du " + jourMois(grille.depuis) + "/" + grille.depuis.slice(0, 4) + " est appliquée.");
  }

  const mens = mensualisation(contrat);
  const seuil = Number(contrat.seuilHeuresMajorees) || 45;
  if (mens.hebdoMin > seuil * 60) {
    alertes.push("Le contrat prévoit plus de " + seuil + " h par semaine : la majoration des heures prévues au-delà n'est pas calculée.");
  }

  const { jours, reportMajoreesMin } = calculerJours(donnees, debut, fin);
  const t = totaliser(jours, bareme, alertes);

  // ---- rémunération brute
  const base = mens.salaire;
  const complementaires = montantMinutes(t.complementairesMin, mens.taux10k, contrat.tauxMajorationComplementaires);
  const majorees = montantMinutes(t.majoreesMin, mens.taux10k, contrat.tauxMajoration);
  // Supplément de majoration pour des heures du mois précédent, payées alors au taux normal
  const majorationReport = Math.round((reportMajoreesMin * mens.taux10k * (Number(contrat.tauxMajoration) || 0)) / 600000);
  // Pajemploi n'accepte que des heures entières : le total du mois des heures
  // complémentaires, et celui des heures majorées, sont arrondis à l'heure
  // supérieure. La fraction d'heure ajoutée est payée, sur une ligne à part, pour
  // que le salaire déclaré corresponde aux heures déclarées.
  const heuresComplementaires = Math.ceil(t.complementairesMin / 60);
  const heuresMajorees = Math.ceil(t.majoreesMin / 60);
  const arrondiMin = heuresComplementaires * 60 - t.complementairesMin + heuresMajorees * 60 - t.majoreesMin;
  const arrondiPajemploi =
    montantMinutes(heuresComplementaires * 60, mens.taux10k, contrat.tauxMajorationComplementaires) - complementaires +
    montantMinutes(heuresMajorees * 60, mens.taux10k, contrat.tauxMajoration) - majorees;
  // Retenue pour absence : salaire mensualisé × heures d'absence / heures qui auraient dû être travaillées dans le mois
  const retenue = t.theoriqueMin > 0 ? Math.round((base * Math.min(t.deduitMin, t.theoriqueMin)) / t.theoriqueMin) : 0;
  const regularisation = centimes(aj.regularisation);
  const congesPayes = centimes(aj.congesPayes);
  const brut = base + complementaires + majorees + arrondiPajemploi + majorationReport + t.majorationFerie - retenue + regularisation + congesPayes;

  if (bareme.salaireHoraireMinimum && contrat.tauxHoraireBrut < bareme.salaireHoraireMinimum) {
    alertes.push("Le taux horaire brut est inférieur au minimum conventionnel (" + enEuros(centimes(bareme.salaireHoraireMinimum)) + ").");
  }
  const bloquant = brut < 0;
  if (bloquant) alertes.push("Le salaire brut du mois est négatif : vérifier les heures à déduire et la régularisation. Le mois ne peut pas être validé.");
  if (bareme.pmss && brut > centimes(bareme.pmss)) {
    alertes.push("Le brut dépasse le plafond de la Sécurité sociale : les cotisations de la tranche 2 ne sont pas calculées.");
  }

  // Le salaire net à déclarer se déduit du brut calculé ci-dessus.
  const netDeclare = brut - calculerCotisations(brut, bareme).totalSalarie;

  /*
   * « Salaire brut corrigé URSSAF » : l'Urssaf ne reçoit que le net. Il
   * reconstitue le brut (net ÷ coefficient de conversion) et calcule ses
   * cotisations dessus. Ce brut peut différer d'un ou deux centimes du brut
   * calculé ; c'est lui, avec ses cotisations, qui figure sur le bulletin Pajemploi.
   */
  const coef = coefficientNet(bareme);
  const brutUrssaf = coef > 0 ? Math.round(netDeclare / coef) : brut;
  const cotisations = calculerCotisations(brutUrssaf, bareme);

  // ---- valeurs à déclarer à Pajemploi
  const tauxNet = Math.round((mens.taux10k * coef) / 100); // centimes par heure
  const brutHeuresSup = complementaires + majorees + arrondiPajemploi + majorationReport;
  // Heures normales : rémunération hors heures en plus ÷ taux horaire, arrondie elle aussi à l'heure supérieure
  const heuresNormales = mens.taux10k > 0 ? Math.ceil((Math.max(0, brut - brutHeuresSup) * 100) / mens.taux10k - 1e-9) : 0;
  // Jours d'activité : comme les heures, ils sont lissés sur l'année (jours par semaine × 52 ÷ 12,
  // arrondi au-dessus), quelles que soient les absences du mois. Zéro seulement si rien n'est payé.
  const joursMensualises = Math.ceil(mens.joursMensuels - 1e-9);
  const joursActivite = t.joursPrevus > t.joursDeduits ? joursMensualises : 0;

  const fiscal = fiscalPajemploi({
    brut: brutUrssaf,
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
    valide: false,
    bloquant,
    parametres: params,
    bareme,
    ajustements: aj,
    jours,
    totaux: t,
    mensualisation: mens,
    remuneration: {
      base, complementaires, majorees, arrondiPajemploi, arrondiMin, majorationReport, reportMajoreesMin, majorationFerie: t.majorationFerie,
      retenue, regularisation, congesPayes, brut,
      tauxComplementaires10k: Math.round((mens.taux10k * (100 + (Number(contrat.tauxMajorationComplementaires) || 0))) / 100),
      tauxMajorees10k: Math.round((mens.taux10k * (100 + (Number(contrat.tauxMajoration) || 0))) / 100),
    },
    brutUrssaf,
    cotisations,
    netDeclare,
    indemnites: {
      entretien: t.entretien, paliersEntretien: t.paliersEntretien,
      repas: t.repas, gouter: t.gouter, km: t.km, kmNombre: t.kmNombre, nbRepas: t.nbRepas, nbGouters: t.nbGouters,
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
    coutEmployeur: brutUrssaf + cotisations.totalEmployeur + totalIndemnites,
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
