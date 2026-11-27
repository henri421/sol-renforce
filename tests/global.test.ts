// Lot G4 : coefficients de securite globaux, methode classique. Attendus a la main sur le mur de
// 9 m de docs/validation/cas-ecole-terre-armee.md, armatures uniformes de 11,9 m. A ne pas modifier.
import { describe, expect, it } from 'vitest';
import { facteursGlobaux, profilUnitaire, SEUILS_CLASSIQUES } from '../src/global';
import type { DonneesMur } from '../src/mur';

const RAD = Math.PI / 180;
function mur(): DonneesMur {
  return {
    generation: '2e', profilNormatif: 'recommande', risque: 'normal', approche: 'DA2', coefficientsInternes1g: null,
    cc: 'CC2', approche2e: 'a+b', facteurInterne: 'materiaux',
    geometrie: { H: 9, L: 11.9, D: 0.5, premierLit: 0.5, Sv: 1 },
    remblaiRenforce: { gamma: 17, phiDeg: 36 }, remblaiRetenu: { gamma: 17, phiDeg: 36 },
    fondation: { gamma: 17, drainage: 'draine', phiDeg: 36, c: 0 }, qG: 0, qQ: 0,
    armature: { type: 'geosynthetique', Tk: 96, etaGs: 1, gammaRd: 1, Rc: 0.08, kpo: Math.tan(24 * RAD) / Math.tan(36 * RAD) },
    cercle: { xc: -2, yc: 14, R: 15 },
  };
}
const F = (nom: string) => facteursGlobaux(mur()).find((f) => f.nom === nom)!.F;
const Ka = Math.tan(27 * RAD) ** 2;
const W = 17 * 9 * 11.9;
const Pa = 0.5 * Ka * 17 * 81;

describe('G4 : facteurs globaux de la terre armee', () => {
  it('profil unitaire : coefficients a 1 ou a 0, sans approche imposee', () => {
    const p = profilUnitaire();
    expect(new Set(JSON.stringify(p).match(/"valeur":[0-9.]+/g))).toEqual(new Set(['"valeur":1', '"valeur":0']));
    expect(p.approcheImposee).toBeUndefined();
  });
  it('interne : rupture 120 / (Ka 17 8,5 x 1,25) ; arrachement du lit du haut, Le = 11,9 - 8,5 tan 27°', () => {
    expect(F('rupture')).toBeCloseTo(120 / (Ka * 17 * 8.5 * 1.25), 3);
    const Le = 11.9 - 8.5 * Math.tan(27 * RAD);
    expect(F('arrachement')).toBeCloseTo((2 * 0.1 * Le * 17 * 0.5 * Math.tan(24 * RAD)) / (Ka * 17 * 0.5 * 1.25), 3);
  });
  it('externe : glissement W tan 36° / Pa ; renversement (W L/2) / (Pa H/3)', () => {
    expect(F('glissement')).toBeCloseTo((W * Math.tan(36 * RAD)) / Pa, 2);
    expect(F('renversement')).toBeCloseTo((W * 11.9) / 2 / ((Pa * 9) / 3), 2);
  });
  it('portance et stabilite generale : F > 1, taux = Fmin / F ; seuils usuels ; refus d un seuil nul', () => {
    const g = facteursGlobaux(mur());
    expect(g.map((f) => f.nom)).toEqual(['rupture', 'arrachement', 'glissement', 'renversement', 'portance', 'stabilite']);
    for (const f of g) {
      expect(f.F).toBeGreaterThan(1);
      expect(f.taux).toBeCloseTo(f.Fmin / f.F, 12);
      expect(f.conforme).toBe(f.taux <= 1);
    }
    expect(SEUILS_CLASSIQUES).toEqual({ rupture: 2.5, arrachement: 2.5, glissement: 3, renversement: 3, portance: 3, stabilite: 1.5 });
    expect(g.find((f) => f.nom === 'arrachement')!.conforme).toBe(false);
    expect(() => facteursGlobaux(mur(), { ...SEUILS_CLASSIQUES, portance: 0 })).toThrow();
  });
});
