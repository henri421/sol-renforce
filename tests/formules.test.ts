/**
 * Classeur Excel (fiche 11.3, T5 et T6), mode « valeurs » : chaque formule redonne la valeur du
 * noyau a partir des donnees et des valeurs figees, les valeurs figees sont celles du noyau, le
 * classeur respecte le gabarit commun, en francais comme en anglais.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { classeurDeCalcul, constatsAffichage, definirLangue, ecartsDeConcordance, verifierGabaritXlsx, type CartoucheXlsx, type ClasseurCalcul } from 'aedificium-ui';
import { classeurDuCalcul, fichierExcel } from '../app/src/excel';
import { saisieParDefaut, type Saisie } from '../app/src/form';
import { classeurMur } from '../src/formules';
import { calculer, geosynthetique, premiere, SAISIES } from './app/_commun';

const CARTOUCHE: CartoucheXlsx = {
  titre: 'Mur en sol renforcé',
  projet: 'Essai',
  element: 'Mur M1',
  outil: 'sol-renforce',
  version: '0.3.0 (test)',
  norme: 'EN 1997-3:2025',
  date: '2026-11-29',
};
const INFOS = { titre: 'Mur en sol renforcé', projet: 'Essai', element: 'Mur M1', date: '2026-11-29' };

const defaut = (s: Partial<Saisie> = {}): Saisie => ({ ...saisieParDefaut(), ...s });

/** Cas du noyau en plus de ceux de l'interface : longueurs variables, ancrage nul, portance impossible, methode classique. */
const EXTRA: [string, Saisie][] = [
  ['longueurs variables (10 m en bas, 12 m en crete)', defaut({ L: '10', Lcrete: '12' })],
  ['1re geosynthetique, longueurs variables', premiere({ armature: 'geosynthetique', L: '8', Lcrete: '10' })],
  ['ancrage nul et resultante hors de la base', defaut({ L: '1,5' })],
  ['portance impossible (B\' < 0) avec ancrage', defaut({ L: '3', qQ: '200' })],
  ['portance impossible sur une seule combinaison', defaut({ phiB: '20', gammaB: '22', L: '3' })],
  ['methode classique, 2e', defaut({ methodeClassique: true })],
  ['methode classique, 1re geosynthetique', premiere({ armature: 'geosynthetique', methodeClassique: true })],
  ['methode classique, ancrage nul', defaut({ L: '1,5', methodeClassique: true })],
  ['geosynthetique 2e, cercle impose', geosynthetique({ modeCercle: 'impose' })],
];
const CAS: [string, Saisie][] = [...SAISIES, ...EXTRA];

const calcul = (c: ClasseurCalcul, nom: string) => {
  const l = c.calcul.flatMap((g) => g.lignes).find((x) => x.nom === nom);
  if (l === undefined) throw new Error(`ligne ${nom} absente`);
  return l;
};
const noms = (c: ClasseurCalcul): string[] => [...c.donnees.flatMap((g) => g.lignes.map((l) => l.nom ?? '')), ...c.calcul.flatMap((g) => g.lignes.map((l) => l.nom))];

/** Taux d'une verification, comme le fait le gabarit : resistance nulle ou negative, taux infini. */
const taux = (s: number, r: number): number => (r <= 0 ? Number.POSITIVE_INFINITY : s / r);

describe('concordance du classeur avec le noyau', () => {
  for (const [nom, s] of CAS) {
    it(nom, () => {
      const { calcul: ca, r } = calculer(s);
      const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
      expect(ecartsDeConcordance(c)).toEqual([]);
      expect(verifierGabaritXlsx(classeurDeCalcul(c))).toEqual([]);

      // Les taux des verifications sont ceux du noyau, dans l'ordre de la note.
      const attendus: number[] = [
        ...r.stabilite.map((x) => x.taux),
        ...r.interne.map((i) => i.tauxMax),
        ...r.externe.flatMap((e) => [e.glissement.taux, e.portance.taux]),
        r.renversement.taux,
        ...(r.excentricite === null ? [] : [r.excentricite.taux]),
        ...(r.global ?? []).filter((x) => Number.isFinite(x.F)).map((x) => x.taux),
      ];
      expect(c.verifications).toHaveLength(attendus.length);
      c.verifications.forEach((v, k) => {
        const t = taux(v.valeurSollicitation, v.valeurResistance);
        if (Number.isFinite(attendus[k])) expect(t).toBeCloseTo(attendus[k], 9);
        else expect(t).toBe(Number.POSITIVE_INFINITY);
      });
    });
  }
});

describe('valeurs figees : celles du noyau', () => {
  for (const [nom, s] of CAS) {
    it(nom, () => {
      const { calcul: ca, r } = calculer(s);
      const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
      r.stabilite.forEach((x, k) => {
        expect(calcul(c, `F_s${k + 1}`).valeur).toBe(x.F);
        expect(calcul(c, `xc_s${k + 1}`).valeur).toBe(x.cercle.xc);
        expect(calcul(c, `yc_s${k + 1}`).valeur).toBe(x.cercle.yc);
        expect(calcul(c, `R_s${k + 1}`).valeur).toBe(x.cercle.R);
        expect(calcul(c, `Mmot_s${k + 1}`).valeur).toBe(x.resultat.momentMoteur);
        expect(calcul(c, `gRe_s${k + 1}`).valeur / x.F).toBeCloseTo(x.taux, 12);
      });
      r.interne.forEach((i, k) => {
        const l = i.lits.reduce((m, y) => (y.taux > m.taux ? y : m));
        const sfx = `_i${k + 1}`;
        expect(calcul(c, `T${sfx}`).valeur).toBe(l.T);
        expect(calcul(c, `Rt${sfx}`).valeur).toBe(l.Rt);
        expect(calcul(c, `Rpo${sfx}`).valeur).toBe(l.Rpo);
        expect(calcul(c, `Le${sfx}`).valeur).toBe(l.Le);
        expect(calcul(c, `Ll${sfx}`).valeur).toBe(l.L);
        expect(calcul(c, `sigv${sfx}`).valeur).toBe(l.sigmaV);
        expect(calcul(c, `Ka${sfx}`).valeur).toBe(i.Ka);
      });
      r.externe.forEach((e, k) => {
        const sfx = `_e${k + 1}`;
        expect(calcul(c, `Hd${sfx}`).valeur).toBe(e.glissement.detail.Hd);
        expect(calcul(c, `Rd${sfx}`).valeur).toBe(e.glissement.detail.Rd);
        expect(calcul(c, `Bp${sfx}`).valeur).toBe(e.portance.detail.Bp);
        expect(calcul(c, `ep${sfx}`).valeur).toBe(e.portance.detail.e);
        if (e.portance.detail.Bp > 0) {
          expect(calcul(c, `qEd${sfx}`).valeur).toBe(e.portance.detail.qEd);
          expect(calcul(c, `qRd${sfx}`).valeur).toBe(e.portance.detail.qRd);
        } else {
          expect(noms(c)).not.toContain(`qEd${sfx}`);
        }
      });
      expect(calcul(c, 'Mdst').valeur).toBe(r.renversement.Mdst);
      expect(calcul(c, 'Mstb').valeur).toBe(r.renversement.Mstb);
      if (r.excentricite !== null) {
        expect(calcul(c, 'eG').valeur).toBe(r.excentricite.eG);
        expect(calcul(c, 'eGQ').valeur).toBe(r.excentricite.eGQ);
      }
      for (const x of (r.global ?? []).filter((y) => Number.isFinite(y.F))) expect(calcul(c, `F_${x.nom}`).valeur).toBe(x.F);
    });
  }
});

describe('contenu', () => {
  it('acier, 2e generation : les calculs fermes sont en formules, les resultats iteratifs figes', () => {
    const { calcul: ca, r } = calculer(saisieParDefaut());
    const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
    for (const n of ['A_r', 'K_i1', 'T_i1', 'La_i1', 'Le_i1', 'Rt_i1', 'Rpo_i1', 'Bp_e1', 'qEd_e1', 'eG', 'eGQ', 'F_s1']) expect(calcul(c, n).formule).toBeDefined();
    for (const n of ['xc_s1', 'Mmot_s1', 'gRe_s1', 'sigv_i1', 'Hd_e1', 'Rd_e1', 'qRd_e1', 'Mdst', 'Mstb']) expect(calcul(c, n).formule).toBeUndefined();
    expect(c.donnees.map((g) => g.titre).slice(0, 4)).toEqual(['Géométrie', 'Matériaux', 'Hypothèses', 'Charges']);
    for (const n of ['H', 'L', 'D', 'S_v', 'gamma_R', 'phi_R', 'n_str', 'b_str', 'f_y', 'KKa_0', 'mu_po_z0', 'q_G', 'q_Q', 'gPhi_i1', 'gRt_i1', 'gRpo_i1']) expect(noms(c)).toContain(n);
    expect(c.verifications.map((v) => v.nom)).toContain('Excentricité');
  });
  it('geosynthetique : resistances de la nappe, sans corrosion ni K/K_a', () => {
    const { calcul: ca, r } = calculer(geosynthetique());
    const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
    expect(noms(c)).toEqual(expect.arrayContaining(['T_k', 'eta_gs', 'R_cov', 'k_po', 'Rt_i1']));
    expect(noms(c)).not.toContain('A_r');
    expect(noms(c)).not.toContain('kz_i1');
    expect(calcul(c, 'Rt_i1').formule).toContain('eta_gs*T_k');
  });
  it('1re generation : un groupe de coefficients par combinaison, sans excentricite', () => {
    const { calcul: ca, r } = calculer(premiere());
    const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
    expect(c.donnees.filter((g) => g.titre.startsWith('Coefficients partiels'))).toHaveLength(r.interne.length);
    expect(c.verifications.map((v) => v.nom)).not.toContain('Excentricité');
  });
  it('longueurs variables : la longueur de crete est une donnee, celle du lit une valeur du noyau', () => {
    const { calcul: ca, r } = calculer(defaut({ L: '10', Lcrete: '12' }));
    const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
    expect(noms(c)).toContain('L_crete');
    const l = r.interne[0].lits.reduce((m, y) => (y.taux > m.taux ? y : m));
    expect(calcul(c, 'Ll_i1').valeur).toBe(l.L);
    expect(calcul(c, 'Le_i1').formule).toBe('MAX(0,Ll_i1-La_i1)');
  });
  it('ancrage nul : resistance a l\'arrachement nulle, ecrite, taux infini', () => {
    const { calcul: ca, r } = calculer(defaut({ L: '1,5' }));
    const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
    const v = c.verifications.find((x) => x.nom.startsWith('Rupture et arrachement'));
    expect(v?.valeurResistance).toBe(0);
    expect(calcul(c, 'Rpo_i1').formule).toBeUndefined();
    expect(() => classeurDeCalcul(c)).not.toThrow();
  });
  it('portance impossible : la largeur efficace non positive est la resistance', () => {
    const { calcul: ca, r } = calculer(defaut({ L: '3', qQ: '200' }));
    const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
    const v = c.verifications.filter((x) => x.nom.startsWith('Portance'));
    expect(v.length).toBeGreaterThan(0);
    for (const x of v) {
      expect(x.resistance).toMatch(/^Bp_e/);
      expect(x.valeurResistance).toBeLessThanOrEqual(0);
    }
  });
  it('methode classique : seuils en donnees, facteurs figes, une verification par facteur', () => {
    const { calcul: ca, r } = calculer(defaut({ methodeClassique: true }));
    const c = classeurMur(ca.donnees, r, CARTOUCHE, r.global);
    expect(c.verifications.filter((v) => v.nom.startsWith('Coefficient global'))).toHaveLength(6);
    expect(noms(c)).toEqual(expect.arrayContaining(['Fmin_rupture', 'F_stabilite']));
    expect(calcul(c, 'F_glissement').formule).toBeUndefined();
    const sans = calculer(saisieParDefaut());
    expect(classeurMur(sans.calcul.donnees, sans.r, CARTOUCHE, sans.r.global).verifications.some((v) => v.nom.startsWith('Coefficient global'))).toBe(false);
  });
});

describe('classeur de l\'app', () => {
  afterEach(() => definirLangue('fr'));

  it('nom de fichier et octets', () => {
    const { calcul: ca, r } = calculer(saisieParDefaut());
    const f = fichierExcel(classeurDuCalcul(ca, r, INFOS), r.generation);
    expect(f.nom).toBe('sol-renforce_Mur-M1_2e_2026-11-29.xlsx');
    expect(verifierGabaritXlsx(f.octets)).toEqual([]);
  });

  /** Textes a traduire d'un classeur : groupes, grandeurs, noms des verifications. */
  const libelles = (c: ClasseurCalcul): string[] => [
    ...c.donnees.flatMap((g) => [g.titre, ...g.lignes.map((l) => l.grandeur)]),
    ...c.calcul.flatMap((g) => [g.titre, ...g.lignes.map((l) => l.grandeur)]),
    ...c.verifications.map((v) => v.nom),
  ];
  /** Tous les textes visibles du classeur (sans les symboles ni les noms de cellule). */
  const visibles = (c: ClasseurCalcul): string[] => [
    ...libelles(c),
    ...c.donnees.flatMap((g) => g.lignes.flatMap((l) => [l.source ?? '', typeof l.valeur === 'string' ? l.valeur : ''])),
    ...c.calcul.flatMap((g) => g.lignes.map((l) => l.clause ?? '')),
    ...c.verifications.map((v) => v.clause ?? ''),
  ].filter((t) => t !== '');
  const MEMES_EN_ANGLAIS = new Set(['Protection']);

  const ANGLAIS: [string, Saisie][] = [
    ['2e acier', saisieParDefaut()],
    ['2e geosynthetique, cercle impose', geosynthetique({ modeCercle: 'impose' })],
    ['1re ANB, risque eleve', premiere({ profilNormatif: 'anb2022', risque: 'eleve' })],
    ['2e methode classique, longueurs variables', defaut({ methodeClassique: true, L: '10', Lcrete: '12' })],
    ['ancrage nul, portance impossible', defaut({ L: '1,5', methodeClassique: true })],
  ];
  for (const [nom, s] of ANGLAIS) {
    it(`en anglais : ${nom}`, () => {
      const { calcul: ca, r } = calculer(s);
      const fr = classeurDuCalcul(ca, r, INFOS);
      definirLangue('en');
      const en = classeurDuCalcul(ca, r, INFOS);
      expect(ecartsDeConcordance(en)).toEqual([]);
      expect(verifierGabaritXlsx(classeurDeCalcul(en))).toEqual([]);
      // Meme structure, memes nombres, aucun libelle ni titre resté en francais.
      const lf = libelles(fr);
      const le = libelles(en);
      expect(le).toHaveLength(lf.length);
      lf.forEach((t, k) => {
        const base = (x: string): string => x.split(', ')[0];
        if (!MEMES_EN_ANGLAIS.has(t)) expect(base(le[k]), `« ${t} »`).not.toBe(base(t));
      });
      expect(en.verifications.map((v) => [v.valeurSollicitation, v.valeurResistance])).toEqual(fr.verifications.map((v) => [v.valeurSollicitation, v.valeurResistance]));
      expect(visibles(en).flatMap((t) => constatsAffichage(t, { langue: 'en' }).map((c) => `${t} : ${c}`))).toEqual([]);
    });
  }
});
