// Lot G7a : armatures de longueur variable (lineaire du lit bas au lit haut). A ne pas modifier.
import { describe, expect, it } from 'vitest';
import { profil1g, type Profil1g } from 'sol-ec7';
import { longueurLit, positionsLits, verifierMur, type DonneesMur } from '../src/mur';

const RAD = Math.PI / 180;
const unitaire = (o: unknown): unknown => Array.isArray(o) ? o.map(unitaire)
  : o && typeof o === 'object'
    ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'valeur' && typeof v === 'number' ? 1 : unitaire(v)]))
    : o;
const Sh = 1.25;
// Cas d'ecole : z, longueur, Lr, Le, T par feuillard, SF rupture, SF arrachement.
const manuel = [
  [0.5, 13.5, 4.33, 9.17, 2.76, 43.5, 2.52], [1.5, 13.3, 3.82, 9.48, 8.28, 14.5, 2.6], [2.5, 13.1, 3.31, 9.79, 13.79, 8.7, 2.69],
  [3.5, 12.9, 2.8, 10.1, 19.31, 6.21, 2.77], [4.5, 12.7, 2.29, 10.41, 24.83, 4.83, 2.86], [5.5, 12.5, 1.78, 10.72, 30.34, 3.95, 2.94],
  [6.5, 12.3, 1.27, 11.03, 35.86, 3.35, 3.03], [7.5, 12.1, 0.76, 11.34, 41.38, 2.9, 3.11], [8.5, 11.9, 0.25, 11.65, 46.89, 2.56, 3.2],
];
const donnees = (L: number, Lcrete?: number): DonneesMur => ({
  generation: '1re', profilNormatif: 'recommande', profil1g: { ...(unitaire(profil1g()) as Profil1g), nom: 'unitaire' },
  risque: 'normal', approche: 'DA1', coefficientsInternes1g: { gRt: 1, gRpo: 1 },
  cc: 'CC2', approche2e: 'a+b', facteurInterne: 'materiaux',
  geometrie: { H: 9, L, ...(Lcrete === undefined ? {} : { Lcrete }), D: 0.5, premierLit: 0.5, Sv: 1 },
  remblaiRenforce: { gamma: 17, phiDeg: 36 }, remblaiRetenu: { gamma: 17, phiDeg: 36 },
  fondation: { gamma: 17, drainage: 'draine', phiDeg: 36, c: 0 }, qG: 0, qQ: 0,
  armature: { type: 'geosynthetique', Tk: (240 * 0.1 * 0.005 * 1000) / Sh, etaGs: 1, gammaRd: 1, Rc: 0.1 / Sh, kpo: Math.tan(24 * RAD) / Math.tan(36 * RAD) },
  cercle: { xc: -2, yc: 14, R: 15 },
});

describe('G7a : longueurs variables, cas d ecole en un seul calcul (11,9 m en bas, 13,5 m en haut)', () => {
  const lits = verifierMur(donnees(11.9, 13.5)).interne[0].lits;
  it.each(manuel)('lit a z = %s m', (z, L, Lr, Le, T, SfB, Sfp) => {
    const lit = lits.find((l) => Math.abs(l.z - z) < 1e-9)!;
    expect(lit.L).toBeCloseTo(L, 9);
    expect(lit.La).toBeCloseTo(Lr, 2);
    expect(lit.Le).toBeCloseTo(Le, 2);
    expect(lit.T * Sh).toBeCloseTo(T, 2);
    expect(1 / lit.tauxRupture).toBeCloseTo(SfB, 1);
    expect(1 / lit.tauxArrachement).toBeCloseTo(Sfp, 2);
  });
});

describe('G7a : regles', () => {
  it('sans Lcrete : longueur uniforme, resultat inchange', () => {
    const g = donnees(12).geometrie;
    for (const l of positionsLits(g)) expect(longueurLit(g, l.h)).toBe(12);
    const a = verifierMur(donnees(12));
    expect(a.interne[0].lits.every((l) => l.L === 12)).toBe(true);
  });
  it('Lcrete egale a L : identique a l uniforme', () => {
    const a = verifierMur(donnees(12));
    const b = verifierMur(donnees(12, 12));
    expect(b.interne[0].lits.map((l) => l.taux)).toEqual(a.interne[0].lits.map((l) => l.taux));
    expect(b.externe.map((e) => e.glissement.taux)).toEqual(a.externe.map((e) => e.glissement.taux));
  });
  it('stabilite externe sur le massif de largeur L (lit bas)', () => {
    const a = verifierMur(donnees(11.9));
    const b = verifierMur(donnees(11.9, 13.5));
    expect(b.externe.map((e) => e.portance.taux)).toEqual(a.externe.map((e) => e.portance.taux));
  });
  it('Lcrete <= 0 : refus', () => {
    expect(() => verifierMur(donnees(12, 0))).toThrow(/crête/);
  });
});
