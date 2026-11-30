/** T-A4b, affichage de la pente : resultats, coupe, note, classeur en valeurs, styles, anglais. */

import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { classeurDeCalcul, constatsAffichage, definirLangue, noteDeCalculHtml, texteVisible, verifierGabaritXlsx } from 'aedificium-ui';
import { lireSaisie, saisieParDefaut, verifierOuvrage, type Calcul, type ResultatOuvrage, type Saisie } from '../../app/src/form';
import { coupePente } from '../../app/src/dessin-pente';
import { blocsPente, classeurPente, notePente, pentesHtml, vuePente } from '../../app/src/pente-app';
import { STYLES_TRACE } from '../../app/src/export';
import { lire } from './_commun';

// Recherches de cercles et de blocs : plusieurs secondes par appel.
const DELAI = 300_000;
const CARTOUCHE = { projet: 'Route', element: 'Pente', date: '2026-11-30' };

const enPente = (fruit: string, s: Partial<Saisie> = {}): Saisie => ({ ...saisieParDefaut(), ouvrage: 'pente', fruit, ...s });

let calcul: Calcul;
let R: ResultatOuvrage;

beforeAll(() => {
  const l = lireSaisie(enPente('30'));
  if (!l.ok) throw new Error(l.message);
  calcul = l.calcul;
  R = verifierOuvrage(calcul);
}, DELAI);

/** La pente calculee (une seule fois, partagee par les tests). */
const pente = () => {
  if (R.ouvrage !== 'pente') throw new Error('pente attendue');
  return R.pente;
};

describe('verification de l ouvrage', () => {
  it(
    'une pente rend le resultat de la pente, avec ses cercles et blocs',
    () => {
      expect(R.ouvrage).toBe('pente');
      expect(pente().cercles.length).toBeGreaterThan(0);
      expect(pente().blocs.length).toBe(pente().cercles.length);
    },
    DELAI,
  );

  it('mur par defaut : verifierOuvrage rend le resultat du mur, inchange', () => {
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    const m = verifierOuvrage(l.calcul);
    expect(m.ouvrage).toBe('mur');
    if (m.ouvrage === 'mur') expect(m.mur.stabilite.length).toBeGreaterThan(0);
  });

  it(
    'Morgenstern-Price, f demi-sinus : le noyau calcule cercles et blocs, sans NaN',
    () => {
      const l = lireSaisie(enPente('30', { methode: 'mp-demi-sinus' }));
      if (!l.ok) throw new Error(l.message);
      expect(l.calcul.methode).toBe('mp-demi-sinus');
      const m = verifierOuvrage(l.calcul);
      if (m.ouvrage !== 'pente') throw new Error('pente attendue');
      expect(m.pente.cercles.every((c) => Number.isFinite(c.F) && c.F > 0)).toBe(true);
      expect(m.pente.blocs.every((b) => Number.isFinite(b.F) && b.F > 0)).toBe(true);
    },
    DELAI,
  );
});

describe('resultats a l ecran', () => {
  it('une carte par combinaison, le verdict, le tableau des lits, sans NaN', () => {
    const html = pentesHtml(pente(), 'bishop');
    expect(html).not.toMatch(/NaN|Infinity|undefined/);
    expect(html).toContain('Cercle critique');
    expect(html).toContain('Bloc critique');
    expect(html).toContain('Cote h (m)');
    expect(html).toContain('T mobilisé (kN/m)');
    // une ligne d'en-tete, puis une ligne par lit
    expect((html.match(/<tr>/g) ?? []).length).toBe(pente().lits.length + 1);
    expect(html).toContain('Bishop simplifié pour les cercles');
  });

  it('la combinaison gouvernante est une des combinaisons du noyau', () => {
    expect(pente().cercles.map((c) => c.nom)).toContain(vuePente(pente()));
  });
});

describe('coupe', () => {
  it('talus, lits, cercle et bloc critiques, sans NaN', () => {
    const svg = coupePente(calcul, pente(), vuePente(pente()));
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    expect(svg).toContain('class="bloc-critique"');
    expect(svg).toContain('class="cercle"');
    expect((svg.match(/class="lit"/g) ?? []).length).toBe(pente().lits.length);
  });

  it('une vue inconnue est refusee', () => {
    expect(() => coupePente(calcul, pente(), 'inconnue')).toThrow(/vue inconnue/);
  });

  it('styles : bloc critique sans remplissage, dans l export et dans la feuille', () => {
    expect(STYLES_TRACE).toMatch(/svg \.bloc-critique \{ fill: none;/);
    expect(lire('../../app/src/style.css')).toMatch(/svg \.bloc-critique \{ fill: none;/);
  });
});

describe('note, lignes du CSV et classeur', () => {
  it('note : methode, hypothese de stabilite generale, tableau des lits, verifications par combinaison', () => {
    const note = notePente(calcul, pente(), CARTOUCHE);
    const html = noteDeCalculHtml(note, STYLES_TRACE);
    expect(html).toContain('Seule la stabilité générale est vérifiée');
    expect(html).toContain('Spencer pour les blocs');
    expect(html).toContain('Cote h (m)');
    expect(note.verifications.length).toBe(pente().cercles.length * 2);
    expect(html).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('CSV : entrees puis resultats, sans NaN', () => {
    const blocs = blocsPente(calcul, pente());
    expect(blocs.length).toBe(2);
    expect(JSON.stringify(blocs)).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('classeur en valeurs : F du premier cercle et tensions des lits, gabarit respecte', () => {
    const c = classeurPente(calcul, pente(), { ...CARTOUCHE, titre: 't' });
    const f = c.calcul.flatMap((g) => g.lignes).find((l) => l.nom === 'pente_F_c1');
    expect(f?.valeur).toBe(pente().cercles[0].F);
    expect(c.calcul.flatMap((g) => g.lignes).filter((l) => l.nom?.startsWith('pente_T_')).length).toBe(pente().lits.length);
    expect(c.calcul.flatMap((g) => g.lignes).every((l) => l.formule === undefined)).toBe(true);
    expect(verifierGabaritXlsx(classeurDeCalcul(c))).toEqual([]);
  });
});

describe('anglais', () => {
  beforeEach(() => definirLangue('en'));
  afterEach(() => definirLangue('fr'));
  const controler = (nom: string, html: string): string[] => constatsAffichage(texteVisible(html), { langue: 'en' }).map((c) => `${nom} : ${c}`);

  it('resultats, note et coupe : aucun reste de francais', () => {
    const constats = [
      ...controler('resultats', pentesHtml(pente(), 'bishop')),
      ...controler('note', noteDeCalculHtml(notePente(calcul, pente(), { ...CARTOUCHE, projet: 'Road' }), STYLES_TRACE)),
      ...controler('coupe', coupePente(calcul, pente(), vuePente(pente()))),
    ];
    expect(constats).toEqual([]);
  });
});
