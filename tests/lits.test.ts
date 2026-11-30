// T-A1 : tableau des lits (noyau). Le tableau prime sur le generateur ; le generateur reproduit
// exactement le calcul d'avant. Attendus de l'exemple irregulier calcules a la main (voir plus bas).
import { describe, expect, it } from 'vitest';
import { profil1g, type Profil1g } from 'sol-ec7';
import {
  largeurMassif,
  litsDepuisGenerateur,
  longueurLit,
  positionsLits,
  verifierMur,
  type DonneesMur,
  type Geometrie,
} from '../src/mur';

const RAD = Math.PI / 180;
const unitaire = (o: unknown): unknown =>
  Array.isArray(o)
    ? o.map(unitaire)
    : o && typeof o === 'object'
      ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'valeur' && typeof v === 'number' ? 1 : unitaire(v)]))
      : o;

const acier = (): DonneesMur['armature'] => ({
  type: 'acier',
  nbParMetre: 4,
  largeur: 50,
  epaisseur: 4,
  fy: 355,
  galvanise: true,
  milieu: 'terrestre',
  dureeVie: 100,
  repartition: 'uniforme',
  KsurKa0: 1.7,
  KsurKaZ0: 1.2,
  z0: 6,
  muPo0: 1.2 + Math.log10(4),
  muPoZ0: Math.tan(36 * RAD),
});

/** Mur de 6 m, 8 lits a 0,375 + 0,75 k, surcharges 5 et 10 kPa, 1re generation. */
function base(g: Partial<Geometrie> = {}, extra: Partial<DonneesMur> = {}): DonneesMur {
  return {
    generation: '1re',
    profilNormatif: 'recommande',
    risque: 'normal',
    approche: 'DA1',
    coefficientsInternes1g: { gRt: 1.1, gRpo: 1.35 },
    cc: 'CC2',
    approche2e: 'a+b',
    facteurInterne: 'materiaux',
    geometrie: { H: 6, L: 4.2, D: 0.5, premierLit: 0.375, Sv: 0.75, ...g },
    remblaiRenforce: { gamma: 19, phiDeg: 36 },
    remblaiRetenu: { gamma: 18, phiDeg: 30 },
    fondation: { gamma: 19, drainage: 'draine', phiDeg: 32, c: 0 },
    qG: 5,
    qQ: 10,
    armature: acier(),
    cercle: { xc: -3, yc: 8, R: 8.6 },
    ...extra,
  };
}

/** Nappe, facteurs tous egaux a 1, sans surcharge : T = Ka·γ·z·S_v, a la main. */
function nappe(geometrie: Geometrie): DonneesMur {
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
    remblaiRetenu: { gamma: 17, phiDeg: 36 },
    fondation: { gamma: 17, drainage: 'draine', phiDeg: 36, c: 0 },
    qG: 0,
    qQ: 0,
    armature: { type: 'geosynthetique', Tk: 60, etaGs: 1, gammaRd: 1, Rc: 1, kpo: 0.6 },
    cercle: { xc: -1, yc: 6, R: 6.5 },
  };
}

const avecTableau = (d: DonneesMur): DonneesMur => ({
  ...d,
  geometrie: { ...d.geometrie, lits: litsDepuisGenerateur(d.geometrie) },
});

describe('litsDepuisGenerateur', () => {
  it('lits uniformes : h = premier lit + k S_v, L partout', () => {
    const lits = litsDepuisGenerateur(base().geometrie);
    expect(lits.map((l) => l.h)).toEqual([0.375, 1.125, 1.875, 2.625, 3.375, 4.125, 4.875, 5.625]);
    expect(lits.every((l) => l.L === 4.2)).toBe(true);
  });

  it('longueur lineaire du lit bas au lit haut', () => {
    const g = base({ L: 4, Lcrete: 6 }).geometrie;
    const lits = litsDepuisGenerateur(g);
    expect(lits[0].L).toBe(4);
    expect(lits[7].L).toBeCloseTo(6, 12);
    for (const l of lits) expect(l.L).toBe(longueurLit(g, l.h));
  });
});

describe('le generateur donne exactement les resultats d avant', () => {
  const cas: [string, DonneesMur][] = [
    ['acier uniforme, 1re', base()],
    ['acier uniforme, 2e', base({}, { generation: '2e' })],
    ['acier L et L_crete croissantes', base({ L: 4, Lcrete: 6 })],
    ['acier, autre espacement', base({ premierLit: 0.5, Sv: 1, L: 4.5 })],
    ['nappe 11,9 m a 13,5 m (cas d ecole)', { ...nappe({ H: 9, L: 11.9, Lcrete: 13.5, D: 0.5, premierLit: 0.5, Sv: 1 }), cercle: { xc: -2, yc: 14, R: 15 } }],
    ['nappe uniforme', nappe({ H: 5, L: 5, D: 0.5, premierLit: 0.4, Sv: 0.8 })],
  ];
  it.each(cas)('%s', (_nom, d) => {
    expect(verifierMur(avecTableau(d))).toEqual(verifierMur(d));
  });

  it('le tableau prime sur le generateur', () => {
    const d = base();
    const t = { ...d, geometrie: { ...d.geometrie, premierLit: 99, Sv: 99, L: 99, lits: litsDepuisGenerateur(d.geometrie) } };
    expect(verifierMur(t)).toEqual(verifierMur(d));
  });
});

// Tableau irregulier : H = 3,5 m ; lits a 0,5 / 0,9 / 1,5 / 2,3 / 2,8 m (espacements 0,4 / 0,6 / 0,8 / 0,5),
// longueurs 5 / 4 / 4 / 6 / 3,5 m.
// Hauteurs d'influence, regle du noyau (premier lit : de la base au milieu avec le suivant ;
// dernier : du milieu avec le precedent a la crete) :
//   lit 1 : (0 ; 0,7)        S_v = 0,70   (milieu 0,5 / 0,9 : 0,7)
//   lit 2 : (0,7 ; 1,2)      S_v = 0,50   (milieu 0,9 / 1,5 : 1,2)
//   lit 3 : (1,2 ; 1,9)      S_v = 0,70   (milieu 1,5 / 2,3 : 1,9)
//   lit 4 : (1,9 ; 2,55)     S_v = 0,65   (milieu 2,3 / 2,8 : 2,55)
//   lit 5 : (2,55 ; 3,5)     S_v = 0,95   (jusqu'a la crete)
// Somme : 3,5 = H.
const IRREGULIER: { h: number; L: number; Sv: number }[] = [
  { h: 0.5, L: 5, Sv: 0.7 },
  { h: 0.9, L: 4, Sv: 0.5 },
  { h: 1.5, L: 4, Sv: 0.7 },
  { h: 2.3, L: 6, Sv: 0.65 },
  { h: 2.8, L: 3.5, Sv: 0.95 },
];
const irregulier = (): DonneesMur =>
  nappe({ H: 3.5, L: 5, D: 0.5, premierLit: 0.5, Sv: 0.4, lits: IRREGULIER.map(({ h, L }) => ({ h, L })) });

describe('tableau irregulier', () => {
  it('hauteurs d influence calculees a la main', () => {
    const lits = positionsLits(irregulier().geometrie);
    expect(lits.map((l) => l.h)).toEqual([0.5, 0.9, 1.5, 2.3, 2.8]);
    lits.forEach((l, k) => {
      expect(l.Sv).toBeCloseTo(IRREGULIER[k].Sv, 12);
      expect(l.z).toBeCloseTo(3.5 - IRREGULIER[k].h, 12);
    });
    expect(lits.reduce((s, l) => s + l.Sv, 0)).toBeCloseTo(3.5, 12);
  });

  it('sigma_v, T, longueur active et d ancrage de chaque lit', () => {
    const r = verifierMur(irregulier());
    const Ka = Math.tan((45 - 18) * RAD) ** 2;
    const lits = r.interne[0].lits;
    expect(lits).toHaveLength(5);
    lits.forEach((l, k) => {
      const { h, L, Sv } = IRREGULIER[k];
      const z = 3.5 - h;
      expect(l.L).toBe(L);
      expect(l.sigmaV).toBeCloseTo(17 * z, 9);
      expect(l.T).toBeCloseTo(Ka * 17 * z * Sv, 9);
      const La = h * Math.tan((45 - 18) * RAD);
      expect(l.La).toBeCloseTo(La, 9);
      expect(l.Le).toBeCloseTo(Math.max(0, L - La), 9);
    });
  });

  it('longueur d ancrage nulle quand L est inferieure a la longueur active', () => {
    const d = irregulier();
    d.geometrie.lits = [...IRREGULIER.slice(0, 4).map(({ h, L }) => ({ h, L })), { h: 2.8, L: 1 }];
    const r = verifierMur(d);
    const dernier = r.interne[0].lits[4];
    expect(dernier.Le).toBe(0);
    expect(r.alertes.some((a) => a.startsWith("Longueur d'ancrage nulle au lit h = 2,80 m"))).toBe(true);
  });

  it('stabilite externe : massif de la largeur du lit le plus bas', () => {
    const r = verifierMur(irregulier());
    const uniforme = verifierMur(nappe({ H: 3.5, L: 5, D: 0.5, premierLit: 0.5, Sv: 0.4 }));
    expect(largeurMassif(irregulier().geometrie)).toBe(5);
    expect(r.externe).toEqual(uniforme.externe);
    expect(r.renversement).toEqual(uniforme.renversement);
  });

  it('un lit plus court que le lit le plus bas : avertissement, non bloquant', () => {
    const r = verifierMur(irregulier());
    expect(r.alertes.some((a) => a.includes('plus court que le lit le plus bas'))).toBe(true);
    // Le lit de 4 m (h = 0,9 m) est signale, pas le plus long.
    expect(r.alertes.filter((a) => a.includes('plus court')).length).toBe(3);
  });

  it('stabilite generale : chaque lit avec sa longueur', () => {
    // Le cercle (centre (-1 ; 6), R = 6,5 m) sort a x = 2,46 / 3,03 / 3,69 / 4,34 / 4,66 m aux cotes
    // des cinq lits : le lit 5 (3,5 m) est trop court pour etre coupe, les quatre autres le sont.
    const r = verifierMur(irregulier());
    expect(r.stabilite[0].resultat.renforts.map((x) => x.y)).toEqual([0.5, 0.9, 1.5, 2.3]);
    const long = irregulier();
    long.geometrie.lits = IRREGULIER.map(({ h }) => ({ h, L: 5 }));
    expect(verifierMur(long).stabilite[0].resultat.renforts.map((x) => x.y)).toEqual([0.5, 0.9, 1.5, 2.3, 2.8]);
  });

  it('lits donnes en desordre : tries', () => {
    const d = irregulier();
    d.geometrie.lits = [...d.geometrie.lits!].reverse();
    expect(verifierMur(d)).toEqual(verifierMur(irregulier()));
  });
});

describe('refus du tableau des lits', () => {
  const avec = (lits: { h: number; L: number }[], H = 3.5): DonneesMur =>
    nappe({ H, L: 5, D: 0.5, premierLit: 0.5, Sv: 0.4, lits });

  it('aucun lit', () => {
    expect(() => verifierMur(avec([]))).toThrow(/tableau des lits est vide/);
  });
  it('cote hors de ]0 ; H[', () => {
    expect(() => verifierMur(avec([{ h: 0, L: 5 }]))).toThrow(/cote du lit 1/);
    expect(() => verifierMur(avec([{ h: 1, L: 5 }, { h: 3.5, L: 5 }]))).toThrow(/cote du lit 2/);
    expect(() => verifierMur(avec([{ h: 4, L: 5 }]))).toThrow(/cote du lit 1/);
    expect(() => verifierMur(avec([{ h: Number.NaN, L: 5 }]))).toThrow(/cote du lit 1/);
  });
  it('longueur nulle ou negative', () => {
    expect(() => verifierMur(avec([{ h: 1, L: 0 }]))).toThrow(/longueur du lit 1/);
    expect(() => verifierMur(avec([{ h: 1, L: 5 }, { h: 2, L: -1 }]))).toThrow(/longueur du lit 2/);
  });
  it('deux lits a moins de 0,05 m', () => {
    expect(() => verifierMur(avec([{ h: 1, L: 5 }, { h: 1.04, L: 5 }]))).toThrow(/moins de 0,05 m/);
    expect(() => verifierMur(avec([{ h: 1, L: 5 }, { h: 1, L: 5 }]))).toThrow(/moins de 0,05 m/);
    expect(() => verifierMur(avec([{ h: 1, L: 5 }, { h: 1.05, L: 5 }]))).not.toThrow();
  });
  it('avec un tableau, premier lit, S_v et L du generateur ne sont plus controles', () => {
    const d = avec([{ h: 1, L: 5 }]);
    d.geometrie.Sv = -1;
    expect(() => verifierMur(d)).not.toThrow();
  });
});
