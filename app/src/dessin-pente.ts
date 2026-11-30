/**
 * La coupe de la pente renforcee, a l'echelle, en SVG. PUR : positions seulement.
 * Repere du noyau comme pour le mur : pied du parement en (0 ; 0), x vers l'arriere, y vers le haut.
 * Une seule echelle en x et en y. Le parement est incline a la pente (`abscisseParement`).
 */

import { nombreAffiche, notationSvg } from 'aedificium-ui';
import { abscisseParement, creteNonPlate, longueurLit, positionsLits } from '../../src/mur';
import type { ResultatPente } from '../../src/pente';
import type { Calcul } from './form';
import { ponctuer, textes } from './textes';

const LARGEUR = 640;
const PAD = { gauche: 58, droite: 28, haut: 48, bas: 46 };
const HAUTEUR_MAX = 380;

/** Nombre fini, ou 0 : jamais de NaN ni d'Infinity dans un attribut. */
const a = (v: number): string => (Number.isFinite(v) ? String(Number(v.toFixed(2))) : '0');

function texte(x: number, y: number, classe: string, contenu: string): string {
  return `<text x="${a(x)}" y="${a(y)}" class="${classe}" text-anchor="start">${notationSvg(ponctuer(contenu))}</text>`;
}

/** Coupe de la pente pour la combinaison `vue` (cercle et bloc de meme nom). */
export function coupePente(calcul: Calcul, p: ResultatPente, vue: string): string {
  const T = textes().pente;
  const g = calcul.donnees.geometrie;
  const { H } = g;
  const k = p.cercles.findIndex((c) => c.nom === vue);
  const cs = k < 0 ? undefined : p.cercles[k];
  const bs = k < 0 ? undefined : p.blocs[k];
  if (cs === undefined || bs === undefined) throw new Error(`vue inconnue : ${vue}`);
  const cercle = cs.cercle;
  const tranches = cs.resultat.tranches;
  const surface = bs.surface.points;

  const xf = (y: number): number => abscisseParement(g, y);
  const xt = xf(H);
  const lits = positionsLits(g);
  const debord = Math.max(H, 1);
  const Lmax = Math.max(0, ...lits.map((l) => xf(l.h) + longueurLit(g, l.h)));
  // Crete en polyligne (talus, bermes) : abscisses depuis la tete du parement, cotes au-dessus de H.
  const cr = creteNonPlate(g) ? (g.crete ?? []) : [];
  const yFin = cr.length > 0 ? H + cr[cr.length - 1].y : H;
  const xd = Math.max(Lmax, cr.length > 0 ? xt + cr[cr.length - 1].x : xt) + debord;

  const n = tranches.length;
  const t0 = n > 0 ? tranches[0] : null;
  const tn = n > 0 ? tranches[n - 1] : null;
  const surCercle = (x: number): number => cercle.yc - Math.sqrt(Math.max(0, cercle.R ** 2 - (x - cercle.xc) ** 2));
  const xa = t0 ? t0.x - t0.b / 2 : cercle.xc - cercle.R;
  const xb = tn ? tn.x + tn.b / 2 : cercle.xc + cercle.R;

  const xs = [0, xt, xd, Lmax, cercle.xc - cercle.R, cercle.xc + cercle.R, ...surface.map((q) => q.x), ...cr.map((q) => xt + q.x)];
  const ys = [0, H, yFin, cercle.yc - cercle.R, cercle.yc, ...surface.map((q) => q.y), ...cr.map((q) => H + q.y)];
  const xmin = Math.min(...xs) - 0.15 * debord;
  const xmax = Math.max(...xs) + 0.15 * debord;
  const ymin = Math.min(...ys) - 0.15 * debord;
  const ymax = Math.max(...ys) + 0.15 * debord;
  const spanX = xmax - xmin || 1;
  const spanY = ymax - ymin || 1;
  const s = Math.min((LARGEUR - PAD.gauche - PAD.droite) / spanX, HAUTEUR_MAX / spanY);
  const ox = (LARGEUR - PAD.gauche - PAD.droite - spanX * s) / 2;
  const X = (x: number): number => PAD.gauche + ox + (x - xmin) * s;
  const Y = (y: number): number => PAD.haut + (ymax - y) * s;
  const hauteur = PAD.haut + spanY * s + PAD.bas;
  const pt = (x: number, y: number): string => `${a(X(x))},${a(Y(y))}`;
  const chemin = (pts: [number, number][]): string => pts.map(([x, y]) => pt(x, y)).join(' ');

  const corps: string[] = [];
  // Massif : du pied au parement, puis la crete jusqu'au bord droit.
  corps.push(
    `<polygon class="massif" points="${chemin([[0, 0], [xt, H], ...cr.map((q): [number, number] => [xt + q.x, H + q.y]), [xd, yFin], [xd, 0]])}"/>`,
  );
  // Terrain : base horizontale, parement, crete.
  corps.push(`<polyline class="ligne-terrain" points="${chemin([[xmin, 0], [0, 0], [xt, H], ...cr.map((q): [number, number] => [xt + q.x, H + q.y]), [xd, yFin]])}"/>`);
  for (const lit of lits) {
    corps.push(`<line class="lit" x1="${a(X(xf(lit.h)))}" y1="${a(Y(lit.h))}" x2="${a(X(xf(lit.h) + longueurLit(g, lit.h)))}" y2="${a(Y(lit.h))}"/>`);
  }

  // Arc de glissement (cercle), entre l'entree et la sortie sur le terrain.
  const xC = X(cercle.xc);
  const yC = Y(cercle.yc);
  // Le dessin est borne au terrain : l'arc est echantillonne et seules les parties sous le terrain sont
  // tracees ; les points du bloc au-dessus du terrain y sont ramenes (le moteur fait de meme).
  const profil: [number, number][] = [[xmin, 0], [0, 0], [xt, H], ...cr.map((q): [number, number] => [xt + q.x, H + q.y]), [xd, yFin], [xmax, yFin]];
  const yTerrain = (x: number): number => {
    if (x <= profil[0][0]) return profil[0][1];
    for (let i = 1; i < profil.length; i++) {
      const [x0, y0] = profil[i - 1];
      const [x1, y1] = profil[i];
      if (x <= x1) return x1 > x0 ? y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) : y1;
    }
    return profil[profil.length - 1][1];
  };
  if (t0 && tn) {
    const N = 200;
    const morceaux: [number, number][][] = [];
    let courant: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const x = xa + ((xb - xa) * i) / N;
      const y = surCercle(x);
      if (y <= yTerrain(x) + 1e-6) courant.push([x, y]);
      else if (courant.length > 0) {
        morceaux.push(courant);
        courant = [];
      }
    }
    if (courant.length > 0) morceaux.push(courant);
    for (const m of morceaux) if (m.length > 1) corps.push(`<polyline class="cercle" points="${chemin(m)}"/>`);
  }
  corps.push(`<circle class="centre" cx="${a(xC)}" cy="${a(yC)}" r="3"/>`);

  // Bloc critique : polyligne de la surface du noyau.
  corps.push(`<polyline class="bloc-critique" points="${surface.map((q) => pt(q.x, Math.min(q.y, yTerrain(q.x)))).join(' ')}"/>`);

  corps.push(texte(PAD.gauche, 22, 'titre-coupe', T.titreVue(vue, nombreAffiche(cs.F, 3), nombreAffiche(bs.F, 3))));
  return `<svg viewBox="0 0 ${LARGEUR} ${a(hauteur)}" role="img" aria-label="${T.aria}">${corps.join('')}</svg>`;
}
