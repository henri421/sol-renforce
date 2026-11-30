// T-A3 : parement incline (noyau). Fruit 0 explicite = ancien calcul ; K_a de Coulomb (dos incline, delta = 0)
// ecrit ici ; abscisse du parement, largeur et poids du massif calcules a la main ; refus au-dela de 20 degres.
import { describe, expect, it } from 'vitest';
import { profil1g, type Profil1g } from 'sol-ec7';
import { abscisseParement, largeurMassif, poussees, verifierMur, type DonneesMur, type Geometrie } from '../src/mur';

const RAD = Math.PI / 180;
const unitaire = (o: unknown): unknown =>
  Array.isArray(o)
    ? o.map(unitaire)
    : o && typeof o === 'object'
      ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'valeur' && typeof v === 'number' ? 1 : unitaire(v)]))
      : o;

/** 1re generation, facteurs tous egaux a 1, nappe geosynthetique (K = K_a). */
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

/** Coulomb ecrit ici : phi, delta = 0, beta = 0, parement penche de omega vers le remblai (t = -omega). */
function coulomb(phi: number, omega: number): number {
  const t = -omega;
  const r = Math.sqrt((Math.sin(phi) * Math.sin(phi)) / (Math.cos(t) * Math.cos(t)));
  return Math.cos(phi - t) ** 2 / (Math.cos(t) ** 2 * Math.cos(t) * (1 + r) ** 2);
}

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

describe('fruit 0 explicite', () => {
  const cas: [string, Geometrie, Partial<DonneesMur>][] = [
    ['simple', GEO, {}],
    ['surcharges', GEO, { qG: 5, qQ: 10 }],
    ['talus', { ...GEO, crete: [{ x: 0, y: 0 }, { x: 4, y: 1.5 }, { x: 14, y: 1.5 }] }, { qG: 5, qQ: 10, cercle: null }],
    ['tableau des lits', { ...GEO, lits: [{ h: 1, L: 4 }, { h: 3, L: 5 }] }, { qQ: 10 }],
    ['longueur variable', { ...GEO, Lcrete: 6 }, {}],
    ['2e generation', GEO, { generation: '2e', qG: 5, qQ: 10 }],
  ];
  it.each(cas)('memes nombres que l ancien calcul (1e-9) : %s', (_nom, geo, extra) => {
    const a = JSON.parse(JSON.stringify(verifierMur(nappe(geo, extra))));
    const b = JSON.parse(JSON.stringify(verifierMur(nappe({ ...geo, fruit: 0 }, extra))));
    expect(b.fruit).toBeUndefined();
    proche(b, a);
  });
});

describe('abscisse du parement et largeur du massif', () => {
  const t = Math.tan(10 * RAD);
  it('le parement est a h tan(omega) ; la largeur compte depuis le premier lit', () => {
    const g: Geometrie = { ...GEO, fruit: 10 };
    expect(abscisseParement(g, 0)).toBe(0);
    expect(abscisseParement(g, 3)).toBeCloseTo(3 * t, 12);
    expect(abscisseParement({ ...GEO }, 3)).toBe(0);
    // dos vertical au bout du lit le plus bas : h_bas tan(omega) + L
    expect(largeurMassif(g)).toBeCloseTo(0.5 * t + 5, 12);
    expect(largeurMassif({ ...g, lits: [{ h: 1, L: 4 }, { h: 3, L: 5 }] })).toBeCloseTo(1 * t + 4, 12);
    expect(largeurMassif(GEO)).toBe(5);
  });
});

describe('interne : K_a de Coulomb', () => {
  it.each([5, 10, 20])('omega = %d degres, a 1e-9', (om) => {
    const r = verifierMur(nappe({ ...GEO, fruit: om }));
    const attendu = coulomb(36 * RAD, om * RAD);
    expect(Math.abs(r.interne[0].Ka - attendu)).toBeLessThan(1e-9);
    const lit = r.interne[0].lits[4];
    expect(lit.K).toBeCloseTo(attendu, 9);
    expect(lit.T).toBeCloseTo(attendu * lit.sigmaV * lit.Sv, 9);
    expect(r.interne[0].Ka).toBeLessThan(verifierMur(nappe(GEO)).interne[0].Ka);
  });

  it('les efforts baissent avec le fruit, sigma_v et longueurs d ancrage inchangees (sans crete)', () => {
    const a = verifierMur(nappe(GEO)).interne[0].lits;
    const b = verifierMur(nappe({ ...GEO, fruit: 10 })).interne[0].lits;
    b.forEach((l, k) => {
      expect(l.T).toBeLessThan(a[k].T);
      expect(l.sigmaV).toBeCloseTo(a[k].sigmaV, 12);
      expect(l.La).toBeCloseTo(a[k].La, 12);
      expect(l.L).toBe(a[k].L);
    });
  });
});

describe('externe : dos vertical, poids et bras avec la geometrie inclinee', () => {
  const om = 10;
  const t = Math.tan(om * RAD);
  const H = 5;
  const B = 0.5 * t + 5;
  const Lc = B - H * t;
  const qG = 5;
  const qQ = 10;
  const d = nappe({ ...GEO, fruit: om }, { qG, qQ });
  const Wsol = 17 * (H * B - (H * H * t) / 2);
  const Wb = Wsol + qG * Lc;
  const xb = (17 * ((H * B * B) / 2 - (H ** 3 * t * t) / 6) + qG * Lc * (H * t + Lc / 2)) / Wb;

  it('poids du massif et glissement', () => {
    const r = verifierMur(d);
    expect(r.externe[0].glissement.detail.Vd).toBeCloseTo(Wb, 8);
    // poussee du retenu : dos vertical de hauteur H, inchangee par le fruit
    const p = poussees(d, 1);
    const p0 = poussees(nappe(GEO, { qG, qQ }), 1);
    expect(p.PG1).toBeCloseTo(p0.PG1, 12);
    expect(p.PQ).toBeCloseTo(p0.PQ, 12);
  });

  it('moment stabilisant autour du pied', () => {
    const r = verifierMur(d);
    expect(r.renversement.Mstb).toBeCloseTo(Wb * xb, 7);
  });

  it('excentricite : charge verticale decentree par le fruit, surcharge variable sur la largeur en crete', () => {
    const r = verifierMur(d);
    const p = poussees(d, 1);
    const Md = p.PG1 * p.brasG1 + p.PG2 * p.brasG2 + p.PQ * p.brasQ;
    const Vp = Wb + qQ * Lc;
    const Mvc = Wb * (xb - B / 2) + qQ * Lc * (H * t + Lc / 2 - B / 2);
    const e = Math.abs((Md - Mvc) / Vp);
    expect(r.externe[0].portance.detail.e).toBeCloseTo(e, 9);
    expect(r.externe[0].portance.detail.Bp).toBeCloseTo(B - 2 * e, 9);
    expect(r.fruit).toBeDefined();
    expect(r.fruit?.B).toBeCloseTo(B, 12);
  });
});

describe('crete et fruit ensemble', () => {
  const om = 10;
  const t = Math.tan(om * RAD);
  const beta = 20 * RAD;
  const crete = [{ x: 0, y: 0 }, { x: 300, y: 300 * Math.tan(beta) }];
  const d = nappe({ ...GEO, fruit: om, crete }, { cercle: null });
  const B = 0.5 * t + 5;
  const Lc = B - 5 * t;

  it('poussee de Coulomb sur le dos vertical, crete comptee depuis la tete du parement', () => {
    const phi = 30 * RAD;
    const Ka = Math.cos(phi) ** 2 / (1 + Math.sqrt((Math.sin(phi) * Math.sin(phi - beta)) / Math.cos(beta))) ** 2;
    const Hd = 5 + Lc * Math.tan(beta);
    const attendu = 0.5 * Ka * 17 * Hd * Hd;
    const p = poussees(d, 1);
    expect(Math.abs(p.PG1 - attendu) / attendu).toBeLessThan(0.005);
  });

  it('sigma_v : remblai au-dessus du lit jusqu au maximum de la crete sur la longueur du lit', () => {
    const r = verifierMur(d);
    const lit = r.interne[0].lits[4]; // h = 4,5
    // le lit part du parement a h tan(omega) : il s'arrete a L - (H - h) tan(omega) de la tete
    const x = 5 - 0.5 * t;
    expect(lit.sigmaV).toBeCloseTo(17 * (0.5 + x * Math.tan(beta)), 6);
  });

  it('tous les resultats sont finis, remblai au-dessus du massif pris sur la largeur en crete', () => {
    const r = verifierMur(d);
    expect(r.crete).toBeDefined();
    expect(r.crete?.Wc).toBeCloseTo(17 * ((Lc * Lc * Math.tan(beta)) / 2), 6);
    expect(Number.isFinite(r.interne[0].tauxMax) && Number.isFinite(r.gouvernant.taux)).toBe(true);
    for (const s of r.stabilite) expect(Number.isFinite(s.F)).toBe(true);
  });
});

describe('stabilite generale avec fruit', () => {
  it('cercle impose et recherche : F fini, profil et renforts suivent le parement', () => {
    const r = verifierMur(nappe({ ...GEO, fruit: 12 }));
    for (const s of r.stabilite) {
      expect(Number.isFinite(s.F)).toBe(true);
      expect(s.F).toBeGreaterThan(0);
    }
    const rc = verifierMur(nappe({ ...GEO, fruit: 12 }, { cercle: null }));
    for (const s of rc.stabilite) expect(Number.isFinite(s.F)).toBe(true);
  });
});

describe('refus', () => {
  it('20 degres accepte, 21 refuse avec le message de la pente renforcee', () => {
    expect(() => verifierMur(nappe({ ...GEO, fruit: 20 }))).not.toThrow();
    expect(() => verifierMur(nappe({ ...GEO, fruit: 21 }))).toThrow("au-delà de 20°, l'ouvrage est une pente renforcée (à venir)");
  });

  it('fruit negatif ou illisible refuse', () => {
    expect(() => verifierMur(nappe({ ...GEO, fruit: -1 }))).toThrow(/fruit/);
    expect(() => verifierMur(nappe({ ...GEO, fruit: Number.NaN }))).toThrow(/fruit/);
  });

  it('dos du massif en arriere de la tete du parement exige', () => {
    expect(() => verifierMur(nappe({ ...GEO, L: 1, fruit: 20 }))).toThrow(/dos du massif/);
  });
});
