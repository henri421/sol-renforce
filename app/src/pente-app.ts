/**
 * Affichage de la pente renforcee (T-A4b) : resultats, lignes du CSV, note et classeur en valeurs.
 * PUR : tout vient du noyau de pente (`verifierPente`, via `verifierOuvrage`) ; aucun calcul de
 * stabilite ici. Le dessin est dans `dessin-pente.ts`.
 */

import {
  echapper,
  nombreAffiche,
  notationHtml,
  tauxAffiche,
  type BlocResultat,
  type ClasseurCalcul,
  type ElementNote,
  type NoteDeCalcul,
  type VerificationNote,
} from 'aedificium-ui';
import type { ResultatPente } from '../../src/pente';
import type { Calcul, ChoixMethodePente } from './form';
import { coupePente } from './dessin-pente';
import { phrase, ponctuer, textes } from './textes';
import { blocEntrees, entreesParSection } from './vue';
import { VERSION_OUTIL } from './version';

/** Normes affichees dans le cartouche (non traduites), comme la note du mur. */
const NORME_1RE = 'EN 1997-1:2004';
const NORMES_2E = 'EN 1997-1:2024, EN 1997-3:2025, EN 1990:2023';

/** Combinaison gouvernante : celle du cercle ou du bloc au plus fort taux. */
export function vuePente(p: ResultatPente): string {
  let vue = '';
  let taux = -Infinity;
  p.cercles.forEach((c, i) => {
    if (c.taux > taux) {
      taux = c.taux;
      vue = c.nom;
    }
    const b = p.blocs[i];
    if (b !== undefined && b.taux > taux) {
      taux = b.taux;
      vue = b.nom;
    }
  });
  return vue;
}

/** Resultats de la pente en HTML : une carte par combinaison, verdict et tableau des lits. */
export function pentesHtml(p: ResultatPente, methode: ChoixMethodePente): string {
  const T = textes().pente;
  const cartes = p.cercles
    .map((c, i) => {
      const b = p.blocs[i];
      return `<article class="carte-pente"><h3>${notationHtml(c.nom)}</h3><dl>`
        + `<dt>${echapper(T.cercle)} : ${echapper(T.F)}</dt><dd>${nombreAffiche(c.F, 3)}</dd>`
        + `<dt>${echapper(T.cercle)} : ${echapper(T.taux)}</dt><dd>${tauxAffiche(c.taux)}</dd>`
        + `<dt>${echapper(T.bloc)} : ${echapper(T.F)}</dt><dd>${nombreAffiche(b.F, 3)}</dd>`
        + `<dt>${echapper(T.bloc)} : ${echapper(T.taux)}</dt><dd>${tauxAffiche(b.taux)}</dd>`
        + '</dl></article>';
    })
    .join('');
  const lignes = p.lits
    .map(
      (l) =>
        `<tr><td>${nombreAffiche(l.h, 3)}</td><td>${nombreAffiche(l.Rt, 1)}</td><td>${nombreAffiche(l.rpo, 2)}</td>`
        + `<td>${nombreAffiche(l.T, 2)}</td><td>${l.gouverne === null ? echapper(T.aucunGouverne) : echapper(phrase(l.gouverne))}</td></tr>`,
    )
    .join('');
  return `<section class="resultats-pente">`
    + `<p class="verdict">${echapper(p.conforme ? T.conforme : T.nonConforme)} : ${echapper(T.gouvernant)} ${echapper(phrase(p.gouvernant))}, ${tauxAffiche(p.tauxMax)}</p>`
    + `<p class="note">${echapper(T.methode)} : ${echapper(T.methodes[methode])}</p>`
    + `<div class="cartes">${cartes}</div>`
    + `<h3>${echapper(T.lits)}</h3>`
    + `<table><thead><tr>${T.colonnes.map((c) => `<th>${notationHtml(c)}</th>`).join('')}</tr></thead><tbody>${lignes}</tbody></table>`
    + '</section>';
}

/** Lignes du CSV des resultats de la pente (les entrees viennent de `blocEntrees`). */
export function blocsPente(calcul: Calcul, p: ResultatPente): BlocResultat[] {
  const T = textes().pente;
  const lignes = p.cercles.flatMap((c, i) => {
    const b = p.blocs[i];
    return [
      { symbole: 'F', libelle: `${T.cercle}, ${phrase(c.nom)}`, valeur: nombreAffiche(c.F, 3) },
      { symbole: 'taux', libelle: `${T.cercle}, ${phrase(c.nom)}`, valeur: tauxAffiche(c.taux) },
      { symbole: 'F', libelle: `${T.bloc}, ${phrase(c.nom)}`, valeur: nombreAffiche(b.F, 3) },
      { symbole: 'taux', libelle: `${T.bloc}, ${phrase(c.nom)}`, valeur: tauxAffiche(b.taux) },
    ];
  });
  const lits = p.lits.map((l, k) => ({
    symbole: `T_${k + 1}`,
    libelle: `${T.lits}, h = ${nombreAffiche(l.h, 3)} m`,
    valeur: `${nombreAffiche(l.T, 2)} ; ${l.gouverne === null ? T.aucunGouverne : phrase(l.gouverne)}`,
  }));
  return [
    blocEntrees(calcul),
    { titre: T.titre, lignes: [...lignes, { symbole: 'gouvernant', libelle: T.gouvernant, valeur: `${phrase(p.gouvernant)} ; ${tauxAffiche(p.tauxMax)}` }, ...lits], note: null },
  ];
}

/** Note de la pente : entrees, coupe, methode, tableau des lits, verifications par combinaison. */
export function notePente(
  calcul: Calcul,
  p: ResultatPente,
  cartouche: { projet: string; element: string; date: string },
): NoteDeCalcul {
  const t = textes();
  const n = t.note;
  const T = t.pente;
  const generation = calcul.donnees.generation;
  const entrees = entreesParSection(calcul);
  const choix = calcul.methode ?? 'bishop';
  const bloc = (titre: string, lignes: BlocResultat['lignes']): ElementNote => ({ type: 'bloc', bloc: { titre, lignes, note: null } });
  const verifications: VerificationNote[] = p.cercles.flatMap((c, i) => {
    const b = p.blocs[i];
    return [
      { nom: ponctuer(`${T.verifCercle}, ${phrase(c.nom)}`), taux: c.taux, ok: c.taux <= 1 },
      { nom: ponctuer(`${T.verifBloc}, ${phrase(c.nom)}`), taux: b.taux, ok: b.taux <= 1 },
    ];
  });
  return {
    cartouche: {
      version: VERSION_OUTIL,
      projet: cartouche.projet,
      element: cartouche.element.trim() === '' ? n.element : cartouche.element,
      date: cartouche.date,
      norme: generation === '2e' ? NORMES_2E : NORME_1RE,
      outil: 'sol-renforce',
    },
    sections: {
      geometrie: [
        bloc(n.titreEntrees, entrees.geometrie),
        { type: 'figure', svg: coupePente(calcul, p, vuePente(p)), legende: n.legendeCoupe },
      ],
      materiaux: [bloc(n.titreEntrees, entrees.materiaux)],
      hypotheses: [
        bloc(n.titreEntrees, entrees.hypotheses),
        { type: 'liste', items: [T.hypothese, T.hypotheseBlocs, `${T.methode} : ${T.methodes[choix]}`] },
      ],
      charges: [bloc(n.titreEntrees, entrees.charges)],
      combinaisons: [{ type: 'liste', items: [...n.combinaisons[generation]] }],
      calculs: [
        {
          type: 'tableau',
          titre: T.lits,
          entetes: [...T.colonnes],
          lignes: p.lits.map((l) => [
            nombreAffiche(l.h, 3),
            nombreAffiche(l.Rt, 1),
            nombreAffiche(l.rpo, 2),
            nombreAffiche(l.T, 2),
            l.gouverne === null ? T.aucunGouverne : phrase(l.gouverne),
          ]),
        },
        {
          type: 'tableau',
          titre: T.gouvernant,
          entetes: [T.combinaison, `${T.cercle} : ${T.F}`, `${T.cercle} : ${T.taux}`, `${T.bloc} : ${T.F}`, `${T.bloc} : ${T.taux}`],
          lignes: p.cercles.map((c, i) => [
            phrase(c.nom),
            nombreAffiche(c.F, 3),
            tauxAffiche(c.taux),
            nombreAffiche(p.blocs[i].F, 3),
            tauxAffiche(p.blocs[i].taux),
          ]),
        },
      ],
    },
    verifications,
  };
}

/**
 * Classeur de la pente, en valeurs : donnees de la geometrie, resultats (F, taux, lits) figes du noyau.
 * Pas de formules ni de verifications au gabarit : le gabarit exige des formules de sollicitation.
 */
export function classeurPente(
  calcul: Calcul,
  p: ResultatPente,
  infos: { titre: string; projet: string; element: string; date: string },
): ClasseurCalcul {
  const T = textes().pente;
  const g = calcul.donnees.geometrie;
  const generation = calcul.donnees.generation;
  const donnees = [
    { grandeur: T.titre, symbole: 'H', valeur: g.H, unite: 'm' },
    { grandeur: 'L', symbole: 'L', valeur: g.L, unite: 'm' },
    { grandeur: 'ω', symbole: 'ω', valeur: g.fruit ?? 0, unite: '°' },
  ];
  const calculs = [
    ...p.cercles.flatMap((c, i) => [
      { grandeur: `${T.cercle} : ${T.F}`, symbole: 'F', nom: `pente_F_c${i + 1}`, valeur: c.F, unite: '-', decimales: 3 },
      { grandeur: `${T.cercle} : ${T.taux}`, symbole: 'taux', nom: `pente_taux_c${i + 1}`, valeur: c.taux, unite: '-', decimales: 3 },
      { grandeur: `${T.bloc} : ${T.F}`, symbole: 'F', nom: `pente_F_b${i + 1}`, valeur: p.blocs[i].F, unite: '-', decimales: 3 },
      { grandeur: `${T.bloc} : ${T.taux}`, symbole: 'taux', nom: `pente_taux_b${i + 1}`, valeur: p.blocs[i].taux, unite: '-', decimales: 3 },
    ]),
    ...p.lits.map((l, k) => ({ grandeur: `${T.lits}, ${T.colonnes[3]}`, symbole: `T_${k + 1}`, nom: `pente_T_${k + 1}`, valeur: l.T, unite: 'kN/m', decimales: 2 })),
  ];
  return {
    cartouche: {
      titre: infos.titre,
      projet: infos.projet,
      element: infos.element.trim() === '' ? textes().note.element : infos.element,
      outil: 'sol-renforce',
      version: VERSION_OUTIL,
      norme: generation === '2e' ? NORMES_2E : NORME_1RE,
      date: infos.date,
    },
    donnees: [{ titre: T.titre, lignes: donnees }],
    calcul: [{ titre: T.gouvernant, lignes: calculs }],
    verifications: [],
  };
}
