// Cotisations sociales, et calculs fiscaux tels que Pajemploi les fait.

import { centimes, pourcentage } from "./unites.js";

// Part du brut qui reste en net : 1 − somme des taux salariaux
export function coefficientNet(bareme) {
  let total = 0;
  bareme.cotisations.forEach((c) => {
    const taux = Number(c.salarie) || 0;
    total += c.assiette === "csg" ? (taux * bareme.assietteCsg) / 100 : taux;
  });
  return 1 - total / 100;
}

export function calculerCotisations(brut, bareme) {
  const base = Math.max(0, brut);
  const plafond = centimes(bareme.pmss);
  const baseCsg = Math.round((base * Math.round(bareme.assietteCsg * 100)) / 10000);
  const resultat = { lignes: [], totalSalarie: 0, totalEmployeur: 0, csgNonDeductible: 0, baseCsg };
  bareme.cotisations.forEach((c) => {
    const assiette = c.assiette === "csg" ? baseCsg : c.assiette === "plafond" ? Math.min(base, plafond) : base;
    const salarie = pourcentage(assiette, c.salarie);
    let employeur = pourcentage(assiette, c.employeur);
    if (Number(c.plafondEmployeur) > 0) employeur = Math.min(employeur, centimes(c.plafondEmployeur));
    resultat.lignes.push({
      id: c.id,
      libelle: c.libelle,
      base: assiette,
      tauxSalarie: Number(c.salarie) || 0,
      salarie,
      tauxEmployeur: Number(c.employeur) || 0,
      employeur,
    });
    resultat.totalSalarie += salarie;
    resultat.totalEmployeur += employeur;
    if (c.nonDeductible) resultat.csgNonDeductible += salarie;
  });
  return resultat;
}

/*
 * Exonération et net imposable tels que Pajemploi les calcule à partir de la
 * déclaration. Pajemploi ne connaît pas le détail des heures : il considère
 * comme « heures complémentaires et majorées » tout ce qui dépasse
 * heures normales déclarées × salaire horaire déclaré.
 *
 *   exonération   = (brut − heures normales × taux horaire brut) × 11,31 %
 *   net imposable = net déclaré + CSG/RDS non déductibles + entretien + repas
 *                   − (net déclaré − heures normales × taux horaire net)
 *
 * Formules contrôlées dans les tests sur des bulletins d'exemple fictifs.
 */
export function fiscalPajemploi(e) {
  const avecHeuresSup = e.heuresSup > 0;
  const brutHeuresSup = avecHeuresSup ? Math.max(0, e.brut - (e.heuresNormales * e.tauxNet) / e.coefficientNet) : 0;
  const netHeuresSup = avecHeuresSup ? Math.max(0, e.netDeclare - e.heuresNormales * e.tauxNet) : 0;
  return {
    exoneration: pourcentage(brutHeuresSup, e.tauxReduction),
    netHeuresExonerees: netHeuresSup,
    netImposable: e.netDeclare + e.csgNonDeductible + e.indemnitesImposables - netHeuresSup,
  };
}
