/** T-A3 : parement incline dans l'application (saisie, format, dessin, entrees, note, classeur, anglais). */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  classeurDeCalcul,
  constatsAffichage,
  definirLangue,
  ecartsDeConcordance,
  noteDeCalculHtml,
  notationHtml,
  texteVisible,
  verifierGabaritXlsx,
} from 'aedificium-ui';
import { lireSaisie, relire, saisieParDefaut, serialiser, type Saisie } from '../../app/src/form';
import { coupe } from '../../app/src/dessin';
import { classeurDuCalcul } from '../../app/src/excel';
import { STYLES_TRACE } from '../../app/src/export';
import { noteDuCalcul } from '../../app/src/note';
import { blocEntrees, messageDErreur } from '../../app/src/vue';
import { classeurMur } from '../../src/formules';
import { calculer, geosynthetique, lire, premiere } from './_commun';

const avecFruit = (omega = '10', s: Partial<Saisie> = {}): Saisie => ({ ...saisieParDefaut(), fruit: omega, ...s });
const TALUS: Saisie['crete'] = [
  { x: '0', y: '0' },
  { x: '4', y: '1,5' },
  { x: '14', y: '1,5' },
];
const CARTOUCHE = { titre: 't', projet: '', element: '', date: '2026-11-30' };
const NOTE = { projet: '', element: '', date: '2026-11-30' };

describe('saisie', () => {
  it('sans fruit : champ vide par defaut, aucune cle fruit dans la geometrie, memes resultats que fruit 0', () => {
    expect(saisieParDefaut().fruit).toBe('');
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    expect('fruit' in l.calcul.donnees.geometrie).toBe(false);
    const a = calculer(saisieParDefaut()).r;
    expect(a.fruit).toBeUndefined();
    const b = calculer(avecFruit('0')).r;
    expect(b.fruit).toBeUndefined();
    expect(b.interne).toEqual(a.interne);
    expect(b.externe).toEqual(a.externe);
    expect(b.stabilite.map((s) => s.F)).toEqual(a.stabilite.map((s) => s.F));
  });

  it('fruit saisi : virgule decimale lue, valeur transmise au noyau, fruit dans le resultat', () => {
    const l = lireSaisie(avecFruit('7,5'));
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.geometrie.fruit).toBe(7.5);
    const r = calculer(avecFruit('7,5')).r;
    expect(r.fruit?.omegaDeg).toBe(7.5);
    expect(r.fruit?.xTete).toBeCloseTo(6 * Math.tan((7.5 * Math.PI) / 180), 9);
  });

  it('refus lisibles : nombre illisible, au-dela de 20 degres', () => {
    const l = lireSaisie(avecFruit('abc'));
    expect(l.ok).toBe(false);
    if (!l.ok) expect(l.message).toContain('fruit du parement');
    expect(() => calculer(avecFruit('21'))).toThrow("au-delà de 20°, l'ouvrage est une pente renforcée (à venir)");
    expect(() => calculer(avecFruit('-2'))).toThrow(/fruit/);
  });

  it('fruit et crete ensemble : le calcul aboutit', () => {
    const { r } = calculer(avecFruit('10', { crete: TALUS }));
    expect(r.crete).toBeDefined();
    expect(r.fruit).toBeDefined();
    expect(Number.isFinite(r.gouvernant.taux)).toBe(true);
  });
});

describe('format de sauvegarde', () => {
  it('aller-retour avec fruit', () => {
    const s = avecFruit('12', { crete: TALUS });
    expect(relire(serialiser(s))).toEqual(s);
  });

  it('ancien fichier (sans fruit) relu : champ vide, meme saisie que par defaut', () => {
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.fruit;
    expect(relire(JSON.stringify(ancien))).toEqual(saisieParDefaut());
  });

  it('valeur non textuelle ignoree', () => {
    expect(relire(JSON.stringify({ format: 'sol-renforce/1', fruit: 12 })).fruit).toBe('');
  });
});

describe('dessin', () => {
  const parement = (svg: string): { x1: number; y1: number; x2: number; y2: number } => {
    const m = /<line class="parement" x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"\/>/.exec(svg);
    if (m === null) throw new Error('parement absent');
    return { x1: Number(m[1]), y1: Number(m[2]), x2: Number(m[3]), y2: Number(m[4]) };
  };
  const svgDe = (s: Saisie): string => {
    const { calcul, r } = calculer(s);
    return coupe(calcul, r, r.stabilite[0].nom, { cotes: true, tractions: true });
  };

  it('sans fruit ou fruit 0 : le meme dessin, parement vertical', () => {
    const a = svgDe(saisieParDefaut());
    expect(svgDe(avecFruit('0'))).toBe(a);
    const p = parement(a);
    expect(p.x1).toBe(p.x2);
  });

  it('parement incline vers le remblai, lits partant du parement, sans NaN', () => {
    const svg = svgDe(avecFruit('15'));
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    const p = parement(svg);
    expect(p.x2).toBeGreaterThan(p.x1 + 5);
    expect(p.y2).toBeLessThan(p.y1);
    // tous les lits partent a droite du pied du parement
    const lits = [...svg.matchAll(/<line class="lit" x1="([-\d.]+)"/g)].map((m) => Number(m[1]));
    expect(lits.length).toBeGreaterThan(3);
    for (const x of lits) expect(x).toBeGreaterThan(p.x1);
    // le plus haut part plus loin que le plus bas
    expect(lits[lits.length - 1]).toBeGreaterThan(lits[0]);
  });

  it('avec une crete : sans NaN', () => {
    expect(svgDe(avecFruit('10', { crete: TALUS }))).not.toMatch(/NaN|Infinity|undefined/);
  });
});

describe('entrees, note, classeur', () => {
  it('entrees : le fruit est une ligne de la geometrie, absente sans fruit', () => {
    const { calcul } = calculer(avecFruit('10'));
    const lignes = blocEntrees(calcul).lignes.map((l) => `${l.libelle} ${l.valeur}`).join('\n');
    expect(lignes).toContain('Fruit du parement');
    expect(lignes).toContain('10 °');
    const sans = blocEntrees(calculer(saisieParDefaut()).calcul).lignes.map((l) => l.libelle).join('\n');
    expect(sans).not.toContain('Fruit du parement');
  });

  it('note : hypothese du parement incline, Coulomb, dos vertical', () => {
    const { calcul, r } = calculer(avecFruit('10'));
    const note = noteDeCalculHtml(noteDuCalcul(calcul, r, NOTE), STYLES_TRACE);
    expect(note).toContain('Parement incliné');
    expect(note).toContain('Coulomb');
    expect(note).toContain('dos vertical');
  });

  it('sans fruit : la note ne parle pas du parement incline', () => {
    const { calcul, r } = calculer(saisieParDefaut());
    const note = noteDeCalculHtml(noteDuCalcul(calcul, r, NOTE), STYLES_TRACE);
    expect(note).not.toContain('Parement incliné');
  });

  const CAS: [string, Saisie][] = [
    ['2e', avecFruit('10')],
    ['2e, crete', avecFruit('10', { crete: TALUS })],
    ['1re geosynthetique', premiere({ armature: 'geosynthetique', fruit: '8' })],
    ['2e, tableau des lits', avecFruit('10', { lits: [{ h: '1', L: '4' }, { h: '3', L: '5' }] })],
    ['2e geosynthetique, 20 degres', geosynthetique({ fruit: '20' })],
  ];
  it.each(CAS)('classeur : formules concordantes, gabarit respecte, largeur en pied : %s', (_nom, s) => {
    const { calcul, r } = calculer(s);
    const c = classeurMur(calcul.donnees, r, { ...CARTOUCHE, outil: 'sol-renforce', version: '0', norme: 'n' }, r.global);
    expect(ecartsDeConcordance(c)).toEqual([]);
    expect(verifierGabaritXlsx(classeurDeCalcul(c))).toEqual([]);
    const donnees = c.donnees.flatMap((g) => g.lignes);
    expect(donnees.find((l) => l.nom === 'omega_f')?.valeur).toBe(r.fruit?.omegaDeg);
    expect(donnees.find((l) => l.nom === 'B_base')?.valeur).toBeCloseTo(r.fruit?.B ?? Number.NaN, 9);
    const ka = c.calcul.flatMap((g) => g.lignes).find((l) => l.nom === 'Ka_i1');
    expect(ka?.valeur).toBeCloseTo(r.interne[0].Ka, 9);
    expect(ka?.formule).toBeUndefined();
  });

  it('sans fruit : aucune donnee de fruit dans le classeur', () => {
    const { calcul, r } = calculer(saisieParDefaut());
    const c = classeurDuCalcul(calcul, r, CARTOUCHE);
    const noms = c.donnees.flatMap((g) => g.lignes.map((l) => l.nom ?? ''));
    expect(noms).not.toContain('omega_f');
    expect(noms).not.toContain('B_base');
  });
});

describe('page', () => {
  it('un champ fruit dans les deux pages, avant le tableau des lits', () => {
    for (const f of ['../../app/index.html', '../../app/en/index.html']) {
      const page = lire(f);
      expect(page).toContain('data-champ="fruit"');
      expect(page.indexOf('data-champ="fruit"')).toBeLessThan(page.indexOf('data-role="lits-saisis"'));
    }
  });
});

describe('anglais', () => {
  beforeEach(() => definirLangue('en'));
  afterEach(() => definirLangue('fr'));
  const controler = (nom: string, html: string): string[] => constatsAffichage(texteVisible(html), { langue: 'en' }).map((c) => `${nom} : ${c}`);

  it('note, classeur, entrees, messages, page : aucun reste de francais', () => {
    const { calcul, r } = calculer(avecFruit('10', { crete: TALUS }));
    const constats = [
      ...controler('note', noteDeCalculHtml(noteDuCalcul(calcul, r, { ...NOTE, projet: 'Road' }), STYLES_TRACE)),
      ...controler('entrees', notationHtml(blocEntrees(calcul).lignes.map((l) => `${l.libelle} ${l.valeur}`).join(' ; '))),
    ];
    const c = classeurDuCalcul(calcul, r, { ...CARTOUCHE, element: 'x' });
    for (const g of [...c.donnees, ...c.calcul]) constats.push(...controler(`classeur ${g.titre}`, g.lignes.map((l) => l.grandeur).join(' ; ')));
    const refus = [
      () => calculer(avecFruit('21')),
      () => calculer(avecFruit('-3')),
      () => calculer(avecFruit('20', { L: '1' })),
      () => {
        const l = lireSaisie(avecFruit('abc'));
        if (!l.ok) throw new Error(l.message);
      },
    ].map((f) => {
      try {
        f();
      } catch (e) {
        return messageDErreur(e);
      }
      throw new Error('refus attendu');
    });
    for (const m of refus) constats.push(...controler(m, notationHtml(m)));
    expect(constats).toEqual([]);
    expect(refus[0]).toContain('beyond 20°');
    expect(refus[3]).toContain('facing batter');
    expect(noteDeCalculHtml(noteDuCalcul(calcul, r, NOTE), STYLES_TRACE)).toContain('Facing inclined by');
  });

  it('page anglaise : pas de francais dans le libelle du fruit', () => {
    const en = lire('../../app/en/index.html');
    const i = en.indexOf('data-champ="fruit"');
    expect(controler('page', en.slice(en.lastIndexOf('<label>', i), i))).toEqual([]);
  });
});
