// Exports : téléchargement d'un fichier, et détail d'un mois au format CSV pour Excel.

import { STATUTS } from "../calcul/index.js";

export function telecharger(nom, contenu, type) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  URL.revokeObjectURL(url);
}

const LIBELLES = {
  [STATUTS.ACCUEIL]: "Accueil",
  [STATUTS.ABSENCE_PAYEE]: "Absence rémunérée",
  [STATUTS.ABSENCE_DEDUITE]: "Absence déduite",
  [STATUTS.CONGE_PAYE]: "Congé payé",
  [STATUTS.FERIE]: "Férié chômé",
  [STATUTS.REPOS]: "",
  [STATUTS.HORS_CONTRAT]: "Hors contrat",
};

// Séparateur point-virgule et virgule décimale : le format qu'ouvre Excel en français.
export function csvMois(r) {
  const decimal = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
  const cellule = (v) => {
    const texte = String(v ?? "");
    return /[";\n]/.test(texte) ? '"' + texte.replace(/"/g, '""') + '"' : texte;
  };
  const lignes = [[
    "Date", "Statut", "Prévu début", "Prévu fin", "Arrivée", "Départ", "Présence (h)", "Travail (h)",
    "Complémentaires (h)", "Majorées (h)", "Déduites (h)", "Entretien (€)", "Motif", "Note",
  ]];
  r.jours.forEach((j) => {
    lignes.push([
      j.date.split("-").reverse().join("/"), LIBELLES[j.statut] || j.statut,
      j.prevu ? j.prevu.debut : "", j.prevu ? j.prevu.fin : "", j.arrivee, j.depart,
      decimal(j.presenceMin / 60), decimal(j.travailMin / 60), decimal(j.complementairesMin / 60),
      decimal(j.majoreesMin / 60), decimal(j.deduitMin / 60), decimal(j.entretien / 100), j.motif, j.note,
    ]);
  });
  const total = (libelle, valeur) => lignes.push([libelle, valeur]);
  lignes.push([]);
  total("Salaire brut", decimal(r.remuneration.brut / 100));
  total("Cotisations salariales", decimal(r.cotisations.totalSalarie / 100));
  total("Cotisations patronales", decimal(r.cotisations.totalEmployeur / 100));
  total("Salaire net déclaré", decimal(r.netDeclare / 100));
  total("Indemnités", decimal(r.indemnites.total / 100));
  total("Exonération heures complémentaires et majorées", decimal(r.exoneration / 100));
  total("Net imposable", decimal(r.netImposable / 100));
  total("Impôt prélevé à la source", decimal(r.impot / 100));
  total("Net à payer", decimal(r.netAPayer / 100));
  // Le BOM permet à Excel de reconnaître l'UTF-8.
  return "\ufeff" + lignes.map((l) => l.map(cellule).join(";")).join("\r\n");
}
