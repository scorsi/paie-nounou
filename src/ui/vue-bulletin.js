// Écran « Bulletin » : le bulletin de salaire du mois, prêt à imprimer ou à enregistrer en PDF.

import * as C from "../calcul/index.js";
import { JOURS, dateFr, duree, euros, h, heures, nombre, periodes, taux, titreMois, tronque } from "./format.js";
import { libellePalier, lignesRemuneration } from "./lignes.js";

const S = C.STATUTS;
const CODES = { [S.FERIE]: "F", [S.CONGE_PAYE]: "CP", [S.ABSENCE_PAYEE]: "AR", [S.ABSENCE_DEDUITE]: "AD", [S.HORS_CONTRAT]: "–" };
const LEGENDE = "F : férié chômé · FT : férié travaillé · CP : congé payé · AR : absence rémunérée · AD : absence déduite";
const NOTE_HEURES = "Les heures d'un férié chômé, d'un congé payé ou d'une absence rémunérée sont celles du planning : elles sont payées sans accueil.";

const texte = (valeur) => h(valeur).replace(/\n/g, "<br>");
const montant = euros; // toutes les lignes monétaires portent le symbole €

// ---------------------------------------------------------------- calendrier

function motif(j) {
  if (j.statut === S.ACCUEIL) return (j.ferie ? "FT" : "") + (j.deduitMin ? " −" + heures(j.deduitMin) + "h" : "");
  return CODES[j.statut] || "";
}

// Une bande de 16 colonnes : les jours 1 à 16, puis 17 à 31.
function bande(jours) {
  const vides = "<td></td>".repeat(16 - jours.length);
  const rang = (libelle, valeur, classe) =>
    '<tr class="' + (classe || "") + '"><th scope="row">' + libelle + "</th>" +
    jours.map((j) => '<td class="' + (j.jourSemaine >= 6 ? "weekend" : "") + '">' + valeur(j) + "</td>").join("") + vides + "</tr>";
  const accueil = (fn) => (j) => (j.statut === S.ACCUEIL ? fn(j) : "");
  return rang("Jour", (j) => JOURS[j.jourSemaine].slice(0, 2) + "<br><b>" + +j.date.slice(8) + "</b>", "b-jours") +
    rang("Arrivée", accueil((j) => j.arrivee)) +
    rang("Départ", accueil((j) => j.depart)) +
    rang("Heures planning ou réelles", (j) => (j.statut === S.ACCUEIL ? heures(j.travailMin) : j.payeMin ? heures(j.payeMin) : ""), "fort") +
    rang("dont complémentaires", (j) => (j.complementairesMin ? heures(j.complementairesMin) : "")) +
    rang("dont majorées", (j) => (j.majoreesMin ? heures(j.majoreesMin) : "")) +
    rang("Entretien (€)", accueil((j) => nombre(j.entretien / 100))) +
    rang("Motif", motif);
}

// Détail des absences déduites, sous le calendrier : le motif choisi et la note
// saisis dans l'écran du mois, que les cases du calendrier ne peuvent pas contenir.
function detailAbsences(jours) {
  const parLibelle = new Map();
  jours.forEach((j) => {
    let libelle = "";
    if (j.statut === S.ABSENCE_DEDUITE) libelle = [j.motif, j.note].filter(Boolean).join(" — ");
    else if (j.statut === S.ACCUEIL && j.deduitMin && j.note) libelle = heures(j.deduitMin) + " h déduite(s) — " + j.note;
    if (!libelle) return;
    if (!parLibelle.has(libelle)) parLibelle.set(libelle, []);
    parLibelle.get(libelle).push(j.date);
  });
  if (!parLibelle.size) return "";
  return '<p class="b-note">AD — ' + [...parLibelle].map(([libelle, dates]) => periodes(dates) + " : " + h(libelle)).join(" · ") + "</p>";
}

// ---------------------------------------------------------------- blocs

function blocParties(r) {
  const p = r.parametres, e = p.employeur, s = p.salarie, c = p.contrat, enfant = p.enfant;
  const ligne = (libelle, valeur) => (valeur ? "<dt>" + libelle + "</dt><dd>" + valeur + "</dd>" : "");
  return '<div class="b-parties"><section><h2>Employeur</h2><dl>' +
    ligne("Nom, prénom", texte(e.nom)) +
    ligne("Adresse", texte(e.adresse)) +
    ligne("Enfant accueilli", texte(enfant.nom) + (dateFr(enfant.dateNaissance) ? " (né(e) le " + dateFr(enfant.dateNaissance) + ")" : "")) +
    ligne("N° Pajemploi", texte(e.numeroPajemploi)) +
    ligne("Déclaration", "Urssaf service Pajemploi" + (e.adresseDeclaration ? "<br>" + texte(e.adresseDeclaration) : "")) +
    "</dl></section><section><h2>Salarié(e)</h2><dl>" +
    ligne("Nom, prénom", texte(s.nom)) +
    ligne("Adresse", texte(s.adresse)) +
    ligne("Emploi occupé", texte(s.emploi)) +
    ligne("N° salarié(e)", texte(s.numeroSalarie)) +
    ligne("N° Sécurité sociale", texte(s.numeroSecu)) +
    ligne("Contrat", "CDI" + (dateFr(c.dateDebut) ? ", entrée le " + dateFr(c.dateDebut) : "")) +
    "</dl></section></div>";
}

function blocSynthese(r) {
  const t = r.totaux, m = r.mensualisation;
  return '<table class="b-synthese"><tr>' +
    "<th>Nombre d'heures d'accueil dans le mois</th><td>" + heures(t.travailMin) + "</td>" +
    "<th>Mensualisation (année complète)</th><td>" + tronque(m.heuresMensuellesMin / 60) + " h</td></tr><tr>" +
    "<th>dont heures complémentaires et majorées non prévues</th><td>" + heures(t.complementairesMin + t.majoreesMin) + "</td>" +
    "<th>Jours d'accueil · présence réelle de l'enfant</th><td>" + t.joursAccueil + " j · " + duree(t.presenceMin) + "</td></tr><tr>" +
    "<th>Salaire horaire net de base</th><td>" + euros(r.pajemploi.tauxHoraireNet) + "</td>" +
    "<th>Salaire horaire brut de base</th><td>" + tronque(m.taux10k / 10000) + " €</td></tr></table>";
}

function blocRemuneration(r) {
  return '<table class="b-table"><thead><tr><th>Rémunération</th><th>Base</th><th>Nombre</th><th>Montant</th></tr></thead><tbody>' +
    lignesRemuneration(r).map((l) =>
      "<tr><td>" + h(l.libelle) + '</td><td class="num">' + h(l.base || "") + '</td><td class="num">' + h(l.nombre || "") +
      '</td><td class="num">' + (l.montant ? montant(l.montant) : "") + "</td></tr>").join("") +
    '</tbody><tfoot><tr><th colspan="3">Total brut</th><td class="num">' + montant(r.remuneration.brut) + "</td></tr>" +
    '<tr><th colspan="3">Salaire brut corrigé URSSAF (recalculé à partir du net déclaré, base des cotisations)</th><td class="num">' +
    montant(r.brutUrssaf ?? r.remuneration.brut) + "</td></tr></tfoot></table>";
}

function blocCotisations(r) {
  const c = r.cotisations;
  const part = (tauxPart, somme) => (tauxPart ? '<td class="num">' + taux(tauxPart) + '</td><td class="num">' + montant(somme) + "</td>" : "<td></td><td></td>");
  return '<table class="b-table"><thead><tr><th rowspan="2">Cotisations sociales</th><th rowspan="2">Base</th>' +
    '<th colspan="2">Part salariale</th><th colspan="2">Part patronale</th></tr>' +
    "<tr><th>Taux</th><th>Montant</th><th>Taux</th><th>Montant</th></tr></thead><tbody>" +
    c.lignes.map((l) => "<tr><td>" + h(l.libelle) + '</td><td class="num">' + montant(l.base) + "</td>" + part(l.tauxSalarie, l.salarie) + part(l.tauxEmployeur, l.employeur) + "</tr>").join("") +
    '</tbody><tfoot><tr><th colspan="2">Total des cotisations</th><td></td><td class="num">' + montant(c.totalSalarie) +
    '</td><td></td><td class="num">' + montant(c.totalEmployeur) + "</td></tr>" +
    '<tr class="b-net"><th colspan="5">Salaire net déclaré</th><td class="num">' + montant(r.netDeclare) + "</td></tr></tfoot></table>";
}

function blocIndemnites(r) {
  const ind = r.indemnites, p = r.parametres.indemnites;
  const ligne = (libelle, base, nb, somme) =>
    "<tr><td>" + libelle + '</td><td class="num">' + base + '</td><td class="num">' + nb + '</td><td class="num">' + (somme ? montant(somme) : "") + "</td></tr>";
  const entretien = ind.paliersEntretien.length
    ? ind.paliersEntretien.map((pal) => ligne("Indemnités d'entretien, " + libellePalier(pal), montant(pal.montant), pal.jours, pal.montant * pal.jours)).join("")
    : ligne("Indemnités d'entretien", "", "", 0);
  return '<table class="b-table"><thead><tr><th>Indemnités d\'entretien, nourriture et transport</th><th>Base</th><th>Nombre</th><th>Montant</th></tr></thead><tbody>' +
    entretien +
    ligne("Indemnités de repas", tronque(p.repas) + " €", ind.nbRepas || "", ind.repas) +
    ligne("Indemnités de goûter", tronque(p.gouter) + " €", ind.nbGouters || "", ind.gouter) +
    ligne("Indemnités kilométriques", tronque(p.km) + " €", ind.kmNombre ? tronque(ind.kmNombre) : "", ind.km) +
    (ind.rupture ? ligne("Indemnité de rupture", "", "", ind.rupture) : "") +
    (ind.divers ? ligne("Divers", "", "", ind.divers) : "") +
    '</tbody><tfoot><tr><th colspan="3">Total des indemnités</th><td class="num">' + montant(ind.total) + "</td></tr></tfoot></table>";
}

function libelleCumul(cumul) {
  const [annee, mois] = cumul.depuis.split("-");
  return "Cumul imposable de l'année fiscale " + cumul.annee + (dateFr(cumul.arreteAu) ? " au " + dateFr(cumul.arreteAu) : "") +
    (cumul.complet ? "" : " (depuis " + mois + "/" + annee + ")");
}

function blocNet(r, cumul) {
  const a = r.ajustements;
  const estime = (saisie) => (saisie === undefined || saisie === "" ? " *" : "");
  const ligne = (libelle, valeur, classe) => '<tr class="' + (classe || "") + '"><th>' + libelle + '</th><td class="num">' + valeur + "</td></tr>";
  return '<table class="b-table b-paie"><tbody>' +
    ligne("Salaire net déclaré (y compris indemnités)", montant(r.netAvecIndemnites)) +
    ligne("Montant de l'exonération au titre des heures complémentaires et majorées" + estime(a.exonerationPajemploi), montant(r.exoneration)) +
    ligne("Net à payer avant l'impôt sur le revenu", montant(r.netAvantImpot), "fort") +
    ligne("Salaire net imposable (tenant compte de l'exonération fiscale)" + estime(a.netImposablePajemploi), montant(r.netImposable)) +
    ligne("Taux de prélèvement à la source", taux(r.tauxPas)) +
    ligne("Impôt sur le revenu prélevé à la source", montant(r.impot)) +
    ligne("Acompte", montant(r.acompte)) +
    ligne("Montant net social", montant(r.netSocial)) +
    ligne(libelleCumul(cumul), montant(cumul.montant)) +
    ligne("Net à payer", euros(r.netAPayer), "b-net") +
    "</tbody></table>";
}

function blocPied(r, cp) {
  const p = r.parametres, t = r.totaux, a = r.ajustements;
  const an = cp.anneePeriode;
  const rang = (libelle, n1, enCours) => "<tr><th>" + libelle + '</th><td class="num">' + n1 + '</td><td class="num">' + enCours + "</td></tr>";
  const jours = (n) => nombre(n, n % 1 ? 1 : 0);
  return '<div class="b-pied"><div><table class="b-table"><thead><tr><th>Congés payés (jours ouvrables)</th><th>' + (an - 1) + "–" + an + "</th><th>" + an + "–" + (an + 1) + "</th></tr></thead><tbody>" +
    rang("Mois travaillés", cp.n1.mois, cp.enCours.mois) +
    rang("Acquis (2,5 jours par mois)", jours(cp.n1.acquis), jours(cp.enCours.acquis)) +
    rang("Pris", jours(cp.n1.pris), jours(cp.enCours.pris)) +
    rang("Reste à prendre", jours(cp.n1.reste), jours(cp.enCours.reste)) +
    "</tbody></table>" +
    '<p class="b-encadre"><b>Pour le calcul de l\'abattement fiscal</b> — journées de 8 h et plus : ' + t.jours8h +
    " · heures des journées de moins de 8 h : " + heures(t.heuresMoins8hMin) + "</p></div>" +
    '<div class="b-signature"><p>Fait à : ' + h(p.employeur.ville) + "<br>Le : " + dateFr(a.datePaiement) + "<br>Mode de règlement : " + h(p.contrat.modeReglement) + "</p>" +
    '<div class="b-signatures"><div>Signature de l\'employeur</div><div>Signature de la salariée</div></div>' +
    '<p class="b-note">Signatures non obligatoires.</p></div></div>';
}

export function htmlBulletin(r, compteurs, cumul) {
  const a = r.ajustements;
  const aDesEstimations = [a.exonerationPajemploi, a.netImposablePajemploi].some((v) => v === undefined || v === "");
  return '<article class="bulletin">' +
    '<header class="b-titre"><h1>Bulletin de salaire</h1><p>' + titreMois(r.annee, r.mois) + " — période du " + dateFr(r.debut) + " au " + dateFr(r.fin) + " inclus" +
    (dateFr(a.datePaiement) ? " — payé le " + dateFr(a.datePaiement) : "") + "</p></header>" +
    '<p class="b-convention">Convention collective nationale des particuliers employeurs et de l\'emploi à domicile (IDCC 3239) — ' +
    "Assistant maternel agréé — Code NAF 88.91A</p>" +
    blocParties(r) +
    '<table class="b-calendrier"><tbody>' + bande(r.jours.slice(0, 16)) + "</tbody><tbody>" + bande(r.jours.slice(16)) + "</tbody></table>" +
    '<p class="b-note">' + LEGENDE + "</p>" + detailAbsences(r.jours) + '<p class="b-note">' + NOTE_HEURES + "</p>" +
    blocSynthese(r) + blocRemuneration(r) + blocCotisations(r) +
    '<div class="b-deux">' + blocIndemnites(r) + blocNet(r, cumul) + "</div>" +
    (aDesEstimations ? '<p class="b-note">* Montant estimé selon la méthode de calcul de Pajemploi. Le bulletin émis par Pajemploi fait foi.</p>' : "") +
    blocPied(r, compteurs) +
    '<p class="b-note centre">Dans votre intérêt, et pour vous aider à faire valoir vos droits, conservez ce bulletin de salaire sans limitation de durée.</p>' +
    "</article>";
}

// ---------------------------------------------------------------- écran

export function rendre(app) {
  const { donnees, annee, mois } = app.etat;
  const r = C.calculerMois(donnees, annee, mois);
  return '<section class="barre-mois sans-impression">' +
    '<button type="button" data-action="mois-precedent" aria-label="Mois précédent">◀</button>' +
    "<h1>" + titreMois(annee, mois) + "</h1>" +
    '<button type="button" data-action="mois-suivant" aria-label="Mois suivant">▶</button>' +
    '<span class="pousse"></span>' +
    (r.valide ? "" : '<span class="pastille">Mois non validé</span>') +
    '<button type="button" class="principal" data-action="imprimer">Imprimer ou enregistrer en PDF</button></section>' +
    '<div class="sans-impression">' + r.alertes.map((x) => '<p class="alerte">' + h(x) + "</p>").join("") + "</div>" +
    htmlBulletin(r, C.compteursConges(donnees, annee, mois), C.cumulImposable(donnees, annee, mois));
}

export function surClic(app, action) {
  if (action !== "imprimer") return;
  // Le titre de la page sert de nom de fichier proposé pour le PDF.
  const { donnees, annee, mois } = app.etat;
  const titre = document.title;
  const nom = C.parametresPour(donnees, C.cleMois(annee, mois)).salarie.nom;
  document.title = "Bulletin de salaire " + C.cleMois(annee, mois) + (nom ? " - " + nom : "");
  window.addEventListener("afterprint", () => { document.title = titre; }, { once: true });
  window.print();
}
