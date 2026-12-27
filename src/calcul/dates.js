// Dates au format "AAAA-MM-JJ" et jours fériés français.

export function deux(n) {
  return (n < 10 ? "0" : "") + n;
}

export function iso(annee, mois, jour) {
  return annee + "-" + deux(mois) + "-" + deux(jour);
}

function versDate(date) {
  const p = date.split("-");
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
}

export function ajouterJours(date, n) {
  const d = versDate(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 1 = lundi … 7 = dimanche
export function jourSemaine(date) {
  const j = versDate(date).getUTCDay();
  return j === 0 ? 7 : j;
}

export function lundiDe(date) {
  return ajouterJours(date, 1 - jourSemaine(date));
}

export function joursDansMois(annee, mois) {
  return new Date(Date.UTC(annee, mois, 0)).getUTCDate();
}

export function cleMois(annee, mois) {
  return annee + "-" + deux(mois);
}

// Dimanche de Pâques (algorithme de Meeus)
export function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(annee, mois, jour);
}

const cacheFeries = {};

export function joursFeries(annee) {
  if (cacheFeries[annee]) return cacheFeries[annee];
  const p = paques(annee);
  const liste = {
    [iso(annee, 1, 1)]: "Jour de l'an",
    [ajouterJours(p, 1)]: "Lundi de Pâques",
    [iso(annee, 5, 1)]: "Fête du travail",
    [iso(annee, 5, 8)]: "Victoire 1945",
    [ajouterJours(p, 39)]: "Ascension",
    [ajouterJours(p, 50)]: "Lundi de Pentecôte",
    [iso(annee, 7, 14)]: "Fête nationale",
    [iso(annee, 8, 15)]: "Assomption",
    [iso(annee, 11, 1)]: "Toussaint",
    [iso(annee, 11, 11)]: "Armistice 1918",
    [iso(annee, 12, 25)]: "Noël",
  };
  cacheFeries[annee] = liste;
  return liste;
}

export function nomFerie(date) {
  return joursFeries(+date.slice(0, 4))[date] || null;
}
