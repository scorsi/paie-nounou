// Cumul imposable de l'année fiscale, rappelé en bas du bulletin.

import { cleMois, iso, joursDansMois } from "./dates.js";
import { centimes, nombreSaisi } from "./unites.js";
import { debutContrat, parametresPour } from "./contrat.js";
import { calculerMois } from "./mois.js";

function ajustements(donnees, annee, mois) {
  const m = donnees.mois && donnees.mois[cleMois(annee, mois)];
  return (m && m.ajustements) || {};
}

/*
 * Un salaire est imposé l'année où il est payé. L'année fiscale d'un mois est
 * donc celle de sa date de paiement ; si elle n'est pas saisie, on suppose un
 * paiement en début de mois suivant : décembre compte alors pour l'année d'après.
 */
export function anneeFiscale(donnees, annee, mois) {
  const paiement = /^(\d{4})-\d{2}-\d{2}$/.exec(ajustements(donnees, annee, mois).datePaiement || "");
  return paiement ? +paiement[1] : mois === 12 ? annee + 1 : annee;
}

// Vrai si le mois a été travaillé dans l'outil : un jour saisi, un élément du mois, ou une validation.
function estSaisi(donnees, annee, mois) {
  const cle = cleMois(annee, mois);
  return !!(donnees.mois && donnees.mois[cle]) || Object.keys(donnees.jours || {}).some((date) => date.slice(0, 7) === cle);
}

/*
 * Cumul du net imposable depuis le début de l'année fiscale jusqu'au mois donné.
 *
 * On remonte mois par mois. Le cumul relevé sur un bulletin Pajemploi et saisi
 * dans un mois sert de point de départ : il remplace tout ce qui le précède.
 * Sans cela, on s'arrête au premier mois qui n'a pas été saisi dans l'outil :
 * le cumul est alors partiel, et « depuis » dit à partir de quel mois il compte.
 */
export function cumulImposable(donnees, annee, mois) {
  // Le cumul relevé sur le bulletin Pajemploi et sa date d'arrêté arrivent après
  // la déclaration : ils se lisent toujours dans les éléments du mois, même validé.
  const aj = ajustements(donnees, annee, mois);
  const arreteAu = /^\d{4}-\d{2}-\d{2}$/.test(aj.dateCumulImposable || "") ? aj.dateCumulImposable : "";
  const fige = donnees.mois && donnees.mois[cleMois(annee, mois)] && donnees.mois[cleMois(annee, mois)].valide;
  if (fige && fige.cumul) {
    const releveFige = nombreSaisi(aj.cumulImposable);
    return releveFige === null
      ? { ...fige.cumul, arreteAu }
      : { ...fige.cumul, montant: centimes(releveFige), complet: true, saisi: true, depuis: cleMois(annee, mois), arreteAu };
  }

  const fiscale = anneeFiscale(donnees, annee, mois);
  const debut = debutContrat(parametresPour(donnees, cleMois(annee, mois)).contrat);
  let montant = 0, complet = false, depuis = cleMois(annee, mois), saisi = false;

  for (let a = annee, m = mois, tours = 0; tours < 14; tours++) {
    const premierTour = tours === 0;
    // Hors de l'année fiscale, ou avant le contrat : le cumul est complet.
    if (anneeFiscale(donnees, a, m) !== fiscale || (debut && iso(a, m, joursDansMois(a, m)) < debut)) {
      complet = true;
      break;
    }
    const releve = nombreSaisi(ajustements(donnees, a, m).cumulImposable);
    if (releve !== null) {
      montant += centimes(releve); // ce relevé inclut déjà le mois lui-même et les précédents
      depuis = cleMois(a, m);
      complet = true;
      saisi = premierTour;
      break;
    }
    if (!premierTour && !estSaisi(donnees, a, m)) break; // mois inconnu de l'outil : on ne l'invente pas
    montant += calculerMois(donnees, a, m).netImposable;
    depuis = cleMois(a, m);
    m--;
    if (m < 1) {
      m = 12;
      a--;
    }
  }
  // saisi : le montant est celui relevé pour ce mois ; complet : il couvre toute l'année fiscale
  // arreteAu : date à laquelle Pajemploi a arrêté ce cumul, si elle a été saisie
  return { annee: fiscale, montant, complet, depuis, saisi, arreteAu };
}
