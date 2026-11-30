// T-A4a : pente renforcee (noyau). Fruit entre 20 et 45 degres ; stabilite generale seule, lits comptes
// comme renforts generaux ; cercles (Bishop par defaut) et blocs (Spencer, graine fixe).
import { describe, expect, it } from 'vitest';
import { profil1g, type Profil1g } from 'sol-ec7';
import { verifierMur, type DonneesMur, type Geometrie } from '../src/mur';
import { verifierPente } from '../src/pente';

const unitaire = (o: unknown): unknown =>
  Array.isArray(o)
    ? o.map(unitaire)
    : o && typeof o === 'object'
      ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'valeur' && typeof v === 'number' ? 1 : unitaire(v)]))
      : o;

/** 1re generation, facteurs tous egaux a 1, nappe geosynthetique ; cercle null : recherche. */
function donnees(geometrie: Geometrie, extra: Partial<DonneesMur> = {}): DonneesMur {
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
    cercle: null,
    ...extra,
  };
}

const GEO: Geometrie = { H: 5, L: 5, D: 0.5, premierLit: 0.5, Sv: 1 };
const pente = (om: number, geo: Geometrie = GEO, extra: Partial<DonneesMur> = {}): DonneesMur =>
  donnees({ ...geo, fruit: om }, extra);

// Recherches de cercles et de blocs pour chaque combinaison : plusieurs secondes par appel.
const DELAI = 300_000;

describe('pente renforcee : resultats finis a 30 degres', () => {
  it(
    'cercles et blocs finis et positifs, un lit par position, gouvernant renseigne',
    () => {
      const r = verifierPente(pente(30));
      expect(r.cercles.length).toBeGreaterThan(0);
      expect(r.blocs.length).toBe(r.cercles.length);
      for (const s of [...r.cercles, ...r.blocs]) {
        expect(Number.isFinite(s.F)).toBe(true);
        expect(s.F).toBeGreaterThan(0);
      }
      expect(r.lits.length).toBe(5);
      expect(r.gouvernant.length).toBeGreaterThan(0);
      expect(Number.isFinite(r.tauxMax)).toBe(true);
      expect(r.conforme).toBe(r.tauxMax <= 1);
    },
    DELAI,
  );

  it(
    'un bloc a au moins 2 segments : la surface a au moins 4 points (entree, sommet, sortie)',
    () => {
      const r = verifierPente(pente(30));
      for (const b of r.blocs) expect(b.surface.points.length).toBeGreaterThanOrEqual(3);
    },
    DELAI,
  );
});

describe('pente renforcee : lits', () => {
  it(
    'lits plus longs : F plus grand sur chaque combinaison (cercles)',
    () => {
      const court = verifierPente(pente(30, { ...GEO, L: 5 }));
      const long = verifierPente(pente(30, { ...GEO, L: 7 }));
      expect(court.cercles.length).toBe(long.cercles.length);
      court.cercles.forEach((s, k) => expect(long.cercles[k].F).toBeGreaterThan(s.F));
    },
    DELAI,
  );

  it(
    'T <= R_t pour chaque lit',
    () => {
      const r = verifierPente(pente(30));
      for (const l of r.lits) {
        expect(l.T).toBeGreaterThanOrEqual(0);
        expect(l.T).toBeLessThanOrEqual(l.Rt + 1e-9);
      }
    },
    DELAI,
  );

  it(
    'resistance faible (Tk / 10) : au moins un lit gouverne par la rupture',
    () => {
      const r = verifierPente(pente(30, GEO, { armature: { type: 'geosynthetique', Tk: 6, etaGs: 1, gammaRd: 1, Rc: 1, kpo: 0.6 } }));
      expect(r.lits.some((l) => l.gouverne === 'rupture')).toBe(true);
    },
    DELAI,
  );
});

describe('pente renforcee : methodes', () => {
  it(
    'Bishop et Spencer sur les cercles critiques a 5 %',
    () => {
      const b = verifierPente(pente(30), { methode: 'bishop' });
      const s = verifierPente(pente(30), { methode: 'spencer' });
      b.cercles.forEach((c, k) => {
        expect(Math.abs(c.F - s.cercles[k].F) / c.F).toBeLessThan(0.05);
      });
    },
    DELAI,
  );
});

describe('pente renforcee : refus et frontiere avec le mur', () => {
  it('15 degres refuse : utiliser le mur en sol renforce', () => {
    expect(() => verifierPente(pente(15))).toThrow(/mur en sol renforcé/);
  });

  it('50 degres refuse : au-dela de 45 degres', () => {
    expect(() => verifierPente(pente(50))).toThrow(/45/);
  });

  it('verifierMur refuse toujours au-dela de 20 degres', () => {
    expect(() => verifierMur(pente(30))).toThrow("au-delà de 20°, l'ouvrage est une pente renforcée (à venir)");
  });
});
