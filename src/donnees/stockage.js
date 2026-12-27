/*
 * Enregistrement des données, sur deux niveaux :
 *   1. le stockage du navigateur (localStorage), automatique ;
 *   2. un fichier JSON choisi par l'utilisateur, réécrit à chaque modification
 *      (API File System Access : Chrome et Edge). Le lien vers ce fichier est
 *      mémorisé dans IndexedDB pour être retrouvé à l'ouverture suivante.
 */

const CLE = "paie-nounou:donnees";
const CLE_REJET = "paie-nounou:donnees-illisibles";
const BASE = "paie-nounou";
const MAGASIN = "fichier";

let poignee = null; // FileSystemFileHandle du fichier lié

// ---------------------------------------------------------------- navigateur

// Renvoie le texte enregistré dans le navigateur, ou null s'il n'y a rien
// (ou si le stockage est inaccessible).
export function lireLocal() {
  try {
    return localStorage.getItem(CLE);
  } catch {
    return null;
  }
}

// Met de côté un contenu illisible au lieu de le perdre : il reste récupérable
// à la main depuis les outils du navigateur.
export function mettreDeCote(texte) {
  try {
    localStorage.setItem(CLE_REJET, texte);
  } catch {
    // stockage indisponible
  }
}

export function enregistrerLocal(donnees) {
  try {
    localStorage.setItem(CLE, JSON.stringify(donnees));
    return true;
  } catch {
    return false;
  }
}

export function effacerLocal() {
  try {
    localStorage.removeItem(CLE);
  } catch {
    // stockage indisponible : rien à effacer
  }
}

// ---------------------------------------------------------------- mémorisation du lien

function ouvrirBase() {
  return new Promise((resoudre, rejeter) => {
    const requete = indexedDB.open(BASE, 1);
    requete.onupgradeneeded = () => requete.result.createObjectStore(MAGASIN);
    requete.onsuccess = () => resoudre(requete.result);
    requete.onerror = () => rejeter(requete.error);
  });
}

async function memoriser(valeur) {
  try {
    const base = await ouvrirBase();
    await new Promise((resoudre, rejeter) => {
      const transaction = base.transaction(MAGASIN, "readwrite");
      if (valeur) transaction.objectStore(MAGASIN).put(valeur, "poignee");
      else transaction.objectStore(MAGASIN).delete("poignee");
      transaction.oncomplete = resoudre;
      transaction.onerror = () => rejeter(transaction.error);
    });
  } catch {
    // sans IndexedDB le lien fonctionne quand même, il faudra seulement rouvrir le fichier
  }
}

async function retrouver() {
  try {
    const base = await ouvrirBase();
    return await new Promise((resoudre, rejeter) => {
      const requete = base.transaction(MAGASIN).objectStore(MAGASIN).get("poignee");
      requete.onsuccess = () => resoudre(requete.result || null);
      requete.onerror = () => rejeter(requete.error);
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- fichier lié

const TYPES = [{ description: "Données Paie nounou", accept: { "application/json": [".json"] } }];

export function fichierSupporte() {
  return typeof window.showSaveFilePicker === "function" && typeof window.showOpenFilePicker === "function";
}

export function nomFichier() {
  return poignee ? poignee.name : "";
}

// À l'ouverture : retrouve le fichier lié. « autorise » est faux tant que le
// navigateur demande de confirmer l'accès par un clic.
export async function restaurerLien() {
  if (!fichierSupporte()) return null;
  poignee = await retrouver();
  if (!poignee) return null;
  let permission = "prompt";
  try {
    permission = await poignee.queryPermission({ mode: "readwrite" });
  } catch {
    // on demandera l'autorisation au clic
  }
  return { nom: poignee.name, autorise: permission === "granted" };
}

// À appeler depuis un clic : le navigateur affiche sa demande d'autorisation.
export async function autoriser() {
  if (!poignee) return false;
  return (await poignee.requestPermission({ mode: "readwrite" })) === "granted";
}

export async function creerFichier(donnees) {
  poignee = await window.showSaveFilePicker({ suggestedName: "nounou.json", types: TYPES });
  await ecrireFichier(donnees);
  await memoriser(poignee);
  return poignee.name;
}

export async function ouvrirFichier() {
  const [choisie] = await window.showOpenFilePicker({ types: TYPES });
  if ((await choisie.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error("L'accès en écriture au fichier a été refusé.");
  const texte = await (await choisie.getFile()).text();
  poignee = choisie;
  await memoriser(poignee);
  return texte;
}

// Texte brut du fichier lié. Une erreur de lecture est remontée telle quelle :
// l'appelant ne doit surtout pas la confondre avec un fichier vide.
export async function lireFichier() {
  return (await poignee.getFile()).text();
}

export async function ecrireFichier(donnees) {
  const flux = await poignee.createWritable();
  await flux.write(JSON.stringify(donnees, null, 2));
  await flux.close();
}

export async function delier() {
  poignee = null;
  await memoriser(null);
}
