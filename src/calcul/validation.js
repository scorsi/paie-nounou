// Validation d'un mois : on fige tout ce qui sert au bulletin et à la déclaration.

import { calculerMois } from "./mois.js";
import { compteursConges } from "./conges.js";
import { cumulImposable } from "./cumul.js";

const copie = (valeur) => JSON.parse(JSON.stringify(valeur));

/*
 * Renvoie l'instantané à ranger dans donnees.mois[cle].valide :
 *  - les paramètres du jour, avec le seul barème appliqué ;
 *  - le résultat complet du calcul ;
 *  - les compteurs de congés payés et le cumul imposable de l'année fiscale.
 * Un mois validé n'est plus jamais recalculé : ni un changement de paramètres,
 * ni une saisie dans un autre mois ne peuvent le modifier.
 */
export function instantaneMois(donnees, annee, mois, date) {
  const r = calculerMois(donnees, annee, mois);
  if (r.valide) throw new Error("Ce mois est déjà validé.");
  if (r.bloquant) throw new Error("Ce mois ne peut pas être validé tant que son salaire brut est négatif.");
  const { parametres, bareme, valide, ...resultat } = r;
  return copie({
    le: date,
    parametres: { ...parametres, baremes: [bareme] },
    resultat,
    conges: compteursConges(donnees, annee, mois),
    cumul: cumulImposable(donnees, annee, mois),
  });
}
