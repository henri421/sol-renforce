/**
 * Classeur Excel du calcul courant (fiche 11.3). Module PUR : la description vient du noyau
 * (`classeurMur`), la mise en page d'aedificium-ui ; ici, seulement le cartouche et la traduction
 * des libelles du noyau, qui sont en francais.
 */

import { classeurDeCalcul, nomDeFichierXlsx, type CartoucheXlsx, type ClasseurCalcul } from 'aedificium-ui';
import { classeurMur } from '../../src/formules';
import type { Calcul, Resultat } from './form';
import { phrase, textes } from './textes';
import { VERSION_OUTIL } from './version';

export const TYPE_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Normes du cartouche (celles de la note de calcul, non traduites). */
const NORME_1RE = 'EN 1997-1:2004';
const NORME_1RE_ANB = 'EN 1997-1:2004, NBN EN 1997-1 ANB:2022';
const NORME_1RE_LU = 'EN 1997-1:2004, ILNAS-EN 1997-1/AN-LU:2020';
const NORMES_2E = 'EN 1997-1:2024, EN 1997-3:2025, EN 1990:2023';

function normeDe(calcul: Calcul, r: Resultat): string {
  if (r.generation === '2e') return NORMES_2E;
  if (calcul.donnees.profilNormatif === 'lu') return NORME_1RE_LU;
  return calcul.donnees.profilNormatif === 'anb2022' ? NORME_1RE_ANB : NORME_1RE;
}

/**
 * Titre composite « base, combinaison » : traduit en entier s'il est connu, sinon par morceaux
 * (le nom de la combinaison vient du noyau et se traduit seul).
 */
export function titreTraduit(t: string): string {
  const i = t.indexOf(', ');
  if (i < 0) return phrase(t);
  const entier = phrase(t);
  if (entier !== t) return entier;
  return `${phrase(t.slice(0, i))}, ${phrase(t.slice(i + 2))}`;
}

/** Classeur traduit dans la langue courante. */
export function classeurDuCalcul(
  calcul: Calcul,
  r: Resultat,
  infos: { titre: string; projet: string; element: string; date: string },
): ClasseurCalcul {
  const cartouche: CartoucheXlsx = {
    titre: infos.titre,
    projet: infos.projet,
    element: infos.element.trim() === '' ? textes().note.element : infos.element,
    outil: 'sol-renforce',
    version: VERSION_OUTIL,
    norme: normeDe(calcul, r),
    date: infos.date,
  };
  const c = classeurMur(calcul.donnees, r, cartouche, r.global);
  const p = (t: string | undefined): string | undefined => (t === undefined || t === '' ? t : phrase(t));
  return {
    ...c,
    donnees: c.donnees.map((g) => ({
      titre: titreTraduit(g.titre),
      lignes: g.lignes.map((l) => ({ ...l, grandeur: phrase(l.grandeur), source: p(l.source), valeur: typeof l.valeur === 'string' ? phrase(l.valeur) : l.valeur })),
    })),
    calcul: c.calcul.map((g) => ({
      titre: titreTraduit(g.titre),
      lignes: g.lignes.map((l) => ({ ...l, grandeur: phrase(l.grandeur), clause: p(l.clause) })),
    })),
    verifications: c.verifications.map((v) => ({ ...v, nom: titreTraduit(v.nom), clause: p(v.clause) })),
  };
}

/** Octets et nom du fichier. */
export function fichierExcel(c: ClasseurCalcul, generation: string): { nom: string; octets: Uint8Array } {
  return {
    nom: nomDeFichierXlsx('sol-renforce', c.cartouche.element, generation, c.cartouche.date),
    octets: classeurDeCalcul(c),
  };
}
