// T-A2 : crete quelconque (noyau). Crete horizontale explicite = ancien calcul ; talus plan = Coulomb
// (dos vertical, delta = 0) ecrit ici ; sigma_v sous une berme et poids du remblai au-dessus du massif
// calcules a la main.
import { describe, expect, it } from 'vitest';
import { profil1g, type Profil1g } from 'sol-ec7';
import { poussees, verifierMur, type DonneesMur, type Geometrie } from '../src/mur';

const RAD = Math.PI / 180;
const unitaire = (o: unknown): unknown =>
  Array.isArray(o)
    ? o.map(unitaire)
    : o && typeof o === 'object'
      ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'valeur' && typeof v === 'number' ? 1 : unitaire(v)]))
      : o;

/** Nappe, facteurs tous egaux a 1, sans surcharge. */
function nappe(geometrie: Geometrie, extra: Partial<DonneesMur> = {}): DonneesMur {
  return {
    generation: '1re',
    profilNormatif: 'recommande',
    profil1g: { ...(unitaire(profil1g()) as Profil1g), nom: 'unitaire' },
    risque: 'normal',
    approche: 'DA1',
    coefficientsInternes1g: { gRt: 1, gRpo: 1 },
    cc: 'CC2',
    approche2e: 'a+b',
    facteurInterne: 'materiaux',
    geometrie,
    remblaiRenforce: { gamma: 17, phiDeg: 36 },
    remblaiRetenu: { gamma: 17, phiDeg: 30 },
    fondation: { gamma: 17, drainage: 'draine', phiDeg: 36, c: 0 },
    qG: 0,
    qQ: 0,
    armature: { type: 'geosynthetique', Tk: 60, etaGs: 1, gammaRd: 1, Rc: 1, kpo: 0.6 },
    cercle: { xc: -1, yc: 6, R: 6.5 },
    ...extra,
  };
}

const GEO: Geometrie = { H: 5, L: 5, D: 0.5, premierLit: 0.5, Sv: 1 };

describe('crete horizontale explicite', () => {
  it('memes nombres que l ancien calcul (1e-9)', () => {
    const d = nappe(GEO, { qG: 5, qQ: 10 });
    const e = nappe({ ...GEO, crete: [{ x: 0, y: 0 }, { x: 4, y: 0 }] }, { qG: 5, qQ: 10 });
    const a = JSON.parse(JSON.stringify(verifierMur(d)));
    const b = JSON.parse(JSON.stringify(verifierMur(e)));
    const proche = (u: unknown, v: unknown): void => {
      if (typeof u === 'number' && typeof v === 'number') {
        expect(Math.abs(u - v)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(u)));
      } else if (Array.isArray(u) && Array.isArray(v)) {
        expect(u.length).toBe(v.length);
        u.forEach((x, k) => proche(x, v[k]));
      } else if (u && typeof u === 'object' && v && typeof v === 'object') {
        expect(Object.keys(u)).toEqual(Object.keys(v));
        for (const k of Object.keys(u)) proche((u as Record<string, unknown>)[k], (v as Record<string, unknown>)[k]);
      } else expect(u).toEqual(v);
    };
    proche(b, a);
  });
});

describe('talus plan : poussee de Coulomb, dos vertical, delta = 0', () => {
  it.each([10, 20, 25])('beta = %d degres, a 0,5 %%', (betaDeg) => {
    const beta = betaDeg * RAD;
    const phi = 30 * RAD;
    const L = 5;
    const H = 5;
    const d = nappe({ ...GEO, crete: [{ x: 0, y: 0 }, { x: 300, y: 300 * Math.tan(beta) }] });
    const Ka = Math.cos(phi) ** 2 / (1 + Math.sqrt((Math.sin(phi) * Math.sin(phi - beta)) / Math.cos(beta))) ** 2;
    const Hd = H + L * Math.tan(beta); // hauteur du dos fictif au droit de x = L
    const attendu = 0.5 * Ka * 17 * Hd * Hd;
    const p = poussees(d, 1);
    expect(Math.abs(p.PG1 - attendu) / attendu).toBeLessThan(0.005);
    expect(p.PG2).toBe(0);
    expect(p.PQ).toBe(0);
    // point d'application du triangle : au tiers de la hauteur du dos, a 2 % pres
    expect(Math.abs(p.brasG1 - Hd / 3) / (Hd / 3)).toBeLessThan(0.02);
  });

  it('la poussee d une crete en talus depasse celle de la crete horizontale', () => {
    const plat = poussees(nappe(GEO, { qG: 5 }), 1);
    const talus = poussees(nappe({ ...GEO, crete: [{ x: 0, y: 0 }, { x: 10, y: 5 }, { x: 40, y: 5 }] }, { qG: 5 }), 1);
    expect(talus.PG1).toBeGreaterThan(plat.PG1);
    expect(talus.PG2).toBeGreaterThan(0);
  });
});

// Crete [(0 ; 0), (2 ; 1,5), (20 ; 1,5)]. Lits : h = 1 m, L = 5 m (S_v = 2 m) et h = 3 m, L = 1 m (S_v = 3 m).
// Lit bas : max de y sur [0 ; 5] = 1,5 m ; lit haut : y(1) = 0,75 m (le maximum sur [0 ; 1] est a x = 1).
// sigma_v = 17 (H - h + y) : 17 (4 + 1,5) = 93,5 kPa et 17 (2 + 0,75) = 46,75 kPa. T = Ka sigma_v S_v.
const CERCLE = { xc: -1, yc: 8, R: 8 };
const BERME = [{ x: 0, y: 0 }, { x: 2, y: 1.5 }, { x: 20, y: 1.5 }];
const avecBerme = (): DonneesMur =>
  nappe({ H: 5, L: 5, D: 0.5, premierLit: 1, Sv: 1, lits: [{ h: 1, L: 5 }, { h: 3, L: 1 }], crete: BERME }, { cercle: CERCLE });

describe('sigma_v sous une berme', () => {
  it('lit bas : maximum de la crete sur sa longueur ; lit court : y a la fin du lit', () => {
    const r = verifierMur(avecBerme());
    const Ka = Math.tan((45 - 18) * RAD) ** 2;
    const [l1, l2] = r.interne[0].lits;
    expect(l1.sigmaV).toBeCloseTo(93.5, 9);
    expect(l2.sigmaV).toBeCloseTo(46.75, 9);
    expect(l1.T).toBeCloseTo(Ka * 93.5 * 2, 9);
    expect(l2.T).toBeCloseTo(Ka * 46.75 * 3, 9);
  });

  it('sans crete : sigma_v = gamma z', () => {
    const d = avecBerme();
    const sans = { ...d, geometrie: { ...d.geometrie, crete: undefined } };
    const [l1, l2] = verifierMur(sans).interne[0].lits;
    expect(l1.sigmaV).toBeCloseTo(17 * 4, 9);
    expect(l2.sigmaV).toBeCloseTo(17 * 2, 9);
  });
});

describe('poids du remblai au-dessus du massif', () => {
  // Largeur du massif = 5 m. Aire sous la crete sur [0 ; 5] : 1,5 + 4,5 = 6 m2, poids 102 kN/m ;
  // bras : (2,0 x 1,5 + 3,5 x 4,5) / 6 = 17,75 / 6 m. Poids du massif : 17 x 5 x 5 = 425 kN/m.
  it('entre dans W (glissement) et dans le moment stabilisant', () => {
    const d = nappe({ H: 5, L: 5, D: 0.5, premierLit: 1, Sv: 1, lits: [{ h: 1, L: 5 }, { h: 3, L: 5 }], crete: BERME }, { cercle: CERCLE });
    const r = verifierMur(d);
    expect(r.externe[0].glissement.detail.Vd).toBeCloseTo(425 + 102, 9);
    expect(r.renversement.Mstb).toBeCloseTo(425 * 2.5 + 102 * (17.75 / 6), 9);
  });
});

describe('validation de la crete', () => {
  const avec = (crete: { x: number; y: number }[]): DonneesMur => nappe({ ...GEO, crete });
  it('premier point different de (0 ; 0)', () => {
    expect(() => verifierMur(avec([{ x: 0, y: 1 }, { x: 3, y: 2 }]))).toThrow(/premier point/);
    expect(() => verifierMur(avec([{ x: 1, y: 0 }, { x: 3, y: 2 }]))).toThrow(/premier point/);
  });
  it('abscisses non croissantes', () => {
    expect(() => verifierMur(avec([{ x: 0, y: 0 }, { x: 3, y: 1 }, { x: 3, y: 2 }]))).toThrow(/croissantes/);
  });
  it('cote negative ou illisible', () => {
    expect(() => verifierMur(avec([{ x: 0, y: 0 }, { x: 3, y: -1 }]))).toThrow(/crête/);
    expect(() => verifierMur(avec([{ x: 0, y: 0 }, { x: Number.NaN, y: 1 }]))).toThrow(/crête/);
  });
});
