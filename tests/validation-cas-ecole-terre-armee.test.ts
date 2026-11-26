// Validation sur un cas d'ecole de terre armee : stabilite interne lit par lit, coefficients
// globaux (Rankine, coin de Rankine). Voir docs/validation/cas-ecole-terre-armee.md.
import { describe, expect, it } from 'vitest';
import { profil1g, type Profil1g } from 'sol-ec7';
import { verifierMur, type DonneesMur } from '../src/mur';

const RAD = Math.PI / 180;
// Tous les coefficients partiels a 1 : la comparaison se fait sur les coefficients globaux.
const unitaire = (o: unknown): unknown => Array.isArray(o) ? o.map(unitaire)
  : o && typeof o === 'object'
    ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'valeur' && typeof v === 'number' ? 1 : unitaire(v)]))
    : o;
const Sh = 1.25;
// Reponses du manuel : z (m), longueur totale (m), Lr, Le (m), T par feuillard (kN), SF rupture, SF arrachement.
const manuel = [
  [0.5, 13.5, 4.33, 9.17, 2.76, 43.5, 2.52], [1.5, 13.3, 3.82, 9.48, 8.28, 14.5, 2.6], [2.5, 13.1, 3.31, 9.79, 13.79, 8.7, 2.69],
  [3.5, 12.9, 2.8, 10.1, 19.31, 6.21, 2.77], [4.5, 12.7, 2.29, 10.41, 24.83, 4.83, 2.86], [5.5, 12.5, 1.78, 10.72, 30.34, 3.95, 2.94],
  [6.5, 12.3, 1.27, 11.03, 35.86, 3.35, 3.03], [7.5, 12.1, 0.76, 11.34, 41.38, 2.9, 3.11], [8.5, 11.9, 0.25, 11.65, 46.89, 2.56, 3.2],
];

function donnees(L: number): DonneesMur {
  return {
    generation: '1re', profilNormatif: 'recommande', profil1g: { ...(unitaire(profil1g()) as Profil1g), nom: 'unitaire' },
    risque: 'normal', approche: 'DA1', coefficientsInternes1g: { gRt: 1, gRpo: 1 },
    cc: 'CC2', approche2e: 'a+b', facteurInterne: 'materiaux',
    geometrie: { H: 9, L, D: 0.5, premierLit: 0.5, Sv: 1 },
    remblaiRenforce: { gamma: 17, phiDeg: 36 }, remblaiRetenu: { gamma: 17, phiDeg: 36 },
    fondation: { gamma: 17, drainage: 'draine', phiDeg: 36, c: 0 }, qG: 0, qQ: 0,
    // Feuillards 100 x 5 mm, fy = 240 MPa, Sh = 1,25 m, δ = 2φ/3 : saisis par metre de parement
    // dans la branche a coin de Rankine (Tk = fy A / Sh, Rc = b / Sh, kpo = tan δ / tan φ).
    armature: { type: 'geosynthetique', Tk: (240 * 0.1 * 0.005 * 1000) / Sh, etaGs: 1, gammaRd: 1, Rc: 0.1 / Sh, kpo: Math.tan(24 * RAD) / Math.tan(36 * RAD) },
    cercle: { xc: -2, yc: 14, R: 15 },
  };
}

describe('cas d ecole : mur en terre armee de 9 m, feuillards de longueur variable (13,5 a 11,9 m)', () => {
  it.each(manuel)('lit a z = %s m', (z, L, Lr, Le, T, SfB, Sfp) => {
    // Longueur variable : un calcul par lit avec sa longueur (l'outil a des armatures de longueur uniforme).
    const lit = verifierMur(donnees(L)).interne[0].lits.find((l) => Math.abs(l.z - z) < 1e-9)!;
    expect(lit.La).toBeCloseTo(Lr, 2);
    expect(lit.Le).toBeCloseTo(Le, 2);
    expect(lit.T * Sh).toBeCloseTo(T, 2);
    expect(1 / lit.tauxRupture).toBeCloseTo(SfB, 1);
    expect(1 / lit.tauxArrachement).toBeCloseTo(Sfp, 2);
  });
});
