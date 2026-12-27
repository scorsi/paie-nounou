/*
 * Tests de l'interface : le fichier construit (dist/index.html) est chargé dans
 * un navigateur simulé (jsdom), puis on y joue des scénarios d'utilisation.
 * « npm test » reconstruit dist/index.html avant de lancer ces tests.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";

const PAGE = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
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
  assert.deepEqual(a.erreurs, []);
});

test("écran Mois : la saisie recalcule sans reconstruire les champs", () => {
  const a = ouvrir();
  const depart = a.changer(jour("2026-12-01", "depart"), "18:40");
  assert.equal(a.texte(cellule("2026-12-01", "comp")), "2 h");
  assert.equal(a.texte(cellule("2026-12-01", "presence")), "8h45");
  assert.match(a.texte(cellule("2026-12-01", "entretien")), /^3,85/);
  assert.equal(depart.value, "18:40", "le champ n'est pas touché pendant la frappe");
  depart.dispatchEvent(new a.w.FocusEvent("focusout", { bubbles: true }));
  assert.equal(depart.value, "18:45", "en quittant le champ, l'heure est ramenée au quart d'heure");
  assert.equal(a.sauve().jours["2026-12-01"].depart, "18:45");
  assert.match(a.texte("#resume"), /Heures complémentaires\s*2/);
  assert.deepEqual(a.erreurs, []);
});

test("écran Mois : statuts, heures déduites et éléments du mois", () => {
  const a = ouvrir();
  a.changer(jour("2026-12-02", "statut"), "conge_paye");
  assert.ok(!a.existe(jour("2026-12-02", "depart")), "pas d'horaires un jour de congé");
  a.changer(jour("2026-12-03", "statut"), "absence_deduite");
  a.changer(jour("2026-12-03", "motif"), "Congé sans solde");
  assert.match(a.texte("#resume"), /29,54/, "retenue pour une journée d'absence");
  a.changer(jour("2026-12-25", "statut"), "ferie");
  assert.equal(a.sauve().jours["2026-12-25"], undefined, "le statut par défaut n'est pas enregistré");
  a.changer('[data-ajustement="regularisation"]', "12.5");
  assert.match(a.texte("#resume"), /Régularisation\s*12,50/);
  a.cliquer('[data-action="aide-cp"]');
  assert.match(a.texte("#aide-cp"), /Dixième/);
  assert.deepEqual(a.erreurs, []);
});

test("écran Bulletin", () => {
  const a = ouvrir("#bulletin/2026-12", (w) => {
    w.localStorage.setItem(CLE, JSON.stringify({
      parametres: { salarie: { nom: "DURAND <b>Sophie</b>", tauxPas: 5 } },
      jours: { "2026-12-02": { statut: "conge_paye" } },
      mois: { "2026-12": { ajustements: { datePaiement: "2027-01-05" } } },
    }));
  });
  const bulletin = a.texte("article.bulletin");
  assert.match(bulletin, /IDCC 3239/);
  assert.match(bulletin, /88\.91A/);
  assert.match(bulletin, /679,51/);
  assert.match(bulletin, /payé le 05\/01\/2027/);
  assert.match(bulletin, /Congés payés pris le 02\/12/);
  assert.match(bulletin, /5,00 %/);
  assert.equal(a.tous(".b-calendrier tr").length, 16, "deux bandes de huit rangs");
  assert.equal(a.tous(".b-calendrier tbody:first-child tr.b-jours td").length, 16, "seize colonnes de jours");
  assert.ok(!a.existe(".b-parties b"), "le nom saisi est échappé");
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
  assert.equal(a.sauve().parametres.indemnites.entretien.paliers[paliers].montant, 5.61);
  a.cliquer(a.tous('[data-action="supprimer-palier"]')[paliers]);
  assert.equal(a.sauve().parametres.indemnites.entretien.paliers.length, paliers);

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

test("validation d'un mois : il est figé et garde ses paramètres", () => {
  const a = ouvrir();
  a.cliquer('[data-action="valider"]');
  assert.equal(a.tous("table.jours input:not(:disabled), table.jours select:not(:disabled)").length, 0);
  assert.equal(a.sauve().mois["2026-12"].valide.parametres.baremes.length, 1, "seul le barème du mois est conservé");
  a.cliquer('nav [data-vue="parametres"]');
  a.changer('[data-chemin="contrat.tauxHoraireBrut"]', "5");
  a.cliquer('nav [data-vue="mois"]');
  assert.match(a.texte("#resume"), /Salaire de base brut mensuel\s*679,51/, "le mois validé ne change pas");
  a.cliquer('[data-action="mois-suivant"]');
  assert.equal(a.texte(".barre-mois h1"), "Janvier 2027");
  assert.match(a.texte("#resume"), /Salaire de base brut mensuel\s*758,33/, "le mois ouvert suit les nouveaux paramètres");
  a.cliquer('[data-action="mois-precedent"]');
  a.cliquer('[data-action="rouvrir"]');
  assert.equal(a.sauve().mois["2026-12"].valide, undefined);
  assert.deepEqual(a.erreurs, []);
});

test("les données sont retrouvées à la réouverture", () => {
  const a = ouvrir();
  a.changer(jour("2026-12-01", "depart"), "19:00");
  const b = ouvrir("#mois/2026-12", (w) => w.localStorage.setItem(CLE, a.w.localStorage.getItem(CLE)));
  assert.equal(b.un(jour("2026-12-01", "depart")).value, "19:00");
});

// Fichier simulé, à la manière de l'API File System Access de Chrome et Edge
function fauxFichier(nom, contenu) {
  const f = { name: nom, contenu, ecritures: 0 };
  f.queryPermission = async () => "granted";
  f.requestPermission = async () => "granted";
  f.getFile = async () => ({ text: async () => f.contenu });
  f.createWritable = async () => {
    let tampon = "";
    return { write: async (texte) => { tampon += texte; }, close: async () => { f.contenu = tampon; f.ecritures++; } };
  };
  return f;
}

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
