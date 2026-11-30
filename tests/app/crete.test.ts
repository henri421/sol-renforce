/** T-A2 : crete quelconque dans l'application (saisie, generateur, format, dessin, note, classeur, anglais). */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { constatsAffichage, definirLangue, noteDeCalculHtml, notationHtml, texteVisible } from 'aedificium-ui';
import { genererCrete, lireSaisie, pointCreteAjoute, relire, saisieParDefaut, serialiser, type Saisie } from '../../app/src/form';
import { coupe } from '../../app/src/dessin';
import { classeurDuCalcul } from '../../app/src/excel';
import { STYLES_TRACE } from '../../app/src/export';
import { noteDuCalcul } from '../../app/src/note';
import { blocEntrees, creteSaisieHtml, messageDErreur } from '../../app/src/vue';
import { calculer, lire } from './_commun';

const TALUS: Saisie['crete'] = [
  { x: '0', y: '0' },
  { x: '4', y: '1,5' },
  { x: '14', y: '1,5' },
];
const avecCrete = (): Saisie => ({ ...saisieParDefaut(), crete: TALUS });

describe('generateur et saisie', () => {
  it('sans crete : la saisie par defaut ne porte pas de champ crete, resultats d avant', () => {
    expect('crete' in saisieParDefaut()).toBe(false);
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    expect('crete' in l.calcul.donnees.geometrie).toBe(false);
    expect(calculer(saisieParDefaut()).r.crete).toBeUndefined();
    expect(calculer({ ...saisieParDefaut(), crete: [] }).r.interne).toEqual(calculer(saisieParDefaut()).r.interne);
  });

  it('« talus d angle beta sur une longueur, puis palier »', () => {
    const g = genererCrete('20', '4', '10');
    if (!g.ok) throw new Error(g.message);
    expect(g.crete).toHaveLength(3);
    expect(g.crete[0]).toEqual({ x: '0', y: '0' });
    expect(g.crete[1].x).toBe('4');
    expect(Number(g.crete[1].y.replace(',', '.'))).toBeCloseTo(4 * Math.tan((20 * Math.PI) / 180), 5);
    expect(g.crete[2].y).toBe(g.crete[1].y);
    expect(g.crete[2].x).toBe('14');
    // sans palier : deux points
    const s = genererCrete('20', '4', '');
    expect(s.ok && s.crete.length).toBe(2);
  });

  it('generateur : champ illisible ou angle hors de ]0 ; 90[ refuse', () => {
    expect(genererCrete('abc', '4', '10').ok).toBe(false);
    const g = genererCrete('95', '4', '10');
    expect(g.ok).toBe(false);
    expect(genererCrete('20', '0', '10').ok).toBe(false);
  });

  it('ajouter un point : 2 m plus loin, meme cote', () => {
    expect(pointCreteAjoute([{ x: '4', y: '1,5' }])).toEqual({ x: '6', y: '1,5' });
    expect(pointCreteAjoute([])).toEqual({ x: '0', y: '0' });
  });

  it('refus lisibles : nombre illisible, premier point, abscisses', () => {
    const l = lireSaisie({ ...avecCrete(), crete: [{ x: '0', y: '0' }, { x: 'x', y: '1' }] });
    expect(l.ok).toBe(false);
    if (!l.ok) expect(l.message).toContain('abscisse du point 2 de la crête');
    expect(() => calculer({ ...avecCrete(), crete: [{ x: '1', y: '0' }, { x: '4', y: '1' }] })).toThrow(/premier point de la crête/);
    expect(() => calculer({ ...avecCrete(), crete: [{ x: '0', y: '0' }, { x: '4', y: '1' }, { x: '3', y: '1' }] })).toThrow(/croissantes/);
  });

  it('un talus charge plus les lits et la poussee que la crete horizontale', () => {
    const a = calculer(saisieParDefaut()).r;
    const b = calculer(avecCrete()).r;
    expect(b.crete).toBeDefined();
    expect(b.interne[0].lits[7].sigmaV).toBeGreaterThan(a.interne[0].lits[7].sigmaV);
    expect(b.externe[0].glissement.detail.Hd).toBeGreaterThan(a.externe[0].glissement.detail.Hd);
  });
});

describe('format de sauvegarde', () => {
  it('aller-retour avec crete', () => {
    const s = avecCrete();
    expect(relire(serialiser(s))).toEqual(s);
  });

  it('ancien fichier (sans crete) relu : pas de crete, meme saisie', () => {
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.crete;
    const s = relire(JSON.stringify(ancien));
    expect(s).toEqual(saisieParDefaut());
    expect('crete' in s).toBe(false);
  });

  it('points illisibles ignores', () => {
    const s = relire(JSON.stringify({ format: 'sol-renforce/1', crete: [{ x: '0', y: '0' }, { x: 2 }, null, 'x'] }));
    expect(s.crete).toEqual([{ x: '0', y: '0' }]);
    expect('crete' in relire(JSON.stringify({ format: 'sol-renforce/1', crete: 'x' }))).toBe(false);
  });
});

describe('dessin, note, classeur', () => {
  it('dessin sans NaN, crete en polyligne', () => {
    const { calcul, r } = calculer(avecCrete());
    const svg = coupe(calcul, r, r.stabilite[0].nom, { cotes: true, tractions: true });
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    const terrain = /<polyline class="ligne-terrain" points="([^"]*)"/.exec(svg);
    expect(terrain).not.toBeNull();
    // (xg ; D), (0 ; D), (0 ; H), trois points de crete (le premier est (0 ; H)), fin : 7 points
    expect((terrain?.[1].trim().split(' ') ?? []).length).toBeGreaterThanOrEqual(6);
  });

  it('entrees et note : points de la crete, regle du maximum, coins d essai', () => {
    const { calcul, r } = calculer(avecCrete());
    const lignes = blocEntrees(calcul).lignes.map((l) => `${l.libelle} ${l.valeur}`).join('\n');
    expect(lignes).toContain('Crête, point 2, abscisse et cote x = 4 m ; y = 1,5 m');
    const note = noteDeCalculHtml(noteDuCalcul(calcul, r, { projet: '', element: '', date: '2026-11-30' }), STYLES_TRACE);
    expect(note).toContain('Crête non horizontale');
    expect(note).toContain('maximum');
    expect(note).toContain('coins d’essai');
  });

  it('sans crete : la note ne parle pas de crete non horizontale', () => {
    const { calcul, r } = calculer(saisieParDefaut());
    const note = noteDeCalculHtml(noteDuCalcul(calcul, r, { projet: '', element: '', date: '2026-11-30' }), STYLES_TRACE);
    expect(note).not.toContain('Crête non horizontale');
  });

  it('classeur : points de la crete, poussees en valeurs, poids du remblai en dessus', () => {
    const { calcul, r } = calculer(avecCrete());
    const c = classeurDuCalcul(calcul, r, { titre: 't', projet: '', element: '', date: '2026-11-30' });
    const noms = c.donnees.find((g) => g.titre === 'Géométrie')?.lignes.map((l) => l.nom) ?? [];
    for (let k = 1; k <= 3; k++) expect(noms).toContain(`xcr_${k}`);
    const exc = c.calcul.find((g) => g.titre === 'Excentricité');
    const n = exc?.lignes.map((l) => l.nom) ?? [];
    for (const nom of ['v_PG1', 'v_bG1', 'v_Wc', 'v_xc', 'v_W0', 'eG', 'eGQ']) expect(n).toContain(nom);
    expect(exc?.lignes.find((l) => l.nom === 'v_Wc')?.valeur).toBeCloseTo(r.crete?.Wc ?? Number.NaN, 9);
  });
});

describe('formulaire de la crete', () => {
  it('une ligne editable par point, avec bouton de suppression', () => {
    const html = creteSaisieHtml(TALUS);
    expect((html.match(/data-crete-saisi/g) ?? []).length).toBe(3);
    expect(html).toContain('data-crete-champ="y" data-crete-i="1" value="1,5"');
    expect((html.match(/data-action="crete-supprimer"/g) ?? []).length).toBe(3);
    expect(creteSaisieHtml(undefined)).not.toContain('<input');
  });

  it('pages : memes boutons et zones, cables dans main.ts', () => {
    const fr = lire('../../app/index.html');
    const en = lire('../../app/en/index.html');
    const main = lire('../../app/src/main.ts');
    const actions = ['crete-generer', 'crete-ajouter', 'crete-horizontale', 'crete-supprimer'];
    for (const f of [fr, en]) {
      for (const a of actions.slice(0, 3)) expect(f).toContain(`data-action="${a}"`);
      for (const z of ['crete-saisie', 'crete-beta', 'crete-longueur', 'crete-palier']) expect(f).toContain(`data-role="${z}"`);
    }
    for (const a of actions) expect(main).toContain(`'${a}'`);
  });
});

describe('anglais', () => {
  beforeEach(() => definirLangue('en'));
  afterEach(() => definirLangue('fr'));
  const controler = (nom: string, html: string): string[] => constatsAffichage(texteVisible(html), { langue: 'en' }).map((c) => `${nom} : ${c}`);

  it('tableau, note, classeur, messages, page : aucun reste de francais', () => {
    const { calcul, r } = calculer(avecCrete());
    const constats = [
      ...controler('tableau', creteSaisieHtml(TALUS)),
      ...controler('consigne', creteSaisieHtml(undefined)),
      ...controler('note', noteDeCalculHtml(noteDuCalcul(calcul, r, { projet: 'Road', element: '', date: '2026-11-30' }), STYLES_TRACE)),
      ...controler('entrees', notationHtml(blocEntrees(calcul).lignes.map((l) => `${l.libelle} ${l.valeur}`).join(' ; '))),
    ];
    const c = classeurDuCalcul(calcul, r, { titre: 't', projet: '', element: 'x', date: '2026-11-30' });
    for (const g of [...c.donnees, ...c.calcul]) constats.push(...controler(`classeur ${g.titre}`, g.lignes.map((l) => l.grandeur).join(' ; ')));
    const refus = [
      () => calculer({ ...avecCrete(), crete: [{ x: '1', y: '0' }, { x: '4', y: '1' }] }),
      () => calculer({ ...avecCrete(), crete: [{ x: '0', y: '0' }, { x: '4', y: '1' }, { x: '3', y: '1' }] }),
      () => calculer({ ...avecCrete(), crete: [{ x: '0', y: '0' }, { x: '4', y: '-1' }] }),
      () => calculer({ ...avecCrete(), crete: [{ x: '0', y: '0' }, { x: 'a', y: '1' }] }),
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
    expect(refus[0]).toContain('first crest point');
    expect(refus[3]).toContain('abscissa of crest point 2');
  });

  it('page anglaise : pas de francais dans les libelles de la crete', () => {
    const en = lire('../../app/en/index.html');
    const bloc = en.slice(en.indexOf('Crest of the fill'), en.indexOf('data-role="crete-saisie"'));
    expect(controler('page', bloc)).toEqual([]);
  });
});
