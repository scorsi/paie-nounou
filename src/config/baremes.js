/*
 * BARÈMES — taux de cotisations et valeurs de référence, par date d'effet.
 *
 * Ce fichier fixe les valeurs proposées à la première ouverture de l'outil.
 * Elles se modifient ensuite dans l'écran « Paramètres > Barèmes », sans
 * toucher au code : c'est là qu'on ajoute le barème d'une nouvelle année.
 *
 * Sources : tableau Urssaf « Montant horaire et taux de cotisations d'un
 * assistant maternel agréé » au 1er janvier 2026 ; convention collective
 * IDCC 3239 (annexe 5, article 114.1) ; décrets fixant le minimum garanti.
 * Le découpage des lignes suit celui du bulletin Pajemploi, pour que chaque
 * montant se compare au bulletin officiel.
 */

// assiette : "brut"    = totalité du salaire brut
//            "plafond" = brut limité au plafond mensuel de la Sécurité sociale
//            "csg"     = 98,25 % du brut
// salarie / employeur : taux en pourcentage
export const COTISATIONS_2026 = [
  { id: "maladie", libelle: "Maladie, maternité, invalidité, décès", assiette: "brut", salarie: 0, employeur: 13 },
  { id: "csa", libelle: "Contribution solidarité autonomie (CSA)", assiette: "brut", salarie: 0, employeur: 0.3 },
  { id: "vieillesse_plaf", libelle: "Sécurité sociale vieillesse plafonnée", assiette: "plafond", salarie: 6.9, employeur: 8.55 },
  { id: "vieillesse_deplaf", libelle: "Sécurité sociale vieillesse déplafonnée", assiette: "brut", salarie: 0.4, employeur: 2.11 },
  { id: "retraite_ircem", libelle: "Retraite complémentaire IRCEM (tranche 1)", assiette: "plafond", salarie: 3.15, employeur: 4.72 },
  { id: "retraite_ceg", libelle: "Retraite complémentaire CEG (tranche 1)", assiette: "plafond", salarie: 0.86, employeur: 1.29 },
  { id: "prevoyance", libelle: "Prévoyance IRCEM", assiette: "brut", salarie: 1.04, employeur: 2.45 },
  { id: "csg_ded", libelle: "CSG déductible", assiette: "csg", salarie: 6.8, employeur: 0 },
  { id: "csg_non_ded", libelle: "CSG + RDS non déductibles", assiette: "csg", salarie: 2.9, employeur: 0, nonDeductible: true },
  { id: "alloc_fam", libelle: "Allocations familiales", assiette: "brut", salarie: 0, employeur: 5.25 },
  { id: "fnal", libelle: "Aide au logement (FNAL)", assiette: "brut", salarie: 0, employeur: 0.1 },
  { id: "at", libelle: "Accidents du travail (AT)", assiette: "brut", salarie: 0, employeur: 0.91 },
  { id: "chomage", libelle: "Assurance chômage (Assedic)", assiette: "brut", salarie: 0, employeur: 4 },
  { id: "formation", libelle: "Formation professionnelle (CFP)", assiette: "brut", salarie: 0, employeur: 0.85 },
  { id: "dialogue", libelle: "Contribution au dialogue social", assiette: "brut", salarie: 0, employeur: 0.016 },
  // plafondEmployeur : montant maximal de la part employeur, en euros par mois
  { id: "sante_travail", libelle: "Contribution santé au travail (plafonnée)", assiette: "brut", salarie: 0, employeur: 2.7, plafondEmployeur: 5 },
];

const VALEURS_2026 = {
  pmss: 4005, // plafond mensuel de la Sécurité sociale, en euros
  assietteCsg: 98.25, // % du brut soumis à CSG et RDS
  tauxReductionHeuresSup: 11.31, // exonération salariale sur heures complémentaires et majorées, en %
};

// Un barème s'applique à partir de sa date « depuis », jusqu'au barème suivant.
//   minimumGaranti        : sert à contrôler le minimum d'indemnité d'entretien
//   salaireHoraireMinimum : minimum conventionnel brut (0 = pas de contrôle)
export const BAREMES = [
  { depuis: "2026-01-01", ...VALEURS_2026, minimumGaranti: 4.25, salaireHoraireMinimum: 3.64, cotisations: COTISATIONS_2026 },
  { depuis: "2026-06-01", ...VALEURS_2026, minimumGaranti: 4.35, salaireHoraireMinimum: 4.2, cotisations: COTISATIONS_2026 },
  { depuis: "2026-12-01", ...VALEURS_2026, minimumGaranti: 4.39, salaireHoraireMinimum: 4.2, cotisations: COTISATIONS_2026 },
];
