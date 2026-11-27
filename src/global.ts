/**
 * Coefficients de securite globaux, methode classique (hors Eurocode), lot G4.
 *
 * Le mur est recalcule en 1re generation avec un profil dont tous les coefficients partiels
 * non nuls valent 1 (une action variable favorable reste a 0) et gamma_Rt = gamma_R,po = 1 :
 * chaque taux devient effort / resistance caracteristiques et F = 1 / taux. Interne : le lit
 * le plus defavorable a la rupture et a l'arrachement ; externe : glissement, renversement,
 * portance ; stabilite generale : F caracteristique du cercle (impose ou recherche).
 */
import { profil1g, type Profil1g } from 'sol-ec7';
import { verifierMur, type DonneesMur } from './mur';

export type NomGlobal = 'rupture' | 'arrachement' | 'glissement' | 'renversement' | 'portance' | 'stabilite';

export interface FacteurGlobal {
  nom: NomGlobal;
  F: number;
  Fmin: number;
  /** Fmin / F : au-dela de 1, le seuil n'est pas atteint. */
  taux: number;
  conforme: boolean;
}

export type SeuilsGlobaux = Record<NomGlobal, number>;

/** Seuils usuels de la methode classique pour un massif en terre armee. */
export const SEUILS_CLASSIQUES: SeuilsGlobaux = { rupture: 2.5, arrachement: 2.5, glissement: 3, renversement: 3, portance: 3, stabilite: 1.5 };

const NOMS: NomGlobal[] = ['rupture', 'arrachement', 'glissement', 'renversement', 'portance', 'stabilite'];

/** Profil de 1re generation a coefficients unitaires ; un coefficient nul reste nul. */
export function profilUnitaire(): Profil1g {
  const un = (o: unknown): unknown =>
    Array.isArray(o)
      ? o.map(un)
      : o !== null && typeof o === 'object'
        ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'valeur' && typeof v === 'number' ? (v === 0 ? 0 : 1) : un(v)]))
        : o;
  const p = un(profil1g()) as Profil1g;
  delete p.approcheImposee;
  return { ...p, nom: 'coefficients unitaires (méthode classique)' };
}

export function facteursGlobaux(d: DonneesMur, seuils: SeuilsGlobaux = SEUILS_CLASSIQUES): FacteurGlobal[] {
  for (const nom of NOMS) {
    if (!(seuils[nom] > 0)) throw new Error(`Le seuil global (${nom}) doit être strictement positif ; valeur saisie : ${seuils[nom]}.`);
  }
  const r = verifierMur({
    ...d,
    generation: '1re',
    profilNormatif: 'recommande',
    profil1g: profilUnitaire(),
    approche: 'DA1',
    coefficientsInternes1g: { gRt: 1, gRpo: 1 },
  });
  const pire = (valeurs: number[]): number => Math.max(...valeurs);
  const lits = r.interne.flatMap((i) => i.lits);
  const taux: Record<NomGlobal, number> = {
    rupture: pire(lits.map((l) => l.tauxRupture)),
    arrachement: pire(lits.map((l) => l.tauxArrachement)),
    glissement: pire(r.externe.map((e) => e.glissement.taux)),
    renversement: r.renversement.taux,
    portance: pire(r.externe.map((e) => e.portance.taux)),
    stabilite: pire(r.stabilite.map((s) => 1 / s.F)),
  };
  return NOMS.map((nom) => {
    const F = taux[nom] > 0 ? 1 / taux[nom] : Infinity;
    const t = seuils[nom] / F;
    return { nom, F, Fmin: seuils[nom], taux: t, conforme: t <= 1 };
  });
}
