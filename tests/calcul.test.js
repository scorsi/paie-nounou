/*
 * Tests du moteur de calcul :  npm test
 *
 * Les tests « Pajemploi » s'appuient sur des bulletins d'exemple fictifs,
 * établis selon les règles de calcul de Pajemploi (contrat de 35 h par semaine).
 * Tous les montants sont en centimes.
 */
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../src/calcul/index.js";
import { copie, nouvellesDonnees, parametresParDefaut } from "../src/donnees/modele.js";

const egal = (obtenu, attendu, quoi) => assert.equal(obtenu, attendu, quoi);

function donnees(modifier) {
  const d = nouvellesDonnees();
  if (modifier) modifier(d);
  return d;
}
const jour = (date, saisie) => C.calculerJour(date, saisie, parametresParDefaut());
const bareme2026 = () => C.baremePour(parametresParDefaut().baremes, "2026-11-01");

test("jours fériés 2026", () => {
  egal(C.paques(2026), "2026-04-05");
  egal(C.nomFerie("2026-04-06"), "Lundi de Pâques");
  egal(C.nomFerie("2026-05-14"), "Ascension");
  egal(C.nomFerie("2026-05-25"), "Lundi de Pentecôte");
  egal(C.nomFerie("2026-12-25"), "Noël");
  egal(C.nomFerie("2026-12-24"), null);
});

test("mensualisation : 35 h sur 52 semaines", () => {
  const m = C.mensualisation(parametresParDefaut().contrat);
  egal(m.hebdoMin, 2100, "minutes par semaine");
  egal(m.salaire, 67951, "salaire mensualisé");
  egal(Math.round(m.heuresMensuellesMin / 0.6) / 100, 151.67, "heures mensualisées");
});

test("journée conforme au contrat", () => {
  const j = jour("2026-12-01");
  egal(j.statut, "accueil");
  egal(j.presenceMin, 420, "présence");
  egal(j.travailMin, 420, "travail");
  egal(j.supMin, 0, "heures en plus");
  egal(j.entretien, 340, "entretien");
});

test("toute heure de travail entamée est due", () => {
  const j = jour("2026-12-01", { arrivee: "09:45", depart: "17:00" });
  egal(j.presenceMin, 435, "présence au quart d'heure");
  egal(j.travailMin, 480, "travail arrondi à l'heure");
  egal(j.supMin, 60, "heures en plus");
  egal(j.entretien, 340, "entretien sous 8 h");
});

test("présence au quart d'heure : arrivée arrondie avant, départ après", () => {
  const j = jour("2026-12-01", { arrivee: "09:40", depart: "17:20" });
  egal(j.arrivee, "09:30");
  egal(j.depart, "17:30");
  egal(j.presenceMin, 480, "présence");
  egal(j.entretien, 352, "entretien à 8 h");
  egal(j.supMin, 60, "heures en plus");
});

test("un départ anticipé ne réduit pas les heures payées", () => {
  const j = jour("2026-12-01", { arrivee: "10:00", depart: "16:00" });
  egal(j.travailMin, 420, "travail");
  egal(j.presenceMin, 360, "présence");
  egal(j.entretien, 340, "entretien");
});

test("grille d'entretien", () => {
  const e = parametresParDefaut().indemnites.entretien;
  egal(C.indemniteEntretien(0, e), 0);
  egal(C.indemniteEntretien(465, e), 340, "7 h 45");
  egal(C.indemniteEntretien(480, e), 352, "8 h");
  egal(C.indemniteEntretien(495, e), 363, "8 h 15");
  egal(C.indemniteEntretien(540, e), 396, "9 h");
  egal(C.indemniteEntretien(615, e), 451, "10 h 15");
  egal(C.indemniteEntretien(750, e), 550, "12 h 30");
  egal(C.indemniteEntretien(765, e), 561, "12 h 45, au-delà de la grille");
});

test("mois sans particularité : décembre 2026", () => {
  const r = C.calculerMois(donnees(), 2026, 12);
  egal(r.totaux.joursAccueil, 22, "jours d'accueil (Noël est férié)");
  egal(r.remuneration.brut, 67951, "brut");
  egal(r.cotisations.totalSalarie, 14868, "cotisations salariales");
  egal(r.cotisations.totalEmployeur, 30091, "cotisations patronales");
  egal(r.netDeclare, 53083, "net déclaré");
  egal(r.indemnites.entretien, 7480, "entretien");
  egal(r.exoneration, 0, "exonération");
  egal(r.netImposable, 53083 + 1936 + 7480, "net imposable");
  egal(r.netAPayer, 60563, "net à payer");
  egal(r.pajemploi.heuresNormales, 152, "heures normales");
  egal(r.pajemploi.joursActivite, 22, "jours d'activité");
  egal(r.pajemploi.tauxHoraireNet, 350, "taux horaire net");
  egal(r.alertes.length, 0, "alertes");
});

test("cotisations : bulletin d'exemple au centime", () => {
  const c = C.calculerCotisations(75370, bareme2026());
  const l = Object.fromEntries(c.lignes.map((ligne) => [ligne.id, ligne]));
  egal(c.baseCsg, 74051, "base CSG");
  egal(l.csg_non_ded.salarie, 2147);
  egal(l.csg_ded.salarie, 5035);
  egal(l.vieillesse_deplaf.salarie, 301);
  egal(l.vieillesse_plaf.salarie, 5201);
  egal(l.retraite_ircem.salarie + l.retraite_ceg.salarie, 3022, "retraite complémentaire salarié");
  egal(l.prevoyance.salarie, 784);
  egal(l.maladie.employeur, 9798);
  egal(l.vieillesse_plaf.employeur, 6444);
  egal(l.vieillesse_deplaf.employeur, 1590);
  egal(l.alloc_fam.employeur, 3957);
  egal(l.at.employeur, 686);
  egal(l.fnal.employeur, 75);
  egal(l.csa.employeur, 226);
  egal(l.formation.employeur, 641);
  egal(l.dialogue.employeur, 12);
  egal(l.sante_travail.employeur, 500, "santé au travail plafonnée");
  egal(l.retraite_ircem.employeur + l.retraite_ceg.employeur, 4529, "retraite complémentaire employeur");
  egal(l.prevoyance.employeur, 1847);
  egal(l.chomage.employeur, 3015);
  egal(c.totalSalarie, 16490, "total salarié");
  egal(c.totalEmployeur, 33320, "total employeur");
});

test("exonération et net imposable : deux bulletins d'exemple", () => {
  const commun = { tauxNet: 350, coefficientNet: C.coefficientNet(bareme2026()), tauxReduction: 11.31 };
  const nov = C.fiscalPajemploi({ brut: 75370, netDeclare: 58879, csgNonDeductible: 2147, heuresNormales: 138, heuresSup: 31, indemnitesImposables: 6484, ...commun });
  egal(nov.exoneration, 1532, "exonération, exemple 1");
  egal(nov.netImposable, 56931, "net imposable, exemple 1");
  const oct = C.fiscalPajemploi({ brut: 76471, netDeclare: 59739, csgNonDeductible: 2179, heuresNormales: 151, heuresSup: 20, indemnitesImposables: 7480, ...commun });
  egal(oct.exoneration, 997, "exonération, exemple 2");
  egal(oct.netImposable, 62509, "net imposable, exemple 2");
});

test("mois avec 20 heures complémentaires et 1 heure déduite : octobre 2026", () => {
  const d = donnees((x) => {
    ["01", "02", "05", "06", "07", "08", "09", "12", "13", "14"].forEach((jj) => {
      x.jours["2026-10-" + jj] = { depart: "19:00" };
    });
    x.jours["2026-10-15"] = { heuresDeduites: 1 };
    x.parametres.salarie.tauxPas = 5;
  });
  const r = C.calculerMois(d, 2026, 10);
  egal(r.totaux.complementairesMin, 1200, "heures complémentaires");
  egal(r.totaux.majoreesMin, 0, "heures majorées");
  egal(r.totaux.theoriqueMin, 22 * 420, "heures théoriques du mois");
  egal(r.remuneration.complementaires, 8961, "montant des heures complémentaires");
  egal(r.remuneration.retenue, 441, "retenue pour 1 heure");
  egal(r.remuneration.brut, 76471, "brut");
  egal(r.cotisations.totalSalarie, 16732, "cotisations salariales");
  egal(r.netDeclare, 59739, "net déclaré");
  egal(r.pajemploi.heuresNormales, 151, "heures normales");
  egal(r.pajemploi.heuresComplementaires, 20, "heures complémentaires déclarées");
  egal(r.pajemploi.joursActivite, 22, "jours d'activité");
  egal(r.exoneration, 997, "exonération");
  egal(r.indemnites.entretien, 12 * 340 + 10 * 396, "entretien");
  egal(r.impot, Math.round(r.netImposable * 0.05), "prélèvement à la source");
  egal(r.netAPayer, r.netDeclare + r.indemnites.total + r.exoneration - r.impot, "net à payer");
  egal(r.netSocial, 59739 + 997, "montant net social");
});

test("heures majorées au-delà de 45 h dans la semaine", () => {
  const d = donnees((x) => {
    ["07", "08", "09", "10", "11"].forEach((jj) => {
      x.jours["2026-12-" + jj] = { depart: "20:00" };
    });
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.totaux.complementairesMin, 600, "10 h complémentaires");
  egal(r.totaux.majoreesMin, 300, "5 h majorées");
  egal(r.remuneration.complementaires, 4480, "complémentaires");
  egal(r.remuneration.majorees, 2464, "majorées à +10 %");
  egal(r.exonerationLegale, 785, "exonération légale");
  egal(r.jours.find((j) => j.date === "2026-12-11").majoreesMin, 180, "les dernières heures de la semaine sont majorées");
});

test("semaine à cheval sur deux mois", () => {
  const d = donnees((x) => {
    ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].forEach((date) => {
      x.jours[date] = { depart: "20:00" };
    });
  });
  const nov = C.calculerMois(d, 2026, 11), dec = C.calculerMois(d, 2026, 12);
  egal(nov.totaux.complementairesMin, 180, "novembre : complémentaires");
  egal(nov.totaux.majoreesMin, 0, "novembre : majorées");
  egal(dec.totaux.complementairesMin, 420, "décembre : complémentaires");
  egal(dec.totaux.majoreesMin, 300, "décembre : majorées");
});

test("absence déduite : salaire × heures d'absence / heures du mois", () => {
  const d = donnees((x) => {
    x.jours["2026-12-02"] = { statut: "absence_deduite", motif: "Congé sans solde" };
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.totaux.theoriqueMin, 23 * 420, "heures théoriques");
  egal(r.remuneration.retenue, 2954, "retenue");
  egal(r.remuneration.brut, 67951 - 2954, "brut");
  egal(r.totaux.joursAccueil, 21, "jours d'accueil");
  egal(r.pajemploi.joursActivite, 21, "jours d'activité");
});

test("absence rémunérée et congé payé : salaire maintenu, pas d'entretien", () => {
  const d = donnees((x) => {
    x.jours["2026-12-02"] = { statut: "absence_payee" };
    x.jours["2026-12-03"] = { statut: "conge_paye" };
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.remuneration.brut, 67951, "brut");
  egal(r.totaux.joursAccueil, 20, "jours d'accueil");
  egal(r.indemnites.entretien, 20 * 340, "entretien");
  egal(r.totaux.conges.length, 1, "jours de congé");
});

test("jour férié travaillé : +10 %, et +100 % le 1er mai", () => {
  const noel = C.calculerMois(donnees((x) => { x.jours["2026-12-25"] = { statut: "accueil" }; }), 2026, 12);
  egal(noel.remuneration.majorationFerie, 314, "Noël");
  egal(noel.totaux.joursAccueil, 23, "jours d'accueil");
  const mai = C.calculerMois(donnees((x) => { x.jours["2026-05-01"] = { statut: "accueil" }; }), 2026, 5);
  egal(mai.remuneration.majorationFerie, 3136, "1er mai");
});

test("entrée en cours de mois : les jours avant le contrat sont déduits", () => {
  const r = C.calculerMois(donnees((x) => { x.parametres.contrat.dateDebut = "2026-12-15"; }), 2026, 12);
  egal(r.totaux.deduitMin, 10 * 420, "heures déduites");
  egal(r.remuneration.retenue, 29544, "retenue");
  egal(r.totaux.joursAccueil, 12, "jours d'accueil");
});

test("indemnité de précarité en fin de CDD", () => {
  const d = donnees((x) => {
    x.parametres.contrat.type = "CDD";
    x.parametres.contrat.dateDebut = "2026-11-01";
    x.parametres.contrat.dateFin = "2026-12-31";
  });
  egal(C.calculerMois(d, 2026, 11).remuneration.precarite, 0, "novembre");
  const dec = C.calculerMois(d, 2026, 12);
  egal(dec.remuneration.precarite, 13590, "10 % de deux mois de brut");
  egal(dec.remuneration.brut, 67951 + 13590, "brut de décembre");
});

test("valeurs Pajemploi saisies : elles remplacent l'estimation", () => {
  const d = donnees((x) => {
    x.jours["2026-12-01"] = { depart: "19:00" };
    x.mois["2026-12"] = { ajustements: { exonerationPajemploi: 1.5, netImposablePajemploi: 600, acompte: 100 } };
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.exoneration, 150, "exonération saisie");
  egal(r.netImposable, 60000, "net imposable saisi");
  egal(r.netAPayer, r.netDeclare + r.indemnites.total + 150 - 10000, "acompte déduit");
});

test("mois validé : il garde les paramètres du jour de la validation", () => {
  const d = donnees();
  d.mois["2026-12"] = { valide: { le: "2027-01-05", parametres: copie(d.parametres) } };
  d.parametres.contrat.tauxHoraireBrut = 5;
  egal(C.calculerMois(d, 2026, 12).remuneration.base, 67951, "mois validé");
  egal(C.calculerMois(d, 2027, 1).remuneration.base, 75833, "mois ouvert");
});

test("alerte si l'entretien passe sous le minimum conventionnel", () => {
  const d = donnees((x) => { x.parametres.baremes[2].minimumGaranti = 5; });
  egal(C.calculerMois(d, 2026, 12).alertes.length, 1, "alertes");
});

test("compteurs de congés payés", () => {
  const d = donnees((x) => {
    x.parametres.contrat.dateDebut = "2025-01-06";
    ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"].forEach((date) => { x.jours[date] = { statut: "conge_paye" }; });
    x.parametres.conges.prisNonSaisis["2026"] = 30;
  });
  const c = C.compteursConges(d, 2026, 12);
  egal(c.anneePeriode, 2026, "période");
  egal(c.n1.acquis, 30, "acquis N-1");
  egal(c.n1.reste, 0, "reste N-1");
  egal(c.enCours.mois, 7, "mois travaillés");
  egal(c.enCours.acquis, 17.5, "acquis en cours");
  egal(c.enCours.pris, 5, "pris par anticipation (4 jours posés = 5 jours ouvrables)");
});

test("aide congés payés : dixième contre maintien", () => {
  const a = C.aideCongesPayes(donnees(), 2026);
  egal(a.moisComptes, 12, "mois");
  egal(a.joursAcquis, 30, "jours acquis");
  egal(a.brutReference, 12 * 67951, "brut de référence");
  egal(a.maintien, 78405, "maintien : 5 semaines");
  egal(a.dixieme, 81541, "dixième");
  egal(a.complement, 3136, "complément");
});

test("un fichier ancien est complété avec les valeurs par défaut", async () => {
  const { normaliser } = await import("../src/donnees/modele.js");
  const d = normaliser({ parametres: { contrat: { tauxHoraireBrut: 5, planning: { 1: null } } }, jours: {} });
  egal(d.parametres.contrat.tauxHoraireBrut, 5, "valeur conservée");
  egal(d.parametres.contrat.planning[1], null, "jour désactivé conservé");
  egal(d.parametres.contrat.planning[2].debut, "10:00", "jour manquant complété");
  egal(d.parametres.baremes.length, 3, "barèmes ajoutés");
  assert.throws(() => normaliser({ autre: 1 }));
});
