/** T-A4b : pente renforcee dans l'application (saisie, methode, format, resultats du noyau). */

import { describe, expect, it } from 'vitest';
import { lireSaisie, relire, saisieParDefaut, serialiser, verifierPenteSaisie, type Saisie } from '../../app/src/form';
import { calculer } from './_commun';

// Recherches de cercles et de blocs : plusieurs secondes par appel.
const DELAI = 300_000;

const enPente = (fruit = '30', s: Partial<Saisie> = {}): Saisie => ({ ...saisieParDefaut(), ouvrage: 'pente', fruit, ...s });

describe('saisie : ouvrage et methode', () => {
  it('par defaut : mur, methode Bishop, resultats du mur inchanges', () => {
    expect(saisieParDefaut().ouvrage).toBe('mur');
    expect(saisieParDefaut().methode).toBe('bishop');
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.ouvrage).toBe('mur');
    expect(l.calcul.methode).toBeUndefined();
    expect(calculer(saisieParDefaut()).r.stabilite.length).toBeGreaterThan(0);
  });

  it('pente : ouvrage et methode lus, fruit saisi en virgule decimale', () => {
    const l = lireSaisie(enPente('32,5', { methode: 'spencer' }));
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.ouvrage).toBe('pente');
    expect(l.calcul.methode).toBe('spencer');
    expect(l.calcul.donnees.geometrie.fruit).toBe(32.5);
  });

  it('pente : fruit hors de ]20 ; 45] refuse par le noyau, avec le message de la pente', () => {
    const l = lireSaisie(enPente('15'));
    if (!l.ok) throw new Error(l.message);
    expect(() => verifierPenteSaisie(l.calcul)).toThrow(/pente renforcée/);
    const h = lireSaisie(enPente('50'));
    if (!h.ok) throw new Error(h.message);
    expect(() => verifierPenteSaisie(h.calcul)).toThrow(/45/);
  });

  it('pente sans fruit : refus lisible du noyau', () => {
    const l = lireSaisie(enPente(''));
    if (!l.ok) throw new Error(l.message);
    expect(() => verifierPenteSaisie(l.calcul)).toThrow(/pente renforcée/);
  });

  it('mur : la verification de pente n appelle pas le noyau de pente', () => {
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    expect(() => verifierPenteSaisie(l.calcul)).toThrow(/mur/);
  });
});

describe('format de sauvegarde : ouvrage et methode', () => {
  it('aller-retour avec pente et methode', () => {
    const s = enPente('30', { methode: 'janbu' });
    expect(relire(serialiser(s))).toEqual(s);
  });

  it('ancien fichier (sans ouvrage ni methode) relu : mur, Bishop, meme saisie', () => {
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.ouvrage;
    delete ancien.methode;
    expect(relire(JSON.stringify(ancien))).toEqual(saisieParDefaut());
  });

  it('choix inconnus ignores', () => {
    const s = relire(JSON.stringify({ format: 'sol-renforce/1', ouvrage: 'x', methode: 'morgenstern' }));
    expect(s.ouvrage).toBe('mur');
    expect(s.methode).toBe('bishop');
    expect(relire(JSON.stringify({ format: 'sol-renforce/1', methode: 'mp-demi-sinus' })).methode).toBe('mp-demi-sinus');
  });
});

describe('resultats de la pente (noyau, fruit 30)', () => {
  it(
    'cercles, blocs finis ; un lit par position ; methode Spencer acceptee',
    () => {
      const l = lireSaisie(enPente('30', { methode: 'spencer' }));
      if (!l.ok) throw new Error(l.message);
      const r = verifierPenteSaisie(l.calcul);
      expect(r.cercles.length).toBeGreaterThan(0);
      for (const s of [...r.cercles, ...r.blocs]) expect(Number.isFinite(s.F)).toBe(true);
      expect(r.lits.length).toBeGreaterThan(0);
      expect(Number.isFinite(r.tauxMax)).toBe(true);
    },
    DELAI,
  );
});
