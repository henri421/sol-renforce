/** T-A1 : tableau des lits dans l'application (saisie, format, dessin, note, classeur, anglais). */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { constatsAffichage, definirLangue, noteDeCalculHtml, notationHtml, texteVisible } from 'aedificium-ui';
import { genererLits, litAjoute, lireSaisie, relire, saisieParDefaut, serialiser, type Saisie } from '../../app/src/form';
import { coupe } from '../../app/src/dessin';
import { classeurDuCalcul } from '../../app/src/excel';
import { STYLES_TRACE } from '../../app/src/export';
import { noteDuCalcul } from '../../app/src/note';
import { blocEntrees, litsHtml, litsSaisisHtml, messageDErreur } from '../../app/src/vue';
import { calculer, lire } from './_commun';

const IRREGULIER: Saisie['lits'] = [
  { h: '0,5', L: '5' },
  { h: '0,9', L: '4' },
  { h: '1,5', L: '4' },
  { h: '2,3', L: '6' },
  { h: '2,8', L: '3,5' },
];
const irregulier = (): Saisie => ({ ...saisieParDefaut(), H: '3,5', lits: IRREGULIER });

describe('generateur et tableau', () => {
  it('sans tableau : la saisie par defaut ne porte pas de champ lits', () => {
    expect('lits' in saisieParDefaut()).toBe(false);
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    expect('lits' in l.calcul.donnees.geometrie).toBe(false);
  });

  it('« Generer depuis l espacement » : les lits du generateur, resultats identiques', () => {
    const s = saisieParDefaut();
    const g = genererLits(s);
    if (!g.ok) throw new Error(g.message);
    expect(g.lits.map((l) => l.h)).toEqual(['0,375', '1,125', '1,875', '2,625', '3,375', '4,125', '4,875', '5,625']);
    expect(g.lits.every((l) => l.L === '5')).toBe(true);
    const a = calculer(s).r;
    const b = calculer({ ...s, lits: g.lits }).r;
    expect(b.interne.map((i) => i.lits)).toEqual(a.interne.map((i) => i.lits));
    expect(b.externe).toEqual(a.externe);
    expect(b.gouvernant).toEqual(a.gouvernant);
  });

  it('generateur : champ illisible refuse, tableau vide traite comme absent', () => {
    const g = genererLits({ ...saisieParDefaut(), Sv: 'abc' });
    expect(g.ok).toBe(false);
    const a = calculer(saisieParDefaut()).r;
    expect(calculer({ ...saisieParDefaut(), lits: [] }).r.interne[0].lits).toEqual(a.interne[0].lits);
  });

  it('ajouter un lit : 0,5 m au-dessus du dernier, meme longueur ; vide au-dela de H', () => {
    expect(litAjoute([{ h: '1', L: '5' }], '6')).toEqual({ h: '1,5', L: '5' });
    expect(litAjoute([{ h: '5,8', L: '5' }], '6')).toEqual({ h: '', L: '5' });
    expect(litAjoute([], '6')).toEqual({ h: '', L: '' });
  });

  it('tableau irregulier : S_v et longueurs de chaque lit', () => {
    const { r } = calculer(irregulier());
    const lits = r.interne[0].lits;
    expect(lits.map((l) => l.h)).toEqual([0.5, 0.9, 1.5, 2.3, 2.8]);
    expect(lits.map((l) => l.L)).toEqual([5, 4, 4, 6, 3.5]);
    [0.7, 0.5, 0.7, 0.65, 0.95].forEach((sv, k) => expect(lits[k].Sv).toBeCloseTo(sv, 12));
    expect(r.alertes.some((a) => a.includes('plus court que le lit le plus bas'))).toBe(true);
  });

  it('refus lisibles : nombre illisible, cote hors du massif, deux lits trop proches', () => {
    const l = lireSaisie({ ...irregulier(), lits: [{ h: '0,5', L: 'x' }] });
    expect(l.ok).toBe(false);
    if (!l.ok) expect(l.message).toContain('longueur du lit 1');
    expect(() => calculer({ ...irregulier(), lits: [{ h: '4', L: '5' }] })).toThrow(/cote du lit 1/);
    expect(() => calculer({ ...irregulier(), lits: [{ h: '1', L: '5' }, { h: '1,02', L: '5' }] })).toThrow(/moins de 0,05 m/);
  });
});

describe('format de sauvegarde', () => {
  it('aller-retour avec tableau', () => {
    const s = irregulier();
    expect(relire(serialiser(s))).toEqual(s);
  });

  it('ancien fichier (sans lits) relu : pas de tableau, meme calcul', () => {
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.lits;
    const s = relire(JSON.stringify(ancien));
    expect(s).toEqual(saisieParDefaut());
    expect('lits' in s).toBe(false);
  });

  it('lignes illisibles du tableau ignorees', () => {
    const s = relire(JSON.stringify({ format: 'sol-renforce/1', lits: [{ h: '1', L: '5' }, { h: 2 }, null, 'x'] }));
    expect(s.lits).toEqual([{ h: '1', L: '5' }]);
    expect('lits' in relire(JSON.stringify({ format: 'sol-renforce/1', lits: 'x' }))).toBe(false);
  });
});

describe('dessin, note, classeur', () => {
  it('dessin sans NaN, un trait de lit par lit', () => {
    const { calcul, r } = calculer(irregulier());
    const svg = coupe(calcul, r, r.stabilite[0].nom, { cotes: true, tractions: true });
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    expect((svg.match(/class="lit"/g) ?? []).length).toBe(5);
    // Le lit de 6 m (h = 2,3 m) est plus long que le lit de 3,5 m (h = 2,8 m).
    const x2 = [...svg.matchAll(/<line class="lit" x1="[^"]*" y1="[^"]*" x2="([^"]*)"/g)].map((m) => Number(m[1]));
    expect(x2).toHaveLength(5);
    expect(x2[3]).toBeGreaterThan(x2[0]);
    expect(x2[4]).toBeLessThan(x2[0]);
  });

  it('entrees et note : une ligne par lit, largeur du massif', () => {
    const { calcul, r } = calculer(irregulier());
    const lignes = blocEntrees(calcul).lignes.map((l) => `${l.libelle} ${l.valeur}`).join('\n');
    expect(lignes).toContain('Lit 1, cote et longueur h = 0,5 m ; L = 5 m');
    expect(lignes).toContain('Lit 5, cote et longueur h = 2,8 m ; L = 3,5 m');
    expect(lignes).toContain('Largeur du massif');
    const note = noteDeCalculHtml(noteDuCalcul(calcul, r, { projet: '', element: '', date: '2026-11-30' }), STYLES_TRACE);
    expect(note).toContain('Tableau des lits saisi');
  });

  it('classeur : une ligne de cote et de longueur par lit, formules sur la largeur du massif', () => {
    const { calcul, r } = calculer(irregulier());
    const c = classeurDuCalcul(calcul, r, { titre: 't', projet: '', element: '', date: '2026-11-30' });
    const geo = c.donnees.find((g) => g.titre === 'Géométrie');
    const noms = geo?.lignes.map((l) => l.nom) ?? [];
    for (let k = 1; k <= 5; k++) expect(noms).toContain(`hlit_${k}`);
    for (let k = 1; k <= 5; k++) expect(noms).toContain(`Llit_${k}`);
    expect(geo?.lignes.find((l) => l.nom === 'L')?.valeur).toBe(5);
    expect(noms).not.toContain('S_v');
  });

  it('tableau de resultats : une ligne par lit', () => {
    const { r } = calculer(irregulier());
    expect((litsHtml(r, r.interne[0].nom).match(/data-lit>/g) ?? []).length).toBe(5);
  });
});

describe('formulaire du tableau', () => {
  it('une ligne editable par lit, avec bouton de suppression', () => {
    const html = litsSaisisHtml(IRREGULIER);
    expect((html.match(/data-lit-saisi/g) ?? []).length).toBe(5);
    expect(html).toContain('data-lit-champ="h" data-lit-i="4" value="2,8"');
    expect((html.match(/data-action="lits-supprimer"/g) ?? []).length).toBe(5);
    expect(litsSaisisHtml(undefined)).not.toContain('<input');
  });

  it('pages : memes boutons et zone, cables dans main.ts', () => {
    const fr = lire('../../app/index.html');
    const en = lire('../../app/en/index.html');
    const main = lire('../../app/src/main.ts');
    for (const f of [fr, en]) {
      for (const a of ['lits-generer', 'lits-ajouter', 'lits-revenir']) expect(f).toContain(`data-action="${a}"`);
      expect(f).toContain('data-role="lits-saisis"');
    }
    for (const a of ['lits-generer', 'lits-ajouter', 'lits-revenir', 'lits-supprimer']) expect(main).toContain(`'${a}'`);
  });
});

describe('anglais', () => {
  beforeEach(() => definirLangue('en'));
  afterEach(() => definirLangue('fr'));
  const controler = (nom: string, html: string): string[] => constatsAffichage(texteVisible(html), { langue: 'en' }).map((c) => `${nom} : ${c}`);

  it('tableau, entrees, note, classeur, messages : aucun reste de francais', () => {
    const { calcul, r } = calculer(irregulier());
    const constats = [
      ...controler('tableau', litsSaisisHtml(IRREGULIER)),
      ...controler('consigne', litsSaisisHtml(undefined)),
      ...controler('lits', litsHtml(r, r.interne[0].nom)),
      ...controler('note', noteDeCalculHtml(noteDuCalcul(calcul, r, { projet: 'Road', element: '', date: '2026-11-30' }), STYLES_TRACE)),
    ];
    const c = classeurDuCalcul(calcul, r, { titre: 't', projet: '', element: 'x', date: '2026-11-30' });
    for (const g of c.donnees) constats.push(...controler(`classeur ${g.titre}`, g.lignes.map((l) => l.grandeur).join(' ; ')));
    const refus = [
      () => calculer({ ...irregulier(), lits: [{ h: '4', L: '5' }] }),
      () => calculer({ ...irregulier(), lits: [{ h: '1', L: '0' }] }),
      () => calculer({ ...irregulier(), lits: [{ h: '1', L: '5' }, { h: '1,02', L: '5' }] }),
    ].map((f) => {
      try {
        f();
      } catch (e) {
        return messageDErreur(e);
      }
      throw new Error('refus attendu');
    });
    for (const m of refus) constats.push(...controler(m, notationHtml(m)));
    constats.push(...controler('alertes', r.alertes.map((a) => messageDErreur(new Error(a))).join(' ')));
    expect(constats).toEqual([]);
    expect(refus[0]).toContain('height of layer 1');
    expect(r.alertes.map((a) => messageDErreur(new Error(a))).join(' ')).toContain('shorter than the lowest layer');
  });
});
