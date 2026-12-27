// Écran « Mois » : saisie jour par jour, éléments du mois et résumé du calcul.

import * as C from "../calcul/index.js";
import { JOURS, dateFr, duree, euros, h, heures, taux, titreMois } from "./format.js";
import { lignesRemuneration } from "./lignes.js";

const S = C.STATUTS;

export const LIBELLES_STATUT = {
  [S.ACCUEIL]: "Accueil",
  [S.ABSENCE_PAYEE]: "Absence rémunérée",
  [S.ABSENCE_DEDUITE]: "Absence déduite",
  [S.CONGE_PAYE]: "Congé payé",
  [S.FERIE]: "Férié chômé",
  [S.REPOS]: "—",
  [S.HORS_CONTRAT]: "Hors contrat",
};

// Éléments qui arrivent avec le bulletin Pajemploi et ne changent aucun calcul :
// ils restent modifiables sur un mois validé.
const LIBRES = ["cumulImposable", "dateCumulImposable"];

const MOTIFS = ["Maladie de la salariée", "Congé sans solde", "Enfant malade (non accueilli)", "Autre"];

// ---------------------------------------------------------------- tableau des jours

// Valeurs calculées d'une ligne. Les heures prévues d'un férié chômé, d'un congé
// payé ou d'une absence rémunérée sont payées sans accueil : elles s'affichent
// dans la colonne « Payé », en retrait.
function cellules(j) {
  const accueil = j.statut === S.ACCUEIL;
  return {
    presence: accueil ? duree(j.presenceMin) : "",
    travail: accueil ? duree(j.travailMin) : j.payeMin ? duree(j.payeMin) : "",
    comp: j.complementairesMin ? duree(j.complementairesMin) : "",
    maj: j.majoreesMin ? duree(j.majoreesMin) : "",
    entretien: accueil ? euros(j.entretien) : "",
  };
}

function ligneJour(j, saisie, o) {
  const fige = o.fige ? " disabled" : "";
  const cible = 'data-jour="' + j.date + '"';
  const accueil = j.statut === S.ACCUEIL, deduite = j.statut === S.ABSENCE_DEDUITE;
  const c = cellules(j);

  let statut = '<span class="discret">Hors contrat</span>';
  if (j.statut !== S.HORS_CONTRAT) {
    const choix = j.prevu ? [S.ACCUEIL, S.ABSENCE_PAYEE, S.ABSENCE_DEDUITE, S.CONGE_PAYE, S.FERIE] : [S.REPOS, S.ACCUEIL];
    statut = "<select " + cible + ' data-champ="statut" aria-label="Statut"' + fige + ">" +
      choix.map((s) => '<option value="' + s + '"' + (s === j.statut ? " selected" : "") + ">" + LIBELLES_STATUT[s] + "</option>").join("") + "</select>";
  }

  let horaires = "<td></td><td></td>";
  if (accueil) {
    horaires = ["arrivee", "depart"].map((champ) =>
      '<td><input type="time" step="900" ' + cible + ' data-champ="' + champ + '" value="' + j[champ] + '" aria-label="' +
      (champ === "arrivee" ? "Heure d'arrivée" : "Heure de départ") + '"' + fige + "></td>").join("");
  } else if (deduite) {
    const motifs = MOTIFS.includes(j.motif) || !j.motif ? MOTIFS : MOTIFS.concat(j.motif);
    horaires = '<td colspan="2"><select ' + cible + ' data-champ="motif" aria-label="Motif"' + fige + '><option value="">Motif…</option>' +
      motifs.map((m) => "<option" + (m === j.motif ? " selected" : "") + ">" + h(m) + "</option>").join("") + "</select></td>";
  }

  const aDeduire = (accueil && j.prevu) || deduite
    ? '<input type="number" class="court" min="0" step="0.25" ' + cible + ' data-champ="heuresDeduites" value="' + h(saisie.heuresDeduites ?? "") +
      '" placeholder="' + (deduite ? heures(j.prevuMin) : "0") + '" aria-label="Heures à déduire"' + fige + ">"
    : "";

  let options = "";
  if (o.repas) options += "<td>" + (accueil ? '<input type="checkbox" ' + cible + ' data-champ="repas"' + (saisie.repas !== false ? " checked" : "") + ' aria-label="Repas"' + fige + ">" : "") + "</td>";
  if (o.gouter) options += "<td>" + (accueil ? '<input type="checkbox" ' + cible + ' data-champ="gouter"' + (saisie.gouter !== false ? " checked" : "") + ' aria-label="Goûter"' + fige + ">" : "") + "</td>";
  if (o.km) options += "<td>" + (accueil ? '<input type="number" class="court" min="0" step="0.1" ' + cible + ' data-champ="km" value="' + h(saisie.km ?? "") + '" aria-label="Kilomètres"' + fige + ">" : "") + "</td>";

  const classes = ["j-" + j.statut];
  if (j.jourSemaine >= 6) classes.push("weekend");
  return '<tr data-date="' + j.date + '" class="' + classes.join(" ") + '">' +
    '<th scope="row"><span class="jour-nom">' + JOURS[j.jourSemaine] + "</span> " + +j.date.slice(8) +
    (j.ferie ? ' <span class="pastille" title="' + h(j.ferie) + '">férié</span>' : "") + "</th>" +
    "<td>" + statut + "</td>" + horaires +
    '<td class="num" data-c="presence">' + c.presence + "</td>" +
    '<td class="num' + (j.payeMin ? ' paye" title="Heures prévues, payées sans accueil' : "") + '" data-c="travail">' + c.travail + "</td>" +
    '<td class="num fort" data-c="comp">' + c.comp + "</td>" +
    '<td class="num fort" data-c="maj">' + c.maj + "</td>" +
    '<td class="num" data-c="entretien">' + c.entretien + "</td>" +
    "<td>" + aDeduire + "</td>" + options +
    '<td><input type="text" class="note" ' + cible + ' data-champ="note" value="' + h(j.note) + '" aria-label="Note"' + fige + "></td></tr>";
}

function htmlTableau(r, donnees) {
  const ind = r.parametres.indemnites;
  const o = { fige: r.valide, repas: ind.repas > 0, gouter: ind.gouter > 0, km: ind.km > 0 };
  return '<table class="jours"><thead><tr><th>Jour</th><th>Statut</th><th>Arrivée</th><th>Départ</th>' +
    '<th title="Présence de l\'enfant, au quart d\'heure">Présence</th><th title="Heures payées : de l\'heure prévue ou de l\'arrivée, jusqu\'à l\'heure prévue ou au départ">Payé</th>' +
    '<th title="Heures complémentaires">Compl.</th><th title="Heures majorées, au-delà de 45 h dans la semaine">Major.</th><th>Entretien</th>' +
    '<th title="Heures non rémunérées">À déduire (h)</th>' +
    (o.repas ? "<th>Repas</th>" : "") + (o.gouter ? "<th>Goûter</th>" : "") + (o.km ? "<th>Km</th>" : "") +
    "<th>Note</th></tr></thead><tbody>" +
    r.jours.map((j) => ligneJour(j, donnees.jours[j.date] || {}, o)).join("") + "</tbody></table>";
}

// ---------------------------------------------------------------- résumé

function htmlAlertes(r) {
  return r.alertes.map((a) => '<p class="alerte">' + h(a) + "</p>").join("");
}

function htmlResume(r, cumul) {
  const t = r.totaux, p = r.pajemploi, ind = r.indemnites;
  const [anneeDepuis, moisDepuis] = cumul.depuis.split("-");
  const ligne = (libelle, valeur, classe) => '<tr class="' + (classe || "") + '"><td>' + libelle + '</td><td class="num">' + valeur + "</td></tr>";
  const exonerationSaisie = r.exoneration !== r.exonerationEstimee;
  // Pajemploi n'accepte que des heures entières : on rappelle la durée exacte à côté.
  const arrondi = (minutes) => (minutes % 60 ? " (" + duree(minutes) + " arrondies)" : "");

  let html = "<h2>Heures du mois</h2><table class=\"resume\">" +
    ligne("Jours d'accueil", t.joursAccueil) +
    ligne("Heures travaillées", duree(t.travailMin)) +
    ligne("dont complémentaires", duree(t.complementairesMin), "retrait") +
    ligne("dont majorées", duree(t.majoreesMin), "retrait") +
    (t.payeMin ? ligne("Heures payées sans accueil (fériés, congés, absences)", duree(t.payeMin)) : "") +
    ligne("Présence réelle de l'enfant", duree(t.presenceMin)) +
    (t.deduitMin ? ligne("Heures déduites", duree(t.deduitMin)) : "") + "</table>";

  html += '<h2>Rémunération</h2><table class="resume">' +
    lignesRemuneration(r).map((l) => ligne(h(l.libelle), euros(l.montant))).join("") +
    ligne("Salaire brut", euros(r.remuneration.brut), "total") +
    ligne('<span title="Brut recalculé par l\'Urssaf à partir du net déclaré : c\'est celui du bulletin Pajemploi">Salaire brut corrigé URSSAF</span>', euros(r.brutUrssaf ?? r.remuneration.brut), "fort") +
    ligne("Cotisations salariales", "− " + euros(r.cotisations.totalSalarie)) +
    ligne("Salaire net déclaré", euros(r.netDeclare), "total") +
    ligne("Indemnités d'entretien", euros(ind.entretien)) +
    (ind.repas + ind.gouter ? ligne("Repas et goûters", euros(ind.repas + ind.gouter)) : "") +
    (ind.km ? ligne("Indemnités kilométriques", euros(ind.km)) : "") +
    (ind.rupture ? ligne("Indemnité de rupture", euros(ind.rupture)) : "") +
    (ind.divers ? ligne("Divers", euros(ind.divers)) : "") +
    ligne("Exonération heures compl. et majorées" + (exonerationSaisie ? "" : " (estimée)"), euros(r.exoneration)) +
    ligne("Net à payer avant impôt", euros(r.netAvantImpot), "total") +
    (r.tauxPas ? ligne("Impôt prélevé à la source (" + taux(r.tauxPas) + ")", "− " + euros(r.impot)) : "") +
    (r.acompte ? ligne("Acompte", "− " + euros(r.acompte)) : "") +
    ligne("Net à payer", euros(r.netAPayer), "total fort") +
    ligne("Net imposable" + (r.netImposable === r.netImposableEstime ? " (estimé)" : ""), euros(r.netImposable)) +
    ligne("Cumul imposable " + cumul.annee + (dateFr(cumul.arreteAu) ? " au " + dateFr(cumul.arreteAu) : "") +
      (cumul.complet ? "" : " (depuis " + moisDepuis + "/" + anneeDepuis + ")"), euros(cumul.montant)) +
    ligne("Cotisations patronales", euros(r.cotisations.totalEmployeur), "discret") +
    ligne("Coût total avant aides", euros(r.coutEmployeur), "discret") + "</table>";

  html += '<h2>À déclarer à Pajemploi (Urssaf)</h2><table class="resume pajemploi">' +
    ligne("Nombre de jours d'activité", p.joursActivite) +
    ligne("Nombre d'heures normales", p.heuresNormales) +
    ligne("Heures complémentaires" + arrondi(t.complementairesMin), p.heuresComplementaires) +
    ligne("Heures majorées" + arrondi(t.majoreesMin), p.heuresMajorees) +
    ligne("Salaire horaire net", euros(p.tauxHoraireNet)) +
    ligne("Salaire net total", euros(p.salaireNet), "fort") +
    ligne("Indemnités d'entretien", euros(p.entretien)) +
    ligne("Frais de repas", euros(p.repas)) +
    ligne("Indemnités kilométriques", euros(p.km)) +
    (p.acompte ? ligne("Acompte", euros(p.acompte)) : "") + "</table>" +
    '<p class="aide">Les jours d\'activité sont lissés sur l\'année, comme le salaire (' + r.mensualisation.joursSemaine + ' jours × 52 ÷ 12) : ' +
    "ils ne suivent pas les absences du mois, qui a compté " + t.joursAccueil + " jour(s) d'accueil réel(s).</p>" +
    '<p class="aide">Les heures se comptent au quart d\'heure. Le total du mois est arrondi à l\'heure supérieure pour Pajemploi, et cet arrondi est payé. ' +
    "Le salaire net se déclare sans l'exonération : Pajemploi la calcule et l'ajoute. Estimation : " +
    euros(r.exonerationEstimee) + " d'exonération, " + euros(r.netImposableEstime) + " de net imposable.</p>";
  return html;
}

// « saisis » : les éléments du mois tels qu'enregistrés. Sur un mois validé, ils ne
// diffèrent du résultat figé que par les deux champs libres.
function htmlAjustements(r, saisis) {
  const a = saisis || {};
  const champ = (libelle, cle, o = {}) =>
    '<label class="champ"><span>' + libelle + '</span><input type="' + (o.type || "number") + '"' + (o.type ? "" : ' step="0.01"') +
    ' data-ajustement="' + cle + '" value="' + h(a[cle] ?? "") + '"' + (r.valide && !LIBRES.includes(cle) ? " disabled" : "") + ">" +
    (o.aide ? "<small>" + o.aide + "</small>" : "") + "</label>";
  return "<h2>Éléments du mois</h2>" +
    champ("Date de paiement", "datePaiement", { type: "date" }) +
    champ("Régularisation (brut)", "regularisation") +
    champ("Congés payés (brut)", "congesPayes", { aide: "En année complète : seulement le complément dû au titre du dixième." }) +
    champ("Indemnité de rupture", "indemniteRupture") +
    champ("Divers, non soumis à cotisations", "divers") +
    champ("Acompte déjà versé", "acompte") +
    "<h3>Après la déclaration Pajemploi</h3>" +
    '<p class="aide">À remplir seulement si le bulletin Pajemploi diffère de l\'estimation.</p>' +
    champ("Exonération heures compl. et majorées", "exonerationPajemploi") +
    champ("Salaire net imposable", "netImposablePajemploi") +
    champ("Cumul imposable de l'année fiscale", "cumulImposable", { aide: "Vide : calculé par l'outil à partir des mois saisis. Rempli : sert aussi de point de départ aux mois suivants." }) +
    champ("Cumul arrêté au", "dateCumulImposable", { type: "date", aide: "Date indiquée sur le bulletin Pajemploi. Ces deux champs restent modifiables après validation." }) +
    (r.valide ? "" :
      '<details><summary>Aide au calcul des congés payés</summary><div id="aide-cp">' +
      '<p class="aide">Compare le maintien de salaire et le dixième du brut sur la dernière période de référence close (1er juin – 31 mai).</p>' +
      '<button type="button" data-action="aide-cp">Calculer</button></div></details>');
}

function htmlAideConges(aide) {
  return '<table class="resume">' +
    "<tr><td>Période de référence</td><td class=\"num\">" + "du " + dateFr(aide.debut) + " au " + dateFr(aide.fin) + " inclus</td></tr>" +
    "<tr><td>Mois pris en compte</td><td class=\"num\">" + aide.moisComptes + "</td></tr>" +
    "<tr><td>Jours ouvrables acquis</td><td class=\"num\">" + aide.joursAcquis + "</td></tr>" +
    "<tr><td>Brut de la période</td><td class=\"num\">" + euros(aide.brutReference) + "</td></tr>" +
    "<tr><td>Dixième</td><td class=\"num\">" + euros(aide.dixieme) + "</td></tr>" +
    "<tr><td>Maintien de salaire</td><td class=\"num\">" + euros(aide.maintien) + "</td></tr>" +
    '<tr class="total"><td>Complément à verser</td><td class="num">' + euros(aide.complement) + "</td></tr></table>" +
    (aide.moisSaisis < aide.moisComptes
      ? '<p class="aide">' + (aide.moisComptes - aide.moisSaisis) + " mois de la période n'ont aucune saisie dans l'outil : ils sont comptés au salaire de base, sans heures complémentaires.</p>"
      : "") +
    (aide.complement ? '<button type="button" data-action="reporter-cp" data-montant="' + aide.complement / 100 + '">Reporter dans « Congés payés (brut) »</button>' : "");
}

// ---------------------------------------------------------------- écran

export function rendre(app) {
  const { donnees, annee, mois } = app.etat;
  const r = C.calculerMois(donnees, annee, mois);
  return '<section class="barre-mois">' +
    '<button type="button" data-action="mois-precedent" aria-label="Mois précédent">◀</button>' +
    "<h1>" + titreMois(annee, mois) + "</h1>" +
    '<button type="button" data-action="mois-suivant" aria-label="Mois suivant">▶</button>' +
    '<button type="button" data-action="mois-courant">Aujourd\'hui</button>' +
    '<span class="pousse"></span>' +
    (r.valide
      ? '<span class="pastille ok">Validé le ' + dateFr(donnees.mois[r.cle].valide.le) + '</span><button type="button" data-action="rouvrir">Rouvrir</button>'
      : '<button type="button" class="danger" data-action="reinitialiser" title="Efface les saisies et les éléments de ce mois">Réinitialiser le mois</button>' +
        '<button type="button" class="principal" data-action="valider" title="Fige le mois : il ne sera plus recalculé">Valider le mois</button>') +
    "</section>" +
    '<div id="alertes">' + htmlAlertes(r) + "</div>" +
    '<div class="colonnes"><div class="carte defilant">' + htmlTableau(r, donnees) + "</div>" +
    '<aside><div class="carte" id="resume">' + htmlResume(r, C.cumulImposable(donnees, annee, mois)) + '</div><div class="carte">' +
    htmlAjustements(r, (donnees.mois[r.cle] || {}).ajustements) + "</div></aside></div>";
}

// Met à jour les valeurs calculées sans reconstruire les champs de saisie,
// pour ne pas interrompre la frappe.
function actualiser(app, zone) {
  const { donnees, annee, mois } = app.etat;
  const r = C.calculerMois(donnees, annee, mois);
  r.jours.forEach((j) => {
    const ligne = zone.querySelector('tr[data-date="' + j.date + '"]');
    if (!ligne) return;
    const c = cellules(j);
    Object.keys(c).forEach((cle) => {
      ligne.querySelector('[data-c="' + cle + '"]').textContent = c[cle];
    });
  });
  zone.querySelector("#resume").innerHTML = htmlResume(r, C.cumulImposable(donnees, annee, mois));
  zone.querySelector("#alertes").innerHTML = htmlAlertes(r);
}

function cleCourante(app) {
  return C.cleMois(app.etat.annee, app.etat.mois);
}

function estValide(app) {
  const m = app.etat.donnees.mois[cleCourante(app)];
  return !!(m && m.valide);
}

function enregistrementMois(app) {
  const donnees = app.etat.donnees, cle = cleCourante(app);
  return donnees.mois[cle] || (donnees.mois[cle] = {});
}

export function surChange(app, cible, zone) {
  const donnees = app.etat.donnees;
  const { jour, champ, ajustement } = cible.dataset;
  if (!jour && !ajustement) return;
  // Un mois validé ne se modifie pas : il faut d'abord le rouvrir. Seuls le cumul
  // imposable et sa date, relevés après coup sur le bulletin Pajemploi, font exception.
  if (estValide(app) && !LIBRES.includes(ajustement)) {
    app.rendre();
    return;
  }

  if (jour) {
    const saisie = donnees.jours[jour] || (donnees.jours[jour] = {});
    if (champ === "statut") {
      const parDefaut = C.calculerJour(jour, {}, C.parametresPour(donnees, jour.slice(0, 7))).statut;
      if (cible.value === parDefaut) delete saisie.statut;
      else saisie.statut = cible.value;
    } else if (cible.type === "checkbox") {
      if (cible.checked) delete saisie[champ];
      else saisie[champ] = false;
    } else if (cible.value === "") {
      delete saisie[champ];
    } else {
      saisie[champ] = cible.type === "number" ? Number(cible.value) : cible.value;
    }
    if (!Object.keys(saisie).length) delete donnees.jours[jour];
    app.sauver();
    if (champ === "statut") app.rendre();
    else actualiser(app, zone);
    return;
  }

  const m = enregistrementMois(app);
  m.ajustements = m.ajustements || {};
  if (cible.value === "") delete m.ajustements[ajustement];
  else m.ajustements[ajustement] = cible.type === "number" ? Number(cible.value) : cible.value;
  app.sauver();
  actualiser(app, zone);
}

// En quittant un champ d'heure, on affiche la valeur ramenée au quart d'heure.
export function surSortie(app, cible) {
  const { jour, champ } = cible.dataset;
  if (cible.type !== "time" || !jour || estValide(app)) return;
  const donnees = app.etat.donnees;
  const valeur = C.calculerJour(jour, donnees.jours[jour], C.parametresPour(donnees, jour.slice(0, 7)))[champ];
  if (!valeur || cible.value === valeur) return;
  cible.value = valeur;
  if (donnees.jours[jour] && donnees.jours[jour][champ]) {
    donnees.jours[jour][champ] = valeur;
    app.sauver();
  }
}

export function surClic(app, action, bouton, zone) {
  const { donnees, annee, mois } = app.etat;
  const cle = cleCourante(app);

  if (action === "rouvrir") {
    if (!estValide(app) || !confirm("Rouvrir ce mois ? Il sera recalculé avec les paramètres actuels.")) return;
    delete donnees.mois[cle].valide;
  } else if (estValide(app)) {
    return; // aucune autre action ne modifie un mois validé
  } else if (action === "valider") {
    try {
      enregistrementMois(app).valide = C.instantaneMois(donnees, annee, mois, new Date().toISOString().slice(0, 10));
    } catch (erreur) {
      alert(erreur.message);
      return;
    }
  } else if (action === "reinitialiser") {
    if (!confirm("Effacer toutes les saisies et tous les éléments de " + titreMois(annee, mois).toLowerCase() + " ?\nLe mois reviendra aux horaires du contrat.")) return;
    Object.keys(donnees.jours).forEach((date) => {
      if (date.slice(0, 7) === cle) delete donnees.jours[date];
    });
    delete donnees.mois[cle];
  } else if (action === "aide-cp") {
    zone.querySelector("#aide-cp").innerHTML = htmlAideConges(C.aideCongesPayes(donnees, C.debutPeriode(annee, mois)));
    return;
  } else if (action === "reporter-cp") {
    const m = enregistrementMois(app);
    m.ajustements = { ...m.ajustements, congesPayes: Number(bouton.dataset.montant) };
  } else {
    return;
  }
  app.sauver();
  app.rendre();
}
