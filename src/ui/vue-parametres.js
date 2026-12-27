// Écran « Paramètres » : toutes les valeurs utilisées par le calcul se modifient ici.
// Les valeurs de départ viennent de src/config/.

import * as C from "../calcul/index.js";
import { BAREMES } from "../config/baremes.js";
import { copie } from "../donnees/modele.js";
import { JOURS_LONGS, euros, h, nombre } from "./format.js";

// ---------------------------------------------------------------- champs

function champ(libelle, chemin, valeur, o = {}) {
  const type = o.type || "text";
  const saisie = type === "textarea"
    ? '<textarea rows="3" data-chemin="' + chemin + '">' + h(valeur) + "</textarea>"
    : '<input type="' + type + '" data-chemin="' + chemin + '" value="' + h(valeur ?? "") + '"' + (o.pas ? ' step="' + o.pas + '"' : "") + (type === "number" ? ' min="0"' : "") + ">";
  return '<label class="champ"><span>' + libelle + "</span>" + saisie + (o.aide ? "<small>" + o.aide + "</small>" : "") + "</label>";
}

function liste(libelle, chemin, valeur, choix) {
  return '<label class="champ"><span>' + libelle + '</span><select data-chemin="' + chemin + '">' +
    choix.map(([v, l]) => '<option value="' + v + '"' + (String(v) === String(valeur) ? " selected" : "") + ">" + l + "</option>").join("") + "</select></label>";
}

function definir(objet, chemin, valeur) {
  const cles = chemin.split(".");
  const derniere = cles.pop();
  cles.reduce((o, cle) => o[cle] || (o[cle] = {}), objet)[derniere] = valeur;
}

function valeurDe(cible) {
  if (cible.type === "checkbox") return cible.checked;
  if (cible.type === "number") return cible.value === "" ? 0 : Number(cible.value);
  return cible.value;
}

// ---------------------------------------------------------------- sections

function syntheseContrat(p) {
  const m = C.mensualisation(p.contrat);
  const bareme = C.baremePour(p.baremes, new Date().toISOString().slice(0, 10));
  const net = bareme ? Math.round((m.taux10k * C.coefficientNet(bareme)) / 100) : 0;
  return nombre(m.hebdoMin / 60) + " h par semaine sur " + m.joursSemaine + " jours, soit " + nombre(m.heuresMensuellesMin / 60) +
    " h par mois (× 52 ÷ 12). Salaire de base : <b>" + euros(m.salaire) + " brut</b> par mois. Salaire horaire net : " + euros(net) + ".";
}

function sectionIdentite(p) {
  return '<div class="carte"><h2>Employeur</h2><div class="grille">' +
    champ("Nom, prénom", "employeur.nom", p.employeur.nom) +
    champ("N° Pajemploi", "employeur.numeroPajemploi", p.employeur.numeroPajemploi) +
    champ("Adresse", "employeur.adresse", p.employeur.adresse, { type: "textarea" }) +
    champ("Ville (« Fait à »)", "employeur.ville", p.employeur.ville) +
    "</div><h2>Enfant accueilli</h2><div class=\"grille\">" +
    champ("Nom, prénom", "enfant.nom", p.enfant.nom) +
    champ("Date de naissance", "enfant.dateNaissance", p.enfant.dateNaissance, { type: "date" }) +
    '</div></div><div class="carte"><h2>Salarié(e)</h2><div class="grille">' +
    champ("Nom, prénom", "salarie.nom", p.salarie.nom) +
    champ("Emploi occupé", "salarie.emploi", p.salarie.emploi) +
    champ("Adresse", "salarie.adresse", p.salarie.adresse, { type: "textarea" }) +
    champ("N° salarié(e) Pajemploi", "salarie.numeroSalarie", p.salarie.numeroSalarie) +
    champ("N° Sécurité sociale", "salarie.numeroSecu", p.salarie.numeroSecu) +
    champ("Taux de prélèvement à la source (%)", "salarie.tauxPas", p.salarie.tauxPas, { type: "number", pas: "0.01", aide: "Indiqué sur le bulletin Pajemploi. 0 si non imposable." }) +
    "</div></div>";
}

function sectionContrat(p) {
  const c = p.contrat;
  const planning = [1, 2, 3, 4, 5, 6, 7].map((j) => {
    const plage = c.planning[j];
    return "<tr><td><label><input type=\"checkbox\" data-planning=\"" + j + '"' + (plage ? " checked" : "") + "> " + JOURS_LONGS[j] + "</label></td>" +
      (plage
        ? '<td><input type="time" step="900" data-chemin="contrat.planning.' + j + '.debut" value="' + h(plage.debut) + '" aria-label="Début"></td>' +
          '<td><input type="time" step="900" data-chemin="contrat.planning.' + j + '.fin" value="' + h(plage.fin) + '" aria-label="Fin"></td>'
        : '<td colspan="2" class="discret">non prévu au contrat</td>') + "</tr>";
  }).join("");
  return '<div class="carte"><h2>Contrat</h2><div class="grille">' +
    liste("Type de contrat", "contrat.type", c.type, [["CDI", "CDI"], ["CDD", "CDD"]]) +
    champ("Salaire horaire brut (€)", "contrat.tauxHoraireBrut", c.tauxHoraireBrut, { type: "number", pas: "0.0001" }) +
    champ("Date de début", "contrat.dateDebut", c.dateDebut, { type: "date" }) +
    champ("Date de fin", "contrat.dateFin", c.dateFin, { type: "date", aide: "Pour un CDD : déclenche l'indemnité de précarité le dernier mois." }) +
    liste("Décompte du travail", "contrat.arrondiTravailMinutes", c.arrondiTravailMinutes, [[60, "Toute heure entamée est due"], [30, "À la demi-heure"], [15, "Au quart d'heure"]]) +
    champ("Mode de règlement", "contrat.modeReglement", c.modeReglement) +
    champ("Seuil des heures majorées (h par semaine)", "contrat.seuilHeuresMajorees", c.seuilHeuresMajorees, { type: "number", pas: "1" }) +
    champ("Majoration au-delà du seuil (%)", "contrat.tauxMajoration", c.tauxMajoration, { type: "number", pas: "1", aide: "10 % au minimum selon la convention." }) +
    champ("Majoration des heures complémentaires (%)", "contrat.tauxMajorationComplementaires", c.tauxMajorationComplementaires, { type: "number", pas: "1" }) +
    champ("Majoration d'un jour férié travaillé (%)", "contrat.majorationFerie", c.majorationFerie, { type: "number", pas: "1", aide: "Le 1er mai est toujours payé double." }) +
    "</div><h3>Horaires prévus au contrat</h3>" +
    '<table class="simple"><thead><tr><th>Jour</th><th>Début</th><th>Fin</th></tr></thead><tbody>' + planning + "</tbody></table>" +
    '<p class="aide" id="synthese-contrat">' + syntheseContrat(p) + "</p>" +
    '<p class="aide">Le salaire est mensualisé en année complète (52 semaines).</p></div>';
}

function sectionIndemnites(p, annee, mois) {
  const e = p.indemnites.entretien;
  const paliers = e.paliers.map((pal, i) =>
    '<tr><td><input type="time" data-palier="' + i + '" data-champ="minutes" value="' + C.heureDe(pal.minutes) + '" aria-label="Durée de présence"></td>' +
    '<td><input type="number" step="0.01" min="0" class="court" data-palier="' + i + '" data-champ="montant" value="' + h(pal.montant) + '" aria-label="Montant"></td>' +
    '<td><button type="button" class="lien" data-action="supprimer-palier" data-index="' + i + '">Supprimer</button></td></tr>').join("");
  const periode = C.debutPeriode(annee, mois);
  const conges = [periode - 1, periode].map((an) =>
    '<label class="champ"><span>Du 1er juin ' + an + " au 31 mai " + (an + 1) + '</span><input type="number" step="0.5" min="0" data-conges="' + an + '" value="' +
    h(p.conges.prisNonSaisis[an] ?? "") + '"></label>').join("");
  return '<div class="carte"><h2>Indemnités</h2><div class="grille">' +
    champ("Repas (€ par jour d'accueil)", "indemnites.repas", p.indemnites.repas, { type: "number", pas: "0.01", aide: "0 si les parents fournissent les repas." }) +
    champ("Goûter (€ par jour d'accueil)", "indemnites.gouter", p.indemnites.gouter, { type: "number", pas: "0.01" }) +
    champ("Indemnité kilométrique (€ par km)", "indemnites.km", p.indemnites.km, { type: "number", pas: "0.001" }) +
    "</div><h3>Indemnité d'entretien, selon la présence de l'enfant</h3><div class=\"grille\">" +
    champ("En dessous du premier palier (€)", "indemnites.entretien.forfait", e.forfait, { type: "number", pas: "0.01" }) +
    champ("Par quart d'heure au-delà du dernier palier (€)", "indemnites.entretien.pasAuDela", e.pasAuDela, { type: "number", pas: "0.01" }) +
    '</div><table class="simple"><thead><tr><th>À partir de (présence)</th><th>Montant (€)</th><th></th></tr></thead><tbody>' + paliers + "</tbody></table>" +
    '<button type="button" data-action="ajouter-palier">Ajouter un palier</button></div>' +
    '<div class="carte"><h2>Congés payés déjà pris</h2><p class="aide">Jours ouvrables pris pendant la période et non saisis dans l\'outil ' +
    "(par exemple avant sa mise en service). Ils s'ajoutent aux jours « Congé payé » saisis dans le mois.</p>" +
    '<div class="grille">' + conges + "</div></div>";
}

function sectionBaremes(p, index) {
  const b = p.baremes[index];
  const nombreB = (libelle, cle, pas, aide) =>
    '<label class="champ"><span>' + libelle + '</span><input type="number" min="0" step="' + pas + '" data-bareme="' + cle + '" value="' + h(b[cle]) + '">' +
    (aide ? "<small>" + aide + "</small>" : "") + "</label>";
  const lignes = b.cotisations.map((c, i) => {
    const cible = 'data-cotis="' + i + '"';
    return "<tr><td><input type=\"text\" " + cible + ' data-champ="libelle" value="' + h(c.libelle) + '" aria-label="Libellé"></td>' +
      "<td><select " + cible + ' data-champ="assiette" aria-label="Assiette">' +
      [["brut", "Brut"], ["plafond", "Brut plafonné"], ["csg", "98,25 % du brut"]].map(([v, l]) => '<option value="' + v + '"' + (v === c.assiette ? " selected" : "") + ">" + l + "</option>").join("") + "</select></td>" +
      '<td><input type="number" class="court" min="0" step="0.001" ' + cible + ' data-champ="salarie" value="' + h(c.salarie) + '" aria-label="Taux salarié"></td>' +
      '<td><input type="number" class="court" min="0" step="0.001" ' + cible + ' data-champ="employeur" value="' + h(c.employeur) + '" aria-label="Taux employeur"></td>' +
      '<td><input type="number" class="court" min="0" step="0.01" ' + cible + ' data-champ="plafondEmployeur" value="' + h(c.plafondEmployeur || "") + '" aria-label="Plafond employeur"></td>' +
      '<td class="centre"><input type="checkbox" ' + cible + ' data-champ="nonDeductible"' + (c.nonDeductible ? " checked" : "") + ' aria-label="Non déductible de l\'impôt"></td>' +
      '<td><button type="button" class="lien" data-action="supprimer-cotisation" data-index="' + i + '">Supprimer</button></td></tr>';
  }).join("");
  return '<div class="carte"><h2>Barèmes de cotisations</h2>' +
    '<p class="aide">Un barème s\'applique à partir de sa date d\'effet, jusqu\'au barème suivant. Quand les taux changent, ' +
    "créer un nouveau barème à la date du changement plutôt que de modifier l'ancien : les mois passés gardent ainsi leurs taux.</p>" +
    '<div class="barre"><label>Barème affiché <select data-choix-bareme>' +
    p.baremes.map((x, i) => '<option value="' + i + '"' + (i === index ? " selected" : "") + ">à partir du " + x.depuis.split("-").reverse().join("/") + "</option>").join("") +
    '</select></label><span class="pousse"></span><label>Nouveau barème à partir du <input type="date" id="date-bareme"></label>' +
    '<button type="button" data-action="nouveau-bareme">Créer (copie du barème affiché)</button></div>' +
    '<div class="grille">' +
    '<label class="champ"><span>Date d\'effet</span><input type="date" data-bareme="depuis" value="' + h(b.depuis) + '"></label>' +
    nombreB("Plafond mensuel de la Sécurité sociale (€)", "pmss", "1") +
    nombreB("Assiette de la CSG et de la RDS (% du brut)", "assietteCsg", "0.01") +
    nombreB("Exonération heures compl. et majorées (%)", "tauxReductionHeuresSup", "0.01") +
    nombreB("Minimum garanti (€)", "minimumGaranti", "0.01", "Sert à contrôler le minimum d'indemnité d'entretien.") +
    nombreB("Salaire horaire brut minimum (€)", "salaireHoraireMinimum", "0.01", "Minimum conventionnel. 0 = pas de contrôle.") +
    '</div><div class="defilant"><table class="simple cotisations"><thead><tr><th>Cotisation</th><th>Assiette</th><th>Salarié (%)</th><th>Employeur (%)</th>' +
    '<th title="Montant maximal de la part employeur, par mois">Plafond employeur (€)</th><th title="Part non déductible de l\'impôt sur le revenu">Non déductible</th><th></th></tr></thead><tbody>' +
    lignes + "</tbody></table></div>" +
    '<div class="barre"><button type="button" data-action="ajouter-cotisation">Ajouter une cotisation</button><span class="pousse"></span>' +
    (p.baremes.length > 1 ? '<button type="button" class="danger" data-action="supprimer-bareme">Supprimer ce barème</button>' : "") +
    '<button type="button" data-action="retablir-baremes">Rétablir les barèmes d\'origine</button></div></div>';
}

function indexBareme(app) {
  const p = app.etat.donnees.parametres;
  let index = app.etat.indexBareme;
  if (index === null || index === undefined || !p.baremes[index]) {
    const enVigueur = C.baremePour(p.baremes, C.iso(app.etat.annee, app.etat.mois, 1));
    index = Math.max(0, p.baremes.indexOf(enVigueur));
    app.etat.indexBareme = index;
  }
  return index;
}

// ---------------------------------------------------------------- écran

export function rendre(app) {
  const p = app.etat.donnees.parametres;
  return '<section class="barre-mois"><h1>Paramètres</h1></section>' +
    '<p class="aide">Les modifications sont enregistrées aussitôt et s\'appliquent à tous les mois non validés. ' +
    "Un mois validé garde les paramètres du jour de sa validation.</p>" +
    sectionIdentite(p) + sectionContrat(p) + sectionIndemnites(p, app.etat.annee, app.etat.mois) + sectionBaremes(p, indexBareme(app));
}

export function surChange(app, cible, zone) {
  const p = app.etat.donnees.parametres;
  const d = cible.dataset;
  let reconstruire = false;

  if (d.choixBareme !== undefined) {
    app.etat.indexBareme = Number(cible.value);
    app.rendre();
    return;
  }
  if (d.chemin) {
    definir(p, d.chemin, d.chemin === "contrat.arrondiTravailMinutes" ? Number(cible.value) : valeurDe(cible));
  } else if (d.planning) {
    const modele = [1, 2, 3, 4, 5, 6, 7].map((j) => p.contrat.planning[j]).find(Boolean) || { debut: "09:00", fin: "17:00" };
    p.contrat.planning[d.planning] = cible.checked ? copie(modele) : null;
    reconstruire = true;
  } else if (d.palier !== undefined) {
    const palier = p.indemnites.entretien.paliers[Number(d.palier)];
    if (d.champ === "minutes") palier.minutes = C.minutesDe(cible.value) ?? palier.minutes;
    else palier.montant = valeurDe(cible);
  } else if (d.conges) {
    if (cible.value === "") delete p.conges.prisNonSaisis[d.conges];
    else p.conges.prisNonSaisis[d.conges] = Number(cible.value);
  } else if (d.bareme) {
    const bareme = p.baremes[indexBareme(app)];
    if (d.bareme === "depuis") {
      if (!cible.value) return;
      bareme.depuis = cible.value;
      reconstruire = true;
    } else {
      bareme[d.bareme] = valeurDe(cible);
    }
  } else if (d.cotis !== undefined) {
    p.baremes[indexBareme(app)].cotisations[Number(d.cotis)][d.champ] = valeurDe(cible);
  } else {
    return;
  }

  app.sauver();
  if (reconstruire) app.rendre();
  else zone.querySelector("#synthese-contrat").innerHTML = syntheseContrat(p);
}

export function surClic(app, action, bouton, zone) {
  const p = app.etat.donnees.parametres;
  const index = indexBareme(app);
  const paliers = p.indemnites.entretien.paliers;

  if (action === "ajouter-palier") {
    const dernier = paliers[paliers.length - 1];
    paliers.push(dernier
      ? { minutes: dernier.minutes + 15, montant: Math.round((dernier.montant + (Number(p.indemnites.entretien.pasAuDela) || 0)) * 100) / 100 }
      : { minutes: 480, montant: p.indemnites.entretien.forfait });
  } else if (action === "supprimer-palier") {
    paliers.splice(Number(bouton.dataset.index), 1);
  } else if (action === "nouveau-bareme") {
    const date = zone.querySelector("#date-bareme").value;
    if (!date) return alert("Indiquer la date d'effet du nouveau barème.");
    if (p.baremes.some((b) => b.depuis === date)) return alert("Un barème existe déjà à cette date.");
    p.baremes.push({ ...copie(p.baremes[index]), depuis: date });
    p.baremes.sort((a, b) => (a.depuis < b.depuis ? -1 : 1));
    app.etat.indexBareme = p.baremes.findIndex((b) => b.depuis === date);
  } else if (action === "supprimer-bareme") {
    if (!confirm("Supprimer le barème du " + p.baremes[index].depuis.split("-").reverse().join("/") + " ?")) return;
    p.baremes.splice(index, 1);
    app.etat.indexBareme = null;
  } else if (action === "retablir-baremes") {
    if (!confirm("Remplacer tous les barèmes par ceux fournis avec l'outil ?")) return;
    p.baremes = copie(BAREMES);
    app.etat.indexBareme = null;
  } else if (action === "ajouter-cotisation") {
    p.baremes[index].cotisations.push({ id: "ligne_" + Date.now(), libelle: "Nouvelle cotisation", assiette: "brut", salarie: 0, employeur: 0 });
  } else if (action === "supprimer-cotisation") {
    p.baremes[index].cotisations.splice(Number(bouton.dataset.index), 1);
  } else {
    return;
  }
  app.sauver();
  app.rendre();
}
