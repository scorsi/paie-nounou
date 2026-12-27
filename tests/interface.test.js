/*
 * Tests de l'interface : le fichier construit (dist/nounou.html) est chargé dans
 * un navigateur simulé (jsdom), puis on y joue des scénarios d'utilisation.
 * « npm test » reconstruit dist/nounou.html avant de lancer ces tests.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";

const PAGE = readFileSync(new URL("../dist/nounou.html", import.meta.url), "utf8");
const CLE = "paie-nounou:donnees";
const attendre = (ms) => new Promise((resoudre) => setTimeout(resoudre, ms));

// Ouvre l'application. « preparer » reçoit la fenêtre avant l'exécution des scripts.
function ouvrir(ancre = "#mois/2026-12", preparer = () => {}) {
  const erreurs = [];
  const journal = new VirtualConsole();
  journal.on("jsdomError", (e) => erreurs.push(e.message));
  const dom = new JSDOM(PAGE, {
    runScripts: "dangerously", url: "http://localhost/" + ancre, pretendToBeVisual: true, virtualConsole: journal,
    beforeParse(fenetre) {
      fenetre.confirm = () => true;
      fenetre.alert = (message) => erreurs.push("alert : " + message);
      fenetre.print = () => { fenetre.imprime = true; };
      preparer(fenetre);
    },
  });
  const w = dom.window, d = w.document;
  const un = (selecteur) => {
    const element = d.querySelector(selecteur);
    assert.ok(element, "élément introuvable : " + selecteur);
    return element;
  };
  return {
    w, erreurs, un,
    tous: (selecteur) => [...d.querySelectorAll(selecteur)],
    existe: (selecteur) => !!d.querySelector(selecteur),
    texte: (selecteur) => un(selecteur).textContent,
    cliquer: (cible) => (typeof cible === "string" ? un(cible) : cible).dispatchEvent(new w.MouseEvent("click", { bubbles: true })),
    touche: (selecteur, key) => un(selecteur).dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
    changer(selecteur, valeur) {
      const champ = un(selecteur);
      if (champ.type === "checkbox") champ.checked = valeur;
      else champ.value = valeur;
      champ.dispatchEvent(new w.Event("change", { bubbles: true }));
      return champ;
    },
    sauve: () => JSON.parse(w.localStorage.getItem(CLE)),
  };
}

const jour = (date, champ) => '[data-jour="' + date + '"][data-champ="' + champ + '"]';
const cellule = (date, nom) => 'tr[data-date="' + date + '"] [data-c="' + nom + '"]';

test("écran Mois : affichage initial de décembre 2026", () => {
  const a = ouvrir();
  assert.equal(a.texte(".barre-mois h1"), "Décembre 2026");
  assert.equal(a.tous("table.jours tbody tr").length, 31);
  assert.equal(a.un(jour("2026-12-25", "statut")).value, "ferie", "Noël est férié");
  assert.match(a.texte("#resume"), /Net à payer\s*605,63/);
  assert.match(a.texte("#resume"), /Nombre d'heures normales\s*152/);
  assert.match(a.texte("#resume"), /Nombre de jours d'activité\s*22/);
  assert.match(a.texte("#resume"), /lissés sur l'année.*22 jour\(s\) d'accueil réel/);
  assert.deepEqual(a.erreurs, []);
});

test("écran Mois : la saisie recalcule sans reconstruire les champs", () => {
  const a = ouvrir();
  const depart = a.changer(jour("2026-12-01", "depart"), "18:40");
  assert.equal(a.texte(cellule("2026-12-01", "comp")), "1h45", "heures en plus au quart d'heure");
  assert.equal(a.texte(cellule("2026-12-01", "travail")), "8h45");
  assert.equal(a.texte(cellule("2026-12-01", "presence")), "8h45");
  assert.match(a.texte(cellule("2026-12-01", "entretien")), /^3,85/);
  assert.equal(depart.value, "18:40", "le champ n'est pas touché pendant la frappe");
  depart.dispatchEvent(new a.w.FocusEvent("focusout", { bubbles: true }));
  assert.equal(depart.value, "18:45", "en quittant le champ, l'heure est ramenée au quart d'heure");
  assert.equal(a.sauve().jours["2026-12-01"].depart, "18:45");
  assert.match(a.texte("#resume"), /Heures complémentaires \(1h45 arrondies\)\s*2/, "arrondi à l'heure pour Pajemploi seulement");
  assert.match(a.texte("#resume"), /Heures complémentaires non prévues au contrat\s*7,84/, "1,75 h au taux normal");
  assert.match(a.texte("#resume"), /Arrondi à l'heure supérieure des heures déclarées à Pajemploi\s*1,12/, "le quart d'heure d'arrondi est payé");
  assert.match(a.texte("#resume"), /Salaire brut\s*688,47/);
  assert.match(a.texte("#resume"), /Salaire brut corrigé URSSAF\s*688,4\d/);
  assert.deepEqual(a.erreurs, []);
});

test("écran Mois : un départ anticipé garde les 7 heures, un férié chômé est payé", () => {
  const a = ouvrir();
  a.changer(jour("2026-12-01", "depart"), "16:30");
  assert.equal(a.texte(cellule("2026-12-01", "travail")), "7h00");
  assert.equal(a.texte(cellule("2026-12-01", "presence")), "6h30");
  assert.equal(a.texte(cellule("2026-12-01", "comp")), "");
  assert.equal(a.texte(cellule("2026-12-25", "travail")), "7h00", "Noël : 7 heures payées sans accueil");
  assert.equal(a.texte(cellule("2026-12-25", "entretien")), "");
  assert.match(a.texte("#resume"), /Heures payées sans accueil[^0-9]*7h00/);
  assert.match(a.texte("#resume"), /Salaire brut\s*679,51/);
  assert.deepEqual(a.erreurs, []);
});

test("écran Mois : la flèche du bas avance d'un quart d'heure, celle du haut recule", () => {
  const a = ouvrir();
  const depart = a.un(jour("2026-12-01", "depart"));
  a.touche(jour("2026-12-01", "depart"), "ArrowDown");
  assert.equal(depart.value, "17:15");
  a.touche(jour("2026-12-01", "depart"), "ArrowDown");
  assert.equal(depart.value, "17:30");
  assert.equal(a.texte(cellule("2026-12-01", "comp")), "0h30", "le calcul suit");
  a.touche(jour("2026-12-01", "depart"), "ArrowUp");
  assert.equal(depart.value, "17:15");
  assert.equal(a.sauve().jours["2026-12-01"].depart, "17:15");
  depart.value = "17:20";
  a.touche(jour("2026-12-01", "depart"), "ArrowUp");
  assert.equal(depart.value, "17:15", "depuis une heure hors quart d'heure, on rejoint le quart d'heure voisin");
  assert.deepEqual(a.erreurs, []);
});

test("écran Mois : réinitialiser le mois", () => {
  const a = ouvrir();
  a.changer(jour("2026-12-01", "depart"), "19:00");
  a.changer(jour("2026-12-02", "statut"), "conge_paye");
  a.changer('[data-ajustement="regularisation"]', "12.5");
  a.cliquer('[data-action="mois-suivant"]');
  a.changer(jour("2027-01-04", "depart"), "18:00");
  a.cliquer('[data-action="mois-precedent"]');
  a.cliquer('[data-action="reinitialiser"]');
  assert.equal(a.un(jour("2026-12-01", "depart")).value, "17:00");
  assert.equal(a.un(jour("2026-12-02", "statut")).value, "accueil");
  assert.equal(a.un('[data-ajustement="regularisation"]').value, "");
  assert.deepEqual(Object.keys(a.sauve().jours), ["2027-01-04"], "les autres mois ne sont pas touchés");
  assert.equal(a.sauve().mois["2026-12"], undefined);
  assert.deepEqual(a.erreurs, []);
});

test("écran Mois : statuts, heures déduites et éléments du mois", () => {
  const a = ouvrir();
  a.changer(jour("2026-12-02", "statut"), "conge_paye");
  assert.ok(!a.existe(jour("2026-12-02", "depart")), "pas d'horaires un jour de congé");
  a.changer(jour("2026-12-03", "statut"), "absence_deduite");
  assert.ok(a.texte(jour("2026-12-03", "motif")).includes("Enfant malade (non accueilli)"));
  a.changer(jour("2026-12-03", "motif"), "Congé sans solde");
  assert.match(a.texte("#resume"), /29,54/, "retenue pour une journée d'absence");
  a.changer(jour("2026-12-25", "statut"), "ferie");
  assert.equal(a.sauve().jours["2026-12-25"], undefined, "le statut par défaut n'est pas enregistré");
  a.changer('[data-ajustement="regularisation"]', "12.5");
  assert.match(a.texte("#resume"), /Régularisation\s*12,50/);
  a.cliquer('[data-action="aide-cp"]');
  assert.match(a.texte("#aide-cp"), /Dixième/);
  assert.match(a.texte("#aide-cp"), /Année de référence\s*2025/, "l'aide porte sur la dernière année civile close");
  assert.deepEqual(a.erreurs, []);
});

test("écran Bulletin", () => {
  const a = ouvrir("#bulletin/2026-12", (w) => {
    w.localStorage.setItem(CLE, JSON.stringify({
      parametres: {
        salarie: { nom: "DURAND <b>Sophie</b>", tauxPas: 5 }, enfant: { nom: "Léa", dateNaissance: "<i>x</i>" }, contrat: { dateDebut: "<u>y</u>" },
        employeur: { nom: "MARTIN Claire", adresseDeclaration: "99000 VILLE-EXEMPLE", ville: "Paris" },
      },
      jours: {
        "2026-12-02": { statut: "conge_paye" }, "2026-12-03": { statut: '"><s>z</s>' },
        "2026-12-07": { statut: "absence_deduite", motif: "Congé sans solde" }, "2026-12-08": { statut: "absence_deduite", motif: "Congé sans solde" },
        "2026-12-09": { statut: "absence_deduite", motif: "Enfant malade (non accueilli)", note: "fièvre" },
        "2026-12-10": { heuresDeduites: 1, note: "arrivée tardive" }, "2026-12-11": { depart: "18:45" },
      },
      mois: { "2026-12": { ajustements: { datePaiement: "2027-01-05", cumulImposable: 612.4, dateCumulImposable: "2027-01-12" } } },
    }));
  });
  const bulletin = a.texte("article.bulletin");
  assert.match(bulletin, /IDCC 3239/);
  assert.match(bulletin, /88\.91A/);
  assert.match(bulletin, /679,51 €/, "montants avec le symbole euro");
  assert.match(bulletin, /Salaire de base brut mensuel4,48 €151,66/, "taux et heures tronqués à deux décimales : 4,4803 et 151,6667");
  assert.match(bulletin, /Salaire horaire brut de base4,48 €/);
  assert.match(bulletin, /DéclarationUrssaf service Pajemploi99000 VILLE-EXEMPLE/, "adresse de déclaration");
  assert.match(a.tous(".b-note")[1].textContent, /^AD — du 07\/12 au 08\/12 inclus : Congé sans solde · le 09\/12 : Enfant malade \(non accueilli\) — fièvre · le 10\/12 : 1 h déduite\(s\) — arrivée tardive$/, "motifs des absences déduites");
  assert.match(a.tous(".b-note")[0].textContent, /AD : absence déduite$/, "la légende est seule sur sa ligne");
  assert.match(a.tous(".b-note")[2].textContent, /^Les heures d'un férié chômé/);
  assert.match(bulletin, /Cumul imposable de l'année fiscale 2027 au 12\/01\/2027612,40 €/);
  assert.ok(!a.texte(".b-signature").includes("abattement") && a.texte(".b-encadre").includes("abattement fiscal"), "l'abattement fiscal a quitté le bloc signature");
  assert.match(a.texte(".b-encadre"), /journées de 8 h et plus : \d+$/, "seul le nombre de journées de 8 h et plus est indiqué");
  assert.equal(a.tous(".b-signatures div").length, 2, "deux emplacements de signature");
  assert.match(a.texte(".b-pied table"), /Congés payés \(jours\)20252026Mois travaillés1212Acquis \(2,5 jours par mois\)3030Pris10Reste à prendre2930/, "compteurs par année civile : le jour posé solde d'abord l'année la plus ancienne");
  assert.match(bulletin, /Salaire brut corrigé URSSAF/);
  assert.match(bulletin, /période du 01\/12\/2026 au 31\/12\/2026 inclus — payé le 05\/01\/2027/);
  assert.match(bulletin, /Congés payés pris le 02\/12/);
  assert.match(bulletin, /5,00 %/);
  assert.equal(a.tous(".b-calendrier tr").length, 16, "deux bandes de huit rangs");
  assert.equal(a.tous(".b-calendrier tbody:first-child tr.b-jours td").length, 16, "seize colonnes de jours");
  assert.ok(!a.existe(".b-parties b"), "le nom saisi est échappé");
  assert.ok(!a.existe(".bulletin i") && !a.existe(".bulletin u") && !a.existe(".bulletin s"), "dates et statuts venus du fichier ne passent pas en HTML");
  assert.match(a.texte(".b-parties"), /DURAND <b>Sophie<\/b>/);
  a.cliquer('[data-action="imprimer"]');
  assert.equal(a.w.imprime, true);
  assert.deepEqual(a.erreurs, []);
});

test("écran Paramètres : contrat, grille d'entretien, barèmes", () => {
  const a = ouvrir("#parametres/2026-12");
  assert.match(a.texte("#synthese-contrat"), /679,51/);
  a.changer('[data-chemin="contrat.tauxHoraireBrut"]', "5");
  assert.match(a.texte("#synthese-contrat"), /758,33/);

  a.changer('[data-planning="6"]', true);
  assert.equal(a.sauve().parametres.contrat.planning[6].debut, "10:00", "samedi ajouté");
  a.changer('[data-planning="6"]', false);
  assert.equal(a.sauve().parametres.contrat.planning[6], null, "samedi retiré");

  const paliers = a.tous('[data-palier][data-champ="montant"]').length;
  a.cliquer('[data-action="ajouter-palier"]');
  const grilles = () => a.sauve().parametres.indemnites.grillesEntretien;
  assert.equal(a.un("[data-choix-grille]").value, "2", "la grille affichée est celle du mois consulté (décembre)");
  assert.equal(grilles()[2].paliers[paliers].montant, 5.61);
  a.cliquer(a.tous('[data-action="supprimer-palier"]')[paliers]);
  assert.equal(grilles()[2].paliers.length, paliers);
  assert.equal(grilles()[1].paliers.length, 2, "la grille de novembre n'est pas touchée");

  // Nouvelle grille pour 2027, copiée de celle affichée puis modifiée
  a.un("#date-grille").value = "2027-01-01";
  a.cliquer('[data-action="nouvelle-grille"]');
  a.changer('[data-grille="forfait"]', "3.5");
  assert.equal(grilles().length, 4);
  assert.deepEqual([grilles()[3].depuis, grilles()[3].forfait, grilles()[2].forfait], ["2027-01-01", 3.5, 3.4]);
  a.changer("[data-choix-grille]", "1");
  assert.equal(a.tous('[data-palier][data-champ="montant"]').length, 2, "grille par paliers : 9 h et 10 h");
  a.changer('[data-palier="0"][data-champ="montant"]', "3.95");
  assert.equal(grilles()[1].paliers[0].montant, 3.95);
  a.cliquer('[data-action="supprimer-grille"]');
  assert.deepEqual(grilles().map((g) => g.depuis), ["2026-01-01", "2026-12-01", "2027-01-01"]);

  // Congés pris hors de l'outil, par année civile
  assert.deepEqual(a.tous("[data-conges]").map((c) => c.dataset.conges), ["2025", "2026"], "l'année précédente et l'année en cours");
  a.changer('[data-conges="2025"]', "21.5");
  assert.equal(a.sauve().parametres.conges.prisHorsOutil["2025"], 21.5);

  a.un("#date-bareme").value = "2027-01-01";
  a.cliquer('[data-action="nouveau-bareme"]');
  a.changer('[data-bareme="pmss"]', "4100");
  a.changer('[data-cotis="2"][data-champ="salarie"]', "7");
  const baremes = a.sauve().parametres.baremes;
  assert.equal(baremes.length, 4);
  assert.deepEqual([baremes[3].depuis, baremes[3].pmss, baremes[3].cotisations[2].salarie], ["2027-01-01", 4100, 7]);
  assert.deepEqual([baremes[2].pmss, baremes[2].cotisations[2].salarie], [4005, 6.9], "le barème précédent n'est pas modifié");
  assert.deepEqual(a.erreurs, []);
});

test("validation d'un mois : plus rien ne peut le modifier", () => {
  const a = ouvrir();
  a.changer(jour("2026-12-01", "depart"), "19:00");
  a.cliquer('[data-action="aide-cp"]');
  assert.match(a.texte("#aide-cp"), /Année de référence\s*2025/, "l'aide aux congés est disponible tant que le mois est ouvert");
  a.cliquer('[data-action="valider"]');
  const net = () => a.texte("#resume").match(/Net à payer\s*([\d\s,]+€)/)[1];
  const fige = net();
  assert.equal(a.tous("table.jours input:not(:disabled), table.jours select:not(:disabled)").length, 0, "saisie désactivée");
  assert.ok(!a.existe('[data-action="aide-cp"]') && !a.existe('[data-action="reporter-cp"]') && !a.existe('[data-action="reinitialiser"]'));
  assert.equal(a.sauve().mois["2026-12"].valide.parametres.baremes.length, 1, "seul le barème du mois est conservé");
  assert.equal(a.sauve().mois["2026-12"].valide.resultat.remuneration.brut, 67951 + 896, "le résultat est enregistré");
  assert.ok(a.sauve().mois["2026-12"].valide.resultat.brutUrssaf > 0, "avec le brut corrigé URSSAF");

  // Paramètres, puis saisie dans le mois voisin : le mois validé ne bouge pas.
  a.cliquer('nav [data-vue="parametres"]');
  a.changer('[data-chemin="contrat.tauxHoraireBrut"]', "5");
  a.cliquer('nav [data-vue="mois"]');
  a.cliquer('[data-action="mois-suivant"]');
  assert.equal(a.texte(".barre-mois h1"), "Janvier 2027");
  assert.match(a.texte("#resume"), /Salaire de base brut mensuel\s*758,33/, "le mois ouvert suit les nouveaux paramètres");
  a.changer(jour("2027-01-04", "statut"), "absence_deduite");
  a.cliquer('[data-action="mois-precedent"]');
  assert.equal(net(), fige);
  assert.match(a.texte("#resume"), /Salaire de base brut mensuel\s*679,51/);

  // Le cumul imposable et sa date se renseignent après coup, sans rouvrir le mois.
  assert.equal(a.un('[data-ajustement="regularisation"]').disabled, true);
  assert.equal(a.un('[data-ajustement="cumulImposable"]').disabled, false);
  a.changer('[data-ajustement="cumulImposable"]', "640.25");
  a.changer('[data-ajustement="dateCumulImposable"]', "2027-01-12");
  assert.match(a.texte("#resume"), /Cumul imposable 2027 au 12\/01\/2027\s*640,25/);
  assert.ok(a.sauve().mois["2026-12"].valide, "le mois reste validé");
  assert.equal(net(), fige, "et son net à payer ne change pas");
  a.changer('[data-ajustement="regularisation"]', "50");
  assert.equal(a.sauve().mois["2026-12"].ajustements.regularisation, undefined, "les autres éléments restent verrouillés");

  a.cliquer('[data-action="rouvrir"]');
  assert.equal(a.sauve().mois["2026-12"].valide, undefined);
  assert.notEqual(net(), fige, "rouvert, il est recalculé avec les paramètres actuels");
  assert.deepEqual(a.erreurs, []);
});

test("un brut négatif empêche la validation", () => {
  const a = ouvrir();
  a.changer('[data-ajustement="regularisation"]', "-800");
  a.cliquer('[data-action="valider"]');
  assert.equal(a.sauve().mois["2026-12"].valide, undefined);
  assert.match(a.erreurs.join(" "), /négatif/);
});

// Dépose un « fichier » dans le champ d'import de l'écran Données.
async function importer(a, texte) {
  const champ = a.un("#fichier-import");
  Object.defineProperty(champ, "files", { configurable: true, value: [{ text: async () => texte }] });
  champ.dispatchEvent(new a.w.Event("change", { bubbles: true }));
  await attendre(20);
}

test("import : un fichier invalide est refusé et les données sont conservées", async () => {
  const a = ouvrir("#mois/2026-12");
  a.changer(jour("2026-12-01", "depart"), "19:00");
  a.cliquer('nav [data-vue="donnees"]');
  const avant = a.w.localStorage.getItem(CLE);
  for (const texte of ["pas du json", '{"autre":1}', '{"parametres":{"baremes":[{"depuis":"2026-01-01"}]}}', '{"version":9,"parametres":{}}']) {
    await importer(a, texte);
  }
  assert.equal(a.w.localStorage.getItem(CLE), avant, "rien n'a changé");
  assert.equal(a.erreurs.filter((e) => /Import impossible/.test(e)).length, 4, "quatre refus signalés");
  a.erreurs.length = 0;

  let questions = 0;
  a.w.confirm = () => { questions++; return true; };
  await importer(a, '{"parametres":{"contrat":{"tauxHoraireBrut":6}},"jours":{}}');
  assert.equal(questions, 1, "une confirmation est demandée avant de remplacer");
  assert.equal(a.sauve().parametres.contrat.tauxHoraireBrut, 6, "un fichier valide est importé");
  a.cliquer('nav [data-vue="mois"]');
  assert.equal(a.un(jour("2026-12-01", "depart")).value, "17:00");
  assert.deepEqual(a.erreurs, []);
});

test("import d'un complément d'historique : les mois s'ajoutent aux données en place", async () => {
  const a = ouvrir("#mois/2026-12");
  a.changer(jour("2026-12-01", "depart"), "19:00");
  a.cliquer('nav [data-vue="donnees"]');
  const complement = { complement: true, version: 1, jours: { "2026-09-01": { depart: "18:00" }, "2026-12-02": { depart: "20:00" } }, mois: { "2026-09": { ajustements: { acompte: 20 } } } };
  let question = "";
  a.w.confirm = (texte) => { question = texte; return true; };
  await importer(a, JSON.stringify(complement));
  assert.match(question, /Ajouter 1 mois d'historique.*\nseptembre 2026/);
  assert.match(question, /Déjà présents, laissés tels quels : décembre 2026/);
  assert.equal(a.sauve().jours["2026-09-01"].depart, "18:00", "septembre ajouté");
  assert.equal(a.sauve().mois["2026-09"].ajustements.acompte, 20);
  assert.equal(a.sauve().jours["2026-12-01"].depart, "19:00", "décembre conservé");
  assert.equal(a.sauve().jours["2026-12-02"], undefined, "et non complété");
  await importer(a, JSON.stringify(complement));
  assert.match(a.erreurs.join(" "), /Rien à ajouter/, "un second import ne change rien");
});

test("import : la confirmation est demandée même si seuls les paramètres ont été modifiés", async () => {
  const a = ouvrir("#parametres/2026-12");
  a.changer('[data-chemin="employeur.nom"]', "MARTIN Claire");
  a.cliquer('nav [data-vue="donnees"]');
  a.w.confirm = () => false;
  await importer(a, '{"parametres":{},"jours":{}}');
  assert.equal(a.sauve().parametres.employeur.nom, "MARTIN Claire", "refus : les paramètres sont conservés");
});

test("les données sont retrouvées à la réouverture", () => {
  const a = ouvrir();
  a.changer(jour("2026-12-01", "depart"), "19:00");
  const b = ouvrir("#mois/2026-12", (w) => w.localStorage.setItem(CLE, a.w.localStorage.getItem(CLE)));
  assert.equal(b.un(jour("2026-12-01", "depart")).value, "19:00");
});

// Fichier simulé, à la manière de l'API File System Access de Chrome et Edge
function fauxFichier(nom, contenu) {
  const f = { name: nom, contenu, ecritures: 0, lectureEnPanne: false, lenteurs: [] };
  f.queryPermission = async () => "granted";
  f.requestPermission = async () => "granted";
  f.getFile = async () => {
    if (f.lectureEnPanne) throw new Error("fichier indisponible");
    return { text: async () => f.contenu };
  };
  f.createWritable = async () => {
    let tampon = "";
    const lenteur = f.lenteurs.shift() || 0; // durée de cette écriture, en millisecondes
    return { write: async (texte) => { tampon += texte; }, close: async () => { await attendre(lenteur); f.contenu = tampon; f.ecritures++; } };
  };
  return f;
}

// IndexedDB minimale : de quoi mémoriser le lien vers le fichier d'une ouverture à l'autre.
function fausseBase(lien) {
  const magasin = new Map(lien ? [["poignee", lien]] : []);
  const requete = (resultat) => {
    const r = { result: resultat };
    setTimeout(() => r.onsuccess && r.onsuccess(), 0);
    return r;
  };
  const base = {
    createObjectStore() {},
    transaction() {
      const t = { objectStore: () => ({ get: (cle) => requete(magasin.get(cle)), put: (v, cle) => { magasin.set(cle, v); return requete(); }, delete: (cle) => { magasin.delete(cle); return requete(); } }) };
      setTimeout(() => t.oncomplete && t.oncomplete(), 0);
      return t;
    },
  };
  return { open: () => requete(base) };
}

// Ouvre l'application avec un fichier déjà lié lors d'une ouverture précédente.
async function ouvrirAvecFichier(fichier, local, confirmer = true) {
  const a = ouvrir("#mois/2026-12", (w) => {
    w.showSaveFilePicker = async () => fichier;
    w.showOpenFilePicker = async () => [fichier];
    w.indexedDB = fausseBase(fichier);
    w.confirm = () => confirmer;
    if (local) w.localStorage.setItem(CLE, JSON.stringify(local));
  });
  await attendre(60);
  return a;
}

const contenuFichier = (date, depart) => JSON.stringify({ modifieLe: date, parametres: {}, jours: { "2026-12-01": { depart } }, mois: {} });

test("fichier lié : une lecture en échec ne provoque aucune écriture", async () => {
  const f = fauxFichier("nounou.json", contenuFichier("2026-12-20T10:00:00.000Z", "20:00"));
  f.lectureEnPanne = true;
  const a = await ouvrirAvecFichier(f, { modifieLe: "2026-12-25T10:00:00.000Z", parametres: {}, jours: {}, mois: {} });
  assert.equal(f.ecritures, 0, "le fichier n'est pas écrasé");
  assert.match(a.texte("#etat-sauvegarde"), /n'est pas reconnecté : lecture impossible/);
  a.changer(jour("2026-12-02", "depart"), "19:00");
  await attendre(600);
  assert.equal(f.ecritures, 0, "aucune écriture tant que le fichier n'est pas relu");
  assert.equal(a.sauve().jours["2026-12-02"].depart, "19:00", "la saisie reste enregistrée dans le navigateur");

  f.lectureEnPanne = false;
  a.cliquer('[data-action="reconnecter-entete"]');
  await attendre(60);
  assert.match(a.texte("#etat-sauvegarde"), /Enregistré dans nounou\.json/);
  assert.equal(JSON.parse(f.contenu).jours["2026-12-02"].depart, "19:00", "une fois relu, le navigateur plus récent est écrit");
});

test("fichier lié : un contenu illisible n'est pas écrasé", async () => {
  const f = fauxFichier("nounou.json", '{"parametres": {"contrat"');
  const a = await ouvrirAvecFichier(f, { modifieLe: "2026-12-25T10:00:00.000Z", parametres: {}, jours: {}, mois: {} });
  assert.equal(f.ecritures, 0);
  assert.equal(f.contenu, '{"parametres": {"contrat"');
  assert.match(a.texte("#etat-sauvegarde"), /n'est pas lisible par l'outil/);
});

test("fichier lié : un navigateur vierge reprend le fichier, même non daté", async () => {
  const f = fauxFichier("nounou.json", JSON.stringify({ parametres: {}, jours: { "2026-12-01": { depart: "20:00" } }, mois: {} }));
  const a = await ouvrirAvecFichier(f, null);
  assert.equal(f.ecritures, 0, "le fichier n'est pas réécrit");
  assert.equal(a.un(jour("2026-12-01", "depart")).value, "20:00", "ses données sont affichées");
});

test("fichier lié : le plus récent des deux l'emporte", async () => {
  const ancien = fauxFichier("nounou.json", contenuFichier("2026-12-20T10:00:00.000Z", "20:00"));
  const a = await ouvrirAvecFichier(ancien, { modifieLe: "2026-12-25T10:00:00.000Z", parametres: {}, jours: { "2026-12-01": { depart: "18:00" } }, mois: {} });
  assert.equal(a.un(jour("2026-12-01", "depart")).value, "18:00", "navigateur plus récent : conservé");
  assert.equal(JSON.parse(ancien.contenu).jours["2026-12-01"].depart, "18:00", "et écrit dans le fichier");

  const recent = fauxFichier("nounou.json", contenuFichier("2026-12-26T10:00:00.000Z", "20:00"));
  const b = await ouvrirAvecFichier(recent, { modifieLe: "2026-12-25T10:00:00.000Z", parametres: {}, jours: { "2026-12-01": { depart: "18:00" } }, mois: {} });
  assert.equal(b.un(jour("2026-12-01", "depart")).value, "20:00", "fichier plus récent : chargé");
  assert.equal(recent.ecritures, 0);
});

test("fichier lié : sans date pour départager, rien n'est écrit sans accord", async () => {
  const local = { modifieLe: "2026-12-25T10:00:00.000Z", parametres: {}, jours: { "2026-12-01": { depart: "18:00" } }, mois: {} };
  const f = fauxFichier("nounou.json", JSON.stringify({ parametres: {}, jours: { "2026-12-01": { depart: "20:00" } }, mois: {} }));
  const refus = await ouvrirAvecFichier(f, local, false);
  assert.equal(f.ecritures, 0, "refus : le fichier reste intact");
  assert.equal(refus.un(jour("2026-12-01", "depart")).value, "18:00", "et le navigateur aussi");
  assert.match(refus.texte("#etat-sauvegarde"), /n'est plus lié/);

  const accord = await ouvrirAvecFichier(f, local, true);
  assert.equal(accord.un(jour("2026-12-01", "depart")).value, "20:00", "accord : les données du fichier sont chargées");
});

test("fichier lié : une écriture lente ne peut pas écraser une plus récente", async () => {
  const f = fauxFichier("nounou.json", "");
  const a = ouvrir("#donnees/2026-12", (w) => { w.showSaveFilePicker = async () => f; w.showOpenFilePicker = async () => [f]; });
  a.cliquer('[data-action="creer-fichier"]');
  await attendre(50);
  a.cliquer('nav [data-vue="mois"]');
  f.lenteurs = [500, 0]; // la première écriture dure longtemps, la suivante est immédiate
  a.changer(jour("2026-12-01", "depart"), "18:00");
  await attendre(450); // la première écriture est en cours
  a.changer(jour("2026-12-01", "depart"), "19:00");
  assert.match(a.texte("#etat-sauvegarde"), /Enregistrement dans nounou\.json/, "pas encore annoncé comme enregistré");
  await attendre(1200);
  assert.equal(JSON.parse(f.contenu).jours["2026-12-01"].depart, "19:00", "le fichier contient la dernière saisie");
  assert.match(a.texte("#etat-sauvegarde"), /Enregistré dans nounou\.json/);
});

test("échec d'écriture du fichier : il est affiché, pas masqué par « Enregistré »", async () => {
  const f = fauxFichier("nounou.json", "");
  const a = ouvrir("#donnees/2026-12", (w) => { w.showSaveFilePicker = async () => f; w.showOpenFilePicker = async () => [f]; });
  a.cliquer('[data-action="creer-fichier"]');
  await attendre(50);
  f.createWritable = async () => { throw new Error("disque plein"); };
  a.cliquer('nav [data-vue="mois"]');
  a.changer(jour("2026-12-01", "depart"), "18:00");
  await attendre(600);
  assert.match(a.texte("#etat-sauvegarde"), /Non enregistré dans nounou\.json : disque plein/);
  assert.doesNotMatch(a.texte("#etat-sauvegarde"), /^Enregistré/);
});

test("fichier de données lié : création, écriture regroupée, ouverture d'un fichier existant", async () => {
  const nouveau = fauxFichier("nounou.json", "");
  const existant = fauxFichier("ancien.json", JSON.stringify({
    modifieLe: "2030-01-01T00:00:00.000Z", parametres: { contrat: { tauxHoraireBrut: 6 } }, jours: { "2026-12-01": { depart: "20:00" } }, mois: {},
  }));
  const a = ouvrir("#donnees/2026-12", (w) => {
    w.showSaveFilePicker = async () => nouveau;
    w.showOpenFilePicker = async () => [existant];
  });

  a.cliquer('[data-action="creer-fichier"]');
  await attendre(50);
  assert.equal(nouveau.ecritures, 1);
  assert.equal(JSON.parse(nouveau.contenu).parametres.contrat.tauxHoraireBrut, 4.4803);
  assert.match(a.texte("#etat-sauvegarde"), /Enregistré dans nounou\.json/);

  a.cliquer('nav [data-vue="mois"]');
  a.changer(jour("2026-12-01", "depart"), "19:00");
  a.changer(jour("2026-12-02", "depart"), "19:00");
  assert.equal(nouveau.ecritures, 1, "l'écriture attend une courte pause");
  await attendre(600);
  assert.equal(nouveau.ecritures, 2, "deux saisies rapprochées, une seule écriture");
  assert.equal(JSON.parse(nouveau.contenu).jours["2026-12-02"].depart, "19:00");

  a.cliquer('nav [data-vue="donnees"]');
  a.cliquer('[data-action="delier"]');
  await attendre(50);
  assert.match(a.texte("#etat-sauvegarde"), /navigateur uniquement/);
  a.cliquer('[data-action="ouvrir-fichier"]');
  await attendre(50);
  assert.match(a.texte("#etat-sauvegarde"), /Enregistré dans ancien\.json/);
  a.cliquer('nav [data-vue="mois"]');
  assert.equal(a.un(jour("2026-12-01", "depart")).value, "20:00", "les données du fichier remplacent celles affichées");
  assert.equal(existant.ecritures, 0, "le fichier ouvert n'est pas réécrit tant que rien ne change");
  assert.deepEqual(a.erreurs, []);
});
