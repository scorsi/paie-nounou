// Lignes de rémunération, partagées entre le résumé du mois et le bulletin.

import { euros, heures, periodes, tronque } from "./format.js";

// Taux horaire affiché avec deux décimales tronquées ; le calcul garde le taux exact.
const tauxHoraire = (taux10k) => tronque(taux10k / 10000) + " €";

export function lignesRemuneration(r) {
  const rem = r.remuneration, t = r.totaux, m = r.mensualisation, c = r.parametres.contrat;
  const majorationCompl = Number(c.tauxMajorationComplementaires) || 0;
  const lignes = [
    { libelle: "Salaire de base brut mensuel", base: tauxHoraire(m.taux10k), nombre: tronque(m.heuresMensuellesMin / 60), montant: rem.base, toujours: true },
    {
      libelle: "Heures complémentaires non prévues au contrat" + (majorationCompl ? " (+" + majorationCompl + " %)" : ""),
      base: tauxHoraire(rem.tauxComplementaires10k), nombre: heures(t.complementairesMin), montant: rem.complementaires, toujours: true,
    },
    {
      libelle: "Heures majorées non prévues (+" + c.tauxMajoration + " % au-delà de " + c.seuilHeuresMajorees + " h par semaine)",
      base: tauxHoraire(rem.tauxMajorees10k), nombre: heures(t.majoreesMin), montant: rem.majorees, toujours: true,
    },
    {
      libelle: "Arrondi à l'heure supérieure des heures déclarées à Pajemploi",
      nombre: heures(rem.arrondiMin || 0), montant: rem.arrondiPajemploi || 0,
    },
    {
      libelle: "Majoration d'heures du mois précédent (semaine à cheval, déjà payées au taux normal)",
      base: tauxHoraire(rem.tauxMajorees10k - m.taux10k), nombre: heures(rem.reportMajoreesMin || 0), montant: rem.majorationReport || 0,
    },
    { libelle: "Majoration des jours fériés travaillés", montant: rem.majorationFerie },
    {
      libelle: "Heures à déduire (maladie, congé sans solde…)",
      base: t.deduitMin ? euros(rem.base) + " ÷ " + heures(t.theoriqueMin) + " h" : "",
      nombre: heures(t.deduitMin), montant: -rem.retenue, toujours: true,
    },
    { libelle: "Régularisation", montant: rem.regularisation, toujours: true },
    { libelle: "Congés payés" + (t.conges.length ? " pris " + periodes(t.conges) : ""), montant: rem.congesPayes, toujours: true },
  ];
  return lignes.filter((l) => l.toujours || l.montant);
}

// Libellé d'un groupe de journées ayant la même indemnité d'entretien
export function libellePalier(palier) {
  const h = (min) => Math.floor(min / 60) + "h" + String(min % 60).padStart(2, "0");
  return palier.presenceMin === palier.presenceMax
    ? "journées de " + h(palier.presenceMin) + " de présence"
    : "journées de " + h(palier.presenceMin) + " à " + h(palier.presenceMax) + " de présence";
}
