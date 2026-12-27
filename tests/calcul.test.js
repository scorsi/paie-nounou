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
import { fusionner, nouvellesDonnees, normaliser, parametresParDefaut } from "../src/donnees/modele.js";
import { periodes } from "../src/ui/format.js";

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

test("les heures en plus se comptent au quart d'heure, sans arrondi à l'heure", () => {
  const j = jour("2026-12-01", { arrivee: "09:45", depart: "17:00" });
  egal(j.presenceMin, 435, "présence");
  egal(j.travailMin, 435, "travail");
  egal(j.supMin, 15, "un quart d'heure en plus");
  egal(j.entretien, 340, "entretien sous 8 h");
});

test("un contrat à la demi-heure ne crée pas d'heures complémentaires", () => {
  const d = donnees((x) => {
    for (let j = 1; j <= 5; j++) x.parametres.contrat.planning[j] = { debut: "10:00", fin: "17:30" };
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.remuneration.base, 72805, "salaire de base sur 37 h 30");
  egal(r.totaux.complementairesMin, 0, "aucune heure complémentaire sans dépassement");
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
  const j = jour("2026-12-01", { arrivee: "10:00", depart: "16:30" });
  egal(j.travailMin, 420, "les 7 heures du contrat restent dues");
  egal(j.supMin, 0, "pas d'heure en plus");
  egal(j.presenceMin, 390, "présence");
  egal(j.entretien, 340, "entretien");
});

test("férié chômé, congé payé, absence rémunérée : les heures du contrat sont payées sans accueil", () => {
  const noel = jour("2026-12-25");
  egal(noel.statut, "ferie", "Noël est férié chômé par défaut");
  egal(noel.payeMin, 420, "7 heures payées");
  egal(noel.travailMin, 0, "aucune heure travaillée");
  egal(noel.deduitMin, 0, "rien à déduire");
  egal(noel.entretien, 0, "pas d'indemnité d'entretien");
  egal(jour("2026-12-02", { statut: "conge_paye" }).payeMin, 420, "congé payé");
  egal(jour("2026-12-02", { statut: "absence_payee" }).payeMin, 420, "absence rémunérée");
  // Mai 2026 compte quatre fériés en semaine (1er, 8, 14 et 25) : le salaire reste entier.
  const mai = C.calculerMois(donnees(), 2026, 5);
  egal(mai.totaux.payeMin, 4 * 420, "28 heures payées sans accueil");
  egal(mai.remuneration.retenue, 0, "aucune retenue");
  egal(mai.remuneration.brut, 67951, "salaire mensualisé entier");
  egal(mai.totaux.joursAccueil, 17, "jours d'accueil");
  egal(mai.pajemploi.heuresNormales, 152, "heures normales déclarées : inchangées");
  egal(mai.pajemploi.joursActivite, 22, "jours d'activité : inchangés");
});

test("grille d'entretien au quart d'heure (depuis décembre 2026)", () => {
  const e = C.grilleEntretien(parametresParDefaut().indemnites, "2026-12-01");
  egal(e.depuis, "2026-12-01");
  egal(C.indemniteEntretien(0, e), 0);
  egal(C.indemniteEntretien(465, e), 340, "7 h 45");
  egal(C.indemniteEntretien(480, e), 352, "8 h");
  egal(C.indemniteEntretien(495, e), 363, "8 h 15");
  egal(C.indemniteEntretien(540, e), 396, "9 h");
  egal(C.indemniteEntretien(615, e), 451, "10 h 15");
  egal(C.indemniteEntretien(750, e), 550, "12 h 30");
  egal(C.indemniteEntretien(765, e), 561, "12 h 45, au-delà de la grille");
});

test("grille d'entretien forfaitaire (jusqu'en octobre 2026)", () => {
  const e = C.grilleEntretien(parametresParDefaut().indemnites, "2026-10-31");
  egal(e.depuis, "2026-01-01");
  egal(C.indemniteEntretien(360, e), 340, "6 h");
  egal(C.indemniteEntretien(615, e), 340, "10 h 15 : même montant");
});

test("grille d'entretien par paliers (novembre 2026)", () => {
  const e = C.grilleEntretien(parametresParDefaut().indemnites, "2026-11-30");
  egal(e.depuis, "2026-11-01");
  egal(C.indemniteEntretien(450, e), 340, "7 h 30");
  egal(C.indemniteEntretien(525, e), 340, "8 h 45 : moins de 9 h");
  egal(C.indemniteEntretien(540, e), 392, "9 h");
  egal(C.indemniteEntretien(585, e), 392, "9 h 45");
  egal(C.indemniteEntretien(600, e), 435, "10 h");
  egal(C.indemniteEntretien(720, e), 435, "12 h : le dernier palier s'applique");
});

test("la grille suit la date du jour : novembre par paliers, décembre au quart d'heure", () => {
  egal(jour("2026-11-30", { depart: "18:45" }).entretien, 340, "8 h 45 en novembre");
  egal(jour("2026-12-01", { depart: "18:45" }).entretien, 385, "8 h 45 en décembre");
  egal(jour("2026-10-30", { depart: "19:15" }).entretien, 340, "9 h 15 en octobre : forfait");
  const avant = C.calculerMois(donnees(), 2025, 12);
  assert.match(avant.alertes.join(" "), /Aucune grille d'entretien n'est en vigueur/, "mois antérieur à la première grille");
});

test("minimum conventionnel d'entretien : arrondi au centime supérieur", () => {
  egal(C.entretienMinimum(540, 4.25), 383, "9 h, minimum garanti 4,25");
  egal(C.entretienMinimum(540, 4.35), 392, "9 h, minimum garanti 4,35");
  egal(C.entretienMinimum(540, 4.39), 396, "9 h, minimum garanti 4,39");
  egal(C.entretienMinimum(120, 4.39), 265, "plancher journalier");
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
    x.jours["2026-10-16"] = { depart: "17:15" };
    x.parametres.salarie.tauxPas = 5;
  });
  const r = C.calculerMois(d, 2026, 10);
  egal(r.totaux.complementairesMin, 1215, "20 h 15 complémentaires, comptées au quart d'heure");
  egal(r.totaux.majoreesMin, 0, "heures majorées");
  egal(r.totaux.theoriqueMin, 22 * 420, "heures théoriques du mois");
  egal(r.remuneration.complementaires, 9073, "20,25 h × 4,4803 €");
  egal(r.remuneration.arrondiMin, 45, "trois quarts d'heure d'arrondi");
  egal(r.remuneration.arrondiPajemploi, 9409 - 9073, "l'arrondi porte le total à 21 h × 4,4803 €");
  egal(r.remuneration.retenue, 441, "retenue pour 1 heure");
  egal(r.remuneration.brut, 67951 + 9409 - 441, "brut");
  egal(r.pajemploi.heuresNormales, 151, "heures normales");
  egal(r.pajemploi.heuresComplementaires, 21, "Pajemploi : total du mois arrondi à l'heure supérieure");
  egal(r.pajemploi.joursActivite, 22, "jours d'activité : une heure déduite ne retire pas un jour");
  egal(r.indemnites.entretien, 22 * 340, "entretien : forfait par jour en octobre");
  egal(r.impot, Math.round(r.netImposable * 0.05), "prélèvement à la source");
  egal(r.netAPayer, r.netDeclare + r.indemnites.total + r.exoneration - r.impot, "net à payer");
  egal(r.netSocial, r.netDeclare + r.exoneration, "montant net social");
});

test("mois à 20 heures complémentaires entières : mêmes montants que le bulletin d'exemple", () => {
  const d = donnees((x) => {
    ["01", "02", "05", "06", "07", "08", "09", "12", "13", "14"].forEach((jj) => {
      x.jours["2026-10-" + jj] = { depart: "19:00" };
    });
    x.jours["2026-10-15"] = { heuresDeduites: 1 };
  });
  const r = C.calculerMois(d, 2026, 10);
  egal(r.remuneration.brut, 76471, "brut");
  egal(r.cotisations.totalSalarie, 16732, "cotisations salariales");
  egal(r.netDeclare, 59739, "net déclaré");
  egal(r.pajemploi.heuresComplementaires, 20, "heures complémentaires déclarées");
  egal(r.exoneration, 997, "exonération");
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

test("absence déduite : salaire × heures d'absence / heures du mois", () => {
  const d = donnees((x) => {
    x.jours["2026-12-02"] = { statut: "absence_deduite", motif: "Congé sans solde" };
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.totaux.theoriqueMin, 23 * 420, "heures théoriques");
  egal(r.remuneration.retenue, 2954, "retenue");
  egal(r.remuneration.brut, 67951 - 2954, "brut");
  egal(r.totaux.joursAccueil, 21, "jours d'accueil");
  egal(r.pajemploi.joursActivite, 22, "jours d'activité : lissés, l'absence ne les réduit pas");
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

test("alerte si l'entretien passe sous le minimum conventionnel", () => {
  const d = donnees((x) => { x.parametres.baremes[2].minimumGaranti = 5; });
  egal(C.calculerMois(d, 2026, 12).alertes.length, 1, "alertes");
});

test("congés payés : suivi par année civile, un jour posé compte pour un jour", () => {
  const d = donnees((x) => {
    x.parametres.contrat.dateDebut = "2025-01-06";
    x.parametres.conges.prisHorsOutil = { 2025: 21.5 }; // pris en 2025, avant l'outil
    x.jours["2026-01-02"] = { statut: "conge_paye" };
    ["20", "21", "22", "23", "24"].forEach((j) => { x.jours["2026-04-" + j] = { statut: "conge_paye" }; });
    for (let j = 6; j <= 27; j++) {
      const date = C.iso(2026, 7, j);
      if (C.jourSemaine(date) <= 5 && j !== 28) x.jours[date] = { statut: "conge_paye" };
    }
  });
  const de = (c) => [c.n1.mois, c.n1.acquis, c.n1.pris, c.n1.reste, c.enCours.mois, c.enCours.acquis, c.enCours.pris, c.enCours.reste];
  assert.deepEqual(de(C.compteursConges(d, 2026, 1)), [12, 30, 22.5, 7.5, 1, 2.5, 0, 2.5], "janvier : 21,5 + 1 jour pris sur 2025");
  assert.deepEqual(de(C.compteursConges(d, 2026, 4)), [12, 30, 27.5, 2.5, 4, 10, 0, 10], "avril : une semaine de plus, soit 5 jours");
  assert.deepEqual(de(C.compteursConges(d, 2026, 7)), [12, 30, 30, 0, 7, 17.5, 13.5, 4], "juillet : 2025 soldée, le reste pris sur 2026");
  assert.deepEqual(de(C.compteursConges(d, 2026, 11)), [12, 30, 30, 0, 11, 27.5, 13.5, 14], "novembre : 14 jours à prendre");
  egal(C.compteursConges(d, 2026, 11).annee, 2026);
  // L'année suivante, rien ne repart de zéro : 2026 devient l'année précédente.
  assert.deepEqual(de(C.compteursConges(d, 2027, 2)), [12, 30, 13.5, 16.5, 2, 5, 0, 5], "février 2027");
});

test("congés payés : début de contrat en cours d'année, jours pris par anticipation, contrat sans date", () => {
  const d = donnees((x) => {
    x.parametres.contrat.dateDebut = "2026-09-15";
    x.jours["2026-10-05"] = { statut: "conge_paye" };
  });
  const c = C.compteursConges(d, 2026, 10);
  assert.deepEqual([c.n1.acquis, c.enCours.mois, c.enCours.acquis, c.enCours.pris, c.enCours.reste], [0, 2, 5, 1, 4], "septembre et octobre");
  ["06", "07", "08", "09", "12", "13"].forEach((j) => { d.jours["2026-10-" + j] = { statut: "conge_paye" }; });
  egal(C.compteursConges(d, 2026, 10).enCours.reste, -2, "7 jours pris pour 5 acquis : reste négatif");

  // Sans date de début, le suivi part de la plus ancienne année connue.
  const sansDate = donnees((x) => { x.parametres.conges.prisHorsOutil = { 2025: 21.5 }; });
  assert.deepEqual([C.compteursConges(sansDate, 2027, 1).n1.reste, C.compteursConges(sansDate, 2027, 1).enCours.acquis], [38.5, 2.5], "le reliquat de 2025 s'ajoute à celui de 2026");
});

test("congés payés : un instantané de l'ancien suivi (1er juin – 31 mai) est recalculé", () => {
  const d = donnees((x) => { x.jours["2026-12-28"] = { statut: "conge_paye" }; });
  valider(d, 2026, 12);
  egal(C.compteursConges(d, 2026, 12).annee, 2026, "instantané au nouveau format");
  d.mois["2026-12"].valide.conges = { anneePeriode: 2026, n1: { mois: 12, acquis: 30, pris: 19, reste: 11 }, enCours: { mois: 7, acquis: 17.5, pris: 0, reste: 17.5 } };
  assert.deepEqual(C.compteursConges(d, 2026, 12).enCours, { mois: 12, acquis: 30, pris: 0, reste: 30 }, "ancien format ignoré : compteur recalculé par année civile");
});

test("aide congés payés : dixième contre maintien, sur une année civile", () => {
  const a = C.aideCongesPayes(donnees(), 2026);
  egal(a.moisComptes, 12, "mois");
  egal(a.joursAcquis, 30, "jours acquis");
  egal(a.brutReference, 12 * 67951, "brut de référence");
  egal(a.maintien, 94086, "maintien : 30 jours posés, soit 6 semaines de 35 h");
  egal(a.dixieme, 81541, "dixième");
  egal(a.complement, 0, "le maintien est plus favorable : rien à verser en plus");
});

test("salaire brut corrigé URSSAF : bulletin d'exemple reproduit de bout en bout", () => {
  // 21 jours prévus dont un férié, 2 journées déduites, 30 h 45 d'heures en plus.
  const d = donnees((x) => {
    x.jours["2026-11-05"] = { statut: "absence_deduite" };
    x.jours["2026-11-06"] = { statut: "absence_deduite" };
    const enPlus = { "02": 150, "03": 30, "04": 90, "09": 90, "10": 75, "12": 150, "13": 135, "16": 105, "17": 90, "18": 90, "19": 105, "20": 120, "23": 105, "24": 60, "25": 90, "26": 120, "27": 120, "30": 120 };
    Object.entries(enPlus).forEach(([jj, minutes]) => { x.jours["2026-11-" + jj] = { depart: C.heureDe(1020 + minutes) }; });
  });
  const r = C.calculerMois(d, 2026, 11);
  egal(r.totaux.complementairesMin, 30 * 60 + 45, "30 h 45 complémentaires");
  egal(r.remuneration.complementaires, 13777, "30,75 h au taux normal");
  egal(r.remuneration.arrondiPajemploi, 112, "le quart d'heure d'arrondi est payé");
  egal(r.remuneration.retenue, 6472, "14 h déduites sur 147 h");
  egal(r.remuneration.brut, 75368, "brut calculé");
  egal(r.netDeclare, 58879, "net à déclarer");
  egal(r.brutUrssaf, 75370, "brut recalculé par l'Urssaf à partir du net");
  egal(r.cotisations.totalSalarie, 16490, "cotisations salariales du bulletin");
  egal(r.cotisations.totalEmployeur, 33320, "cotisations patronales du bulletin");
  egal(r.pajemploi.heuresNormales, 138, "heures normales, arrondies à l'heure supérieure");
  egal(r.pajemploi.heuresComplementaires, 31, "heures complémentaires déclarées");
  egal(r.pajemploi.joursActivite, 22, "jours d'activité lissés sur l'année, malgré 2 jours déduits");
  egal(r.exoneration, 1532, "exonération du bulletin");
  egal(r.netSocial, 58879 + 1532, "montant net social du bulletin");
  egal(r.indemnites.entretien, 6484, "entretien : 11 jours à 3,40 € et 7 jours à 3,92 €");
  egal(r.netImposable, 56931, "net imposable du bulletin");
  egal(r.netAvantImpot, 66895, "net à payer avant impôt du bulletin");
});

test("sans heure en plus, le brut corrigé URSSAF est le brut calculé", () => {
  const r = C.calculerMois(donnees(), 2026, 12);
  egal(r.remuneration.arrondiPajemploi, 0, "pas d'arrondi");
  egal(r.brutUrssaf, r.remuneration.brut, "même brut");
});

// ---------------------------------------------------------------- semaines à cheval sur deux mois

test("semaine à cheval : elle est soldée dans le mois où elle se termine", () => {
  // Semaine du lundi 30 novembre au dimanche 6 décembre : 50 heures, dont 5 au-delà de 45.
  const d = donnees((x) => {
    ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].forEach((date) => {
      x.jours[date] = { depart: "20:00" };
    });
  });
  const nov = C.calculerMois(d, 2026, 11), dec = C.calculerMois(d, 2026, 12);
  egal(nov.totaux.complementairesMin, 180, "novembre : 3 h au taux normal");
  egal(nov.totaux.majoreesMin, 0, "novembre : pas de majoration avant la fin de la semaine");
  egal(dec.totaux.majoreesMin, 300, "décembre : les 5 dernières heures de la semaine sont majorées");
  egal(dec.totaux.complementairesMin, 420, "décembre : complémentaires");
  egal(dec.remuneration.majorationReport, 0, "aucune heure majorée ne tombe en novembre");
});

test("semaine à cheval : la majoration d'heures du mois précédent est versée en supplément", () => {
  // Semaine du lundi 28 septembre au dimanche 4 octobre : 3 jours de 11 h en septembre, 2 jours de 7 h en octobre.
  const d = donnees((x) => {
    ["2026-09-28", "2026-09-29", "2026-09-30"].forEach((date) => { x.jours[date] = { depart: "21:00" }; });
  });
  const sep = C.calculerMois(d, 2026, 9), oct = C.calculerMois(d, 2026, 10);
  egal(sep.totaux.complementairesMin, 720, "septembre : 12 h payées au taux normal");
  egal(sep.totaux.majoreesMin, 0, "septembre : aucune majoration");
  egal(oct.remuneration.reportMajoreesMin, 120, "octobre : 2 h de septembre dépassent les 45 h");
  egal(oct.remuneration.majorationReport, 90, "supplément de 10 % sur 2 h");
  egal(oct.totaux.majoreesMin, 0, "octobre : pas d'heure majorée propre");
  egal(oct.remuneration.brut, 67951 + 90, "brut d'octobre");
});

test("un mois ne dépend jamais des saisies d'un mois suivant", () => {
  const d = donnees((x) => {
    ["2026-09-28", "2026-09-29", "2026-09-30"].forEach((date) => { x.jours[date] = { depart: "21:00" }; });
  });
  const avant = JSON.stringify(C.calculerMois(d, 2026, 9));
  d.jours["2026-10-01"] = { statut: "absence_deduite" };
  d.jours["2026-10-02"] = { depart: "22:00" };
  egal(JSON.stringify(C.calculerMois(d, 2026, 9)), avant, "septembre inchangé");
});

test("les heures déduites ne comptent pas dans les 45 heures de la semaine", () => {
  const d = donnees((x) => {
    for (let j = 1; j <= 5; j++) x.parametres.contrat.planning[j] = { debut: "08:00", fin: "17:00" };
    x.jours["2026-12-07"] = { depart: "18:00" };
    x.jours["2026-12-11"] = { heuresDeduites: 2 };
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.totaux.majoreesMin, 0, "44 heures effectives : pas de majoration");
  egal(r.totaux.complementairesMin, 60, "une heure complémentaire");
});

// ---------------------------------------------------------------- validation d'un mois

function valider(d, annee, mois) {
  const cle = C.cleMois(annee, mois);
  d.mois[cle] = { ...d.mois[cle], valide: C.instantaneMois(d, annee, mois, "2027-01-05") };
}

test("mois validé : son résultat est figé, quoi qu'il arrive ensuite", () => {
  const d = donnees((x) => {
    x.jours["2026-12-01"] = { depart: "19:00" };
    x.jours["2026-12-03"] = { statut: "conge_paye" };
  });
  const attendu = C.calculerMois(d, 2026, 12);
  const conges = JSON.stringify(C.compteursConges(d, 2026, 12));
  valider(d, 2026, 12);

  d.parametres.contrat.tauxHoraireBrut = 5; // paramètres
  d.parametres.baremes.forEach((b) => { b.cotisations[2].salarie = 9; }); // barème
  d.parametres.conges.prisHorsOutil[2026] = 12; // compteurs de congés
  d.jours["2026-11-30"] = { depart: "22:00" }; // mois voisin, même semaine
  d.jours["2027-01-04"] = { statut: "absence_deduite" };
  d.mois["2026-11"] = { ajustements: { regularisation: 50 } };

  const apres = C.calculerMois(d, 2026, 12);
  egal(apres.valide, true, "marqué validé");
  for (const cle of ["remuneration", "cotisations", "totaux", "pajemploi", "indemnites", "jours", "netAPayer", "netImposable", "exoneration"]) {
    assert.deepEqual(apres[cle], attendu[cle], cle);
  }
  egal(JSON.stringify(C.compteursConges(d, 2026, 12)), conges, "compteurs de congés figés");
  egal(C.calculerMois(d, 2027, 1).remuneration.base, 75833, "un mois ouvert suit les nouveaux paramètres");
});

test("mois validé : impossible de le valider deux fois, ni avec un brut négatif", () => {
  const d = donnees();
  valider(d, 2026, 12);
  assert.throws(() => C.instantaneMois(d, 2026, 12, "2027-01-06"), /déjà validé/);
  d.mois["2027-01"] = { ajustements: { regularisation: -800 } };
  egal(C.calculerMois(d, 2027, 1).bloquant, true, "brut négatif");
  assert.throws(() => C.instantaneMois(d, 2027, 1, "2027-02-01"), /négatif/);
});

// ---------------------------------------------------------------- déclaration Pajemploi

test("jours d'activité : lissés sur l'année, nuls seulement si rien n'est payé", () => {
  egal(C.calculerMois(donnees(), 2026, 2).pajemploi.joursActivite, 22, "février complet");
  const absence = donnees((x) => { x.jours["2026-12-01"] = { statut: "absence_deduite" }; });
  egal(C.calculerMois(absence, 2026, 12).pajemploi.joursActivite, 22, "une journée déduite ne change pas les jours lissés");
  egal(C.calculerMois(donnees(), 2026, 5).pajemploi.joursActivite, 22, "ni quatre jours fériés");
  const avant = C.calculerMois(donnees((x) => { x.parametres.contrat.dateDebut = "2026-03-01"; }), 2026, 2);
  egal(avant.pajemploi.joursActivite, 0, "mois avant le début du contrat");
  egal(avant.remuneration.brut, 0, "aucun salaire");
  const dernierJour = C.calculerMois(donnees((x) => { x.parametres.contrat.dateDebut = "2026-12-31"; }), 2026, 12);
  egal(dernierJour.pajemploi.joursActivite, 22, "dès qu'un jour est payé, le mois est déclaré lissé");
});

test("repas : le nombre affiché suit les repas réellement comptés", () => {
  const d = donnees((x) => {
    x.parametres.indemnites.repas = 3;
    x.jours["2026-12-01"] = { repas: false };
  });
  const r = C.calculerMois(d, 2026, 12);
  egal(r.indemnites.nbRepas, 21, "22 jours d'accueil, un repas décoché");
  egal(r.indemnites.repas, 6300, "montant");
});

// ---------------------------------------------------------------- cumul imposable

test("cumul imposable : année fiscale, mois saisis, relevé Pajemploi comme point de départ", () => {
  const d = donnees((x) => {
    x.jours["2026-12-01"] = { depart: "18:00" }; // décembre est saisi
    x.jours["2027-01-04"] = { depart: "18:00" }; // janvier aussi
  });
  const dec = C.calculerMois(d, 2026, 12).netImposable, jan = C.calculerMois(d, 2027, 1).netImposable;

  egal(C.anneeFiscale(d, 2026, 11), 2026, "novembre, payé début décembre");
  egal(C.anneeFiscale(d, 2026, 12), 2027, "décembre, payé début janvier : année suivante");
  assert.deepEqual(C.cumulImposable(d, 2026, 12), { annee: 2027, montant: dec, complet: true, depuis: "2026-12", saisi: false, arreteAu: "" });
  assert.deepEqual(C.cumulImposable(d, 2027, 1), { annee: 2027, montant: dec + jan, complet: true, depuis: "2026-12", saisi: false, arreteAu: "" });

  // Mars saisi, février non : le cumul de mars est partiel, il ne s'invente pas février.
  d.jours["2027-03-01"] = { depart: "18:00" };
  const mars = C.cumulImposable(d, 2027, 3);
  egal(mars.complet, false, "partiel");
  egal(mars.depuis, "2027-03", "compté depuis mars");
  egal(mars.montant, C.calculerMois(d, 2027, 3).netImposable);

  // Le cumul relevé sur le bulletin de janvier sert de point de départ à février.
  d.mois["2027-01"] = { ajustements: { cumulImposable: 1200, dateCumulImposable: "2027-02-08" } };
  d.jours["2027-02-01"] = { depart: "18:00" };
  egal(C.cumulImposable(d, 2027, 1).montant, 120000, "relevé de janvier");
  egal(C.cumulImposable(d, 2027, 1).arreteAu, "2027-02-08", "date d'arrêté");
  egal(C.cumulImposable(d, 2027, 2).montant, 120000 + C.calculerMois(d, 2027, 2).netImposable, "février = relevé de janvier + février");
  egal(C.cumulImposable(d, 2027, 2).complet, true);

  // Un décembre payé le 31 décembre reste dans son année.
  d.mois["2026-12"] = { ajustements: { datePaiement: "2026-12-31" } };
  egal(C.anneeFiscale(d, 2026, 12), 2026, "payé en décembre");
});

test("cumul imposable d'un mois validé : figé, sauf le relevé Pajemploi saisi après coup", () => {
  const d = donnees((x) => { x.jours["2026-12-01"] = { depart: "18:00" }; });
  const avant = C.cumulImposable(d, 2026, 12).montant;
  valider(d, 2026, 12);
  d.parametres.contrat.tauxHoraireBrut = 9;
  egal(C.cumulImposable(d, 2026, 12).montant, avant, "figé à la validation");
  d.mois["2026-12"].ajustements = { cumulImposable: 600.5, dateCumulImposable: "2027-01-10" };
  assert.deepEqual([C.cumulImposable(d, 2026, 12).montant, C.cumulImposable(d, 2026, 12).arreteAu], [60050, "2027-01-10"], "relevé saisi après la validation");
  egal(C.calculerMois(d, 2026, 12).remuneration.base, 67951, "le reste du mois ne bouge pas");
});

// ---------------------------------------------------------------- alertes

test("alertes : barème pas encore en vigueur, contrat au-delà de 45 h, salaire sous le minimum", () => {
  assert.match(C.calculerMois(donnees(), 2025, 12).alertes.join(" "), /Aucun barème n'est en vigueur/);
  const long = donnees((x) => { for (let j = 1; j <= 5; j++) x.parametres.contrat.planning[j] = { debut: "08:00", fin: "18:00" }; });
  assert.match(C.calculerMois(long, 2026, 12).alertes.join(" "), /plus de 45 h par semaine/);
  const bas = donnees((x) => { x.parametres.contrat.tauxHoraireBrut = 3; });
  assert.match(C.calculerMois(bas, 2026, 2).alertes.join(" "), /minimum conventionnel \(3,64 €\)/);
  egal(C.calculerMois(donnees(), 2026, 12).alertes.length, 0, "aucune alerte dans le cas normal");
});

test("alerte d'entretien : 3,40 € pour 7 h 45 est un centime sous le minimum", () => {
  const d = donnees((x) => { x.jours["2026-12-01"] = { arrivee: "09:15" }; });
  const alertes = C.calculerMois(d, 2026, 12).alertes;
  egal(alertes.length, 1, "une alerte");
  assert.match(alertes[0], /3,40 € pour 7 h 45 de présence, sous le minimum conventionnel de 3,41 €/);
});

// ---------------------------------------------------------------- données et affichage

test("un fichier ancien est complété, un fichier invalide est refusé", () => {
  const ancien = { parametres: { contrat: { tauxHoraireBrut: 5, type: "CDI", arrondiTravailMinutes: 60, planning: { 1: null } } }, jours: {} };
  const d = normaliser(ancien);
  egal(d.parametres.contrat.tauxHoraireBrut, 5, "valeur conservée");
  egal(d.parametres.contrat.planning[1], null, "jour désactivé conservé");
  egal(d.parametres.contrat.planning[2].debut, "10:00", "jour manquant complété");
  egal(d.parametres.baremes.length, 3, "barèmes ajoutés");
  egal(ancien.mois, undefined, "le contenu d'origine n'est pas modifié");
  egal(C.calculerMois(d, 2026, 12).remuneration.base, 60667, "le calcul fonctionne (4 jours de 7 h à 5 €)");

  const valideAncien = normaliser({ parametres: {}, jours: { "2026-12-01": { depart: "18:40" } }, mois: { "2026-12": { ajustements: { acompte: 50 }, valide: { le: "2026-12-31", parametres: parametresParDefaut() } } } });
  egal(valideAncien.mois["2026-12"].valide, undefined, "un mois validé par une ancienne version est rouvert");
  egal(valideAncien.mois["2026-12"].ajustements.acompte, 50, "ses éléments sont conservés");
  egal(C.calculerMois(valideAncien, 2026, 12).totaux.complementairesMin, 105, "ses saisies aussi, recalculées au quart d'heure");

  // Ancien format : une seule grille d'entretien, sans date.
  const grilleAncienne = { forfait: 3.41, paliers: [{ minutes: 480, montant: 3.52 }], pasAuDela: 0.11 };
  const migre = normaliser({ parametres: { indemnites: { entretien: grilleAncienne, repas: 0 }, conges: { prisNonSaisis: { 2026: 12 } } }, jours: {},
    mois: { "2027-01": { valide: { le: "2027-02-01", parametres: { indemnites: { entretien: grilleAncienne } }, resultat: C.calculerMois(donnees(), 2027, 1) } } } });
  const grilles = migre.parametres.indemnites.grillesEntretien;
  egal(grilles.length, 3, "trois grilles après migration");
  egal(grilles.map((g) => g.depuis).join(" "), "2026-01-01 2026-11-01 2026-12-01", "les deux grilles antérieures fournies avec l'outil, puis l'ancienne");
  egal(grilles[2].forfait, 3.41, "l'ancienne grille garde ses montants");
  egal(migre.parametres.indemnites.entretien, undefined, "l'ancien champ disparaît");
  assert.deepEqual(migre.parametres.conges, { prisHorsOutil: {} }, "l'ancien réglage des congés, par période juin–mai, n'est pas repris");
  egal(migre.mois["2027-01"].valide.parametres.indemnites.grillesEntretien.length, 1, "un mois validé garde la seule grille qui a servi");

  const sain = normaliser({ parametres: { contrat: null, indemnites: "x" } });
  egal(sain.parametres.contrat.tauxHoraireBrut, 4.4803, "une rubrique vide reprend les valeurs par défaut");
  assert.throws(() => normaliser({ autre: 1 }), /pas un fichier de l'outil/);
  assert.throws(() => normaliser({ version: 99, parametres: {} }), /version plus récente/);
  assert.throws(() => normaliser({ parametres: { baremes: [{ depuis: "2026-01-01" }] } }), /cotisations/);
  assert.throws(() => normaliser({ parametres: {}, jours: [] }), /jours saisis/);
  assert.throws(() => normaliser({ parametres: { indemnites: { grillesEntretien: [{ paliers: [] }] } } }), /grille d'entretien n'a pas de date/);
  assert.throws(() => normaliser({ parametres: {}, mois: { "2026-12": { valide: { parametres: null } } } }), /mois validé/);
});

test("complément d'historique : des mois s'ajoutent, rien d'existant n'est modifié", () => {
  // Données en place : paramètres personnalisés, novembre saisi.
  const enPlace = donnees((x) => {
    x.parametres.employeur.nom = "MARTIN Claire";
    x.parametres.salarie.nom = "DURAND Sophie";
    x.jours["2026-11-03"] = { depart: "18:00" };
  });
  // Historique : septembre validé avec le contrat de l'époque (6 h par jour), et novembre.
  const ancien = donnees((x) => {
    for (let j = 1; j <= 5; j++) x.parametres.contrat.planning[j] = { debut: "11:00", fin: "17:00" };
    x.parametres.salarie.tauxPas = 4;
    x.jours["2026-09-01"] = { depart: "18:00" };
    x.jours["2026-11-04"] = { depart: "19:00" };
  });
  ancien.mois["2026-09"] = { valide: C.instantaneMois(ancien, 2026, 9, "2026-10-05") };
  const complement = { complement: true, version: 1, jours: ancien.jours, mois: ancien.mois };

  const f = fusionner(enPlace, complement);
  assert.deepEqual([f.ajoutes, f.ignores], [["2026-09"], ["2026-11"]], "septembre ajouté, novembre déjà présent");
  egal(f.donnees.jours["2026-09-01"].depart, "18:00", "jours de septembre ajoutés");
  egal(f.donnees.jours["2026-11-04"], undefined, "novembre n'est pas complété");
  egal(f.donnees.jours["2026-11-03"].depart, "18:00", "ni modifié");
  egal(f.donnees.parametres.contrat.planning[1].debut, "10:00", "les paramètres courants ne bougent pas");
  egal(enPlace.mois["2026-09"], undefined, "les données d'origine ne sont pas modifiées");

  const septembre = C.calculerMois(f.donnees, 2026, 9);
  egal(septembre.valide, true, "septembre reste validé");
  egal(septembre.mensualisation.hebdoMin, 1800, "avec son contrat de 30 h");
  egal(septembre.parametres.salarie.nom, "DURAND Sophie", "les identités vides sont reprises des données en place");
  egal(septembre.parametres.salarie.tauxPas, 4, "mais pas le taux de prélèvement, propre au mois");

  assert.throws(() => fusionner(enPlace, { jours: {}, mois: {} }), /complément d'historique/);
  assert.throws(() => fusionner(enPlace, { complement: true, version: 9, jours: {}, mois: {} }), /version plus récente/);
});

test("un statut inconnu dans les données est ignoré", () => {
  egal(jour("2026-12-01", { statut: '"><img src=x>' }).statut, "accueil");
});

test("regroupement des congés : seul un week-end ne coupe pas une période", () => {
  egal(periodes(["2026-12-07", "2026-12-09"]), "le 07/12, le 09/12", "lundi et mercredi restent séparés");
  egal(periodes(["2026-12-04", "2026-12-07", "2026-12-08"]), "du 04/12 au 08/12 inclus", "vendredi, lundi, mardi");
  egal(periodes(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]), "du 28/12 au 31/12 inclus");
});
