/**
 * La saisie, en chaines, et sa conversion en donnees du noyau. PUR.
 *
 * Une seule saisie pour les deux generations et les deux armatures : basculer ne change
 * aucune valeur saisie. Les champs propres a un choix restent saisis quand l'autre est
 * actif ; seuls ceux du choix retenu sont lus.
 */

import { profilLu1g } from './annexe';
import { lireNombre, nombreAffiche } from 'aedificium-ui';
import type { Approche, Approche2e, ClasseConsequences, MethodeStabilite, Risque } from 'sol-ec7';
import { facteursGlobaux, type FacteurGlobal, type SeuilsGlobaux } from '../../src/global';
import { creteTalusPalier, defautsGraviteCoherente, litsDepuisGenerateur, verifierMur, type DonneesMur, type ResultatMur } from '../../src/mur';
import { verifierPente, type ResultatPente } from '../../src/pente';
import { textes } from './textes';

export type Generation = '1re' | '2e';

/** Ouvrage : mur a parement vertical ou incline (fruit 0 a 20), ou pente renforcee (fruit 20 a 45). */
export type Ouvrage = 'mur' | 'pente';

/** Methode de stabilite generale de la pente : Bishop (cercles), Spencer ou Janbu (blocs). */
export type ChoixMethodePente = 'bishop' | 'spencer' | 'janbu' | 'mp-constante' | 'mp-demi-sinus';
export const CHOIX_METHODE_PENTE: readonly ChoixMethodePente[] = ['bishop', 'spencer', 'janbu', 'mp-constante', 'mp-demi-sinus'];

/** Methode et fonction f(x) du noyau de pente pour un choix ; Bishop ne passe rien. */
export function methodePente(c: ChoixMethodePente): { methode?: MethodeStabilite; fonction?: 'constante' | 'demi-sinus' } {
  switch (c) {
    case 'spencer':
      return { methode: 'spencer' };
    case 'janbu':
      return { methode: 'janbu' };
    case 'mp-constante':
      return { methode: 'morgenstern-price', fonction: 'constante' };
    case 'mp-demi-sinus':
      return { methode: 'morgenstern-price', fonction: 'demi-sinus' };
    default:
      return {};
  }
}

/** Un lit du tableau saisi : cote et longueur, en texte (virgule decimale acceptee). */
export interface LitTexte {
  h: string;
  L: string;
}

/** Un point de la crete saisi : abscisse depuis le parement et cote au-dessus de la tete du massif, en texte. */
export interface PointCreteTexte {
  x: string;
  y: string;
}

/** Une seule saisie : tout est du texte (virgule decimale acceptee), sauf les choix. */
export interface Saisie {
  generation: Generation;
  /** 1re generation. */
  profilNormatif: 'recommande' | 'anb2022' | 'lu';
  risque: Risque;
  approche1: Approche;
  /** Diviseurs internes de 1re generation : vides par defaut, a saisir. */
  gRt: string;
  gRpo: string;
  /** 2e generation. */
  consequences: ClasseConsequences;
  approche2e: Approche2e;
  facteurInterne: 'materiaux' | 'resistances';
  /** Geometrie (m). */
  H: string;
  L: string;
  /** Longueur des armatures du lit le plus haut ; vide : longueur uniforme. */
  Lcrete: string;
  /** Fruit du parement, angle sur la verticale en degres (0 a 20 pour un mur, 20 a 45 pour une pente) ; vide : parement vertical. */
  fruit: string;
  /** Ouvrage : absent dans un ancien fichier (mur). */
  ouvrage: Ouvrage;
  /** Methode de la pente (absente d'un mur). */
  methode: ChoixMethodePente;
  D: string;
  premierLit: string;
  Sv: string;
  /**
   * Tableau des lits (cote et longueur de chacun). Absent ou vide : les quatre champs ci-dessus
   * (premier lit, S_v, L, L_crete) donnent les lits ; present, il prime sur eux.
   */
  lits?: LitTexte[];
  /**
   * Crete du remblai au-dessus du massif (points x ; y). Absente ou vide : crete horizontale,
   * calcul d'origine. Le premier point est (0 ; 0).
   */
  crete?: PointCreteTexte[];
  /** Remblai renforce et remblai retenu. */
  gammaR: string;
  phiR: string;
  gammaB: string;
  phiB: string;
  /** Sol de fondation. */
  drainageF: 'draine' | 'non_draine';
  gammaF: string;
  phiF: string;
  cF: string;
  cuF: string;
  /** Surcharges sur la crete (kPa). */
  qG: string;
  qQ: string;
  armature: 'acier' | 'geosynthetique';
  /** Feuillards d'acier. */
  nbParMetre: string;
  largeur: string;
  epaisseur: string;
  fy: string;
  galvanise: boolean;
  milieu: 'terrestre' | 'eau_douce';
  dureeVie: string;
  repartition: 'uniforme' | 'non_uniforme';
  KsurKa0: string;
  KsurKaZ0: string;
  z0: string;
  muPo0: string;
  muPoZ0: string;
  /** Geosynthetique. */
  Tk: string;
  etaGs: string;
  gammaRd: string;
  Rc: string;
  kpo: string;
  /** Cercle de stabilite generale. */
  modeCercle: 'recherche' | 'impose';
  xc: string;
  yc: string;
  R: string;
  /** Methode classique : coefficients globaux facultatifs (hors Eurocode). */
  methodeClassique: boolean;
  FminRupture: string;
  FminArrachement: string;
  FminGlissement: string;
  FminRenversement: string;
  FminPortance: string;
  FminStabilite: string;
}

export interface Calcul {
  donnees: DonneesMur;
  /** Seuils de la methode classique ; null si elle est desactivee. */
  global: SeuilsGlobaux | null;
  ouvrage: Ouvrage;
  /** Choix de methode de la pente ; absent pour un mur. */
  methode?: ChoixMethodePente;
}

/** Verification de l'ouvrage : le noyau du mur, ou celui de la pente. */
export type ResultatOuvrage = { ouvrage: 'mur'; mur: Resultat } | { ouvrage: 'pente'; pente: ResultatPente; methode: ChoixMethodePente };

export type Lecture = { ok: true; calcul: Calcul } | { ok: false; message: string };

/** Le resultat du noyau, avec la generation et les eventuels coefficients globaux. */
export type Resultat = ResultatMur & { generation: Generation; global: FacteurGlobal[] | null };

/** Les cinq valeurs de la gravite coherente, en texte. */
export type DefautsFhwa = Pick<Saisie, 'KsurKa0' | 'KsurKaZ0' | 'z0' | 'muPo0' | 'muPoZ0'>;

/** Format du fichier enregistre. */
const FORMAT = 'sol-renforce/1';

export function saisieParDefaut(): Saisie {
  return {
    generation: '2e',
    profilNormatif: 'recommande',
    risque: 'normal',
    approche1: 'DA1',
    gRt: '',
    gRpo: '',
    consequences: 'CC2',
    approche2e: 'a+b',
    facteurInterne: 'materiaux',
    H: '6',
    L: '5',
    Lcrete: '',
    fruit: '',
    ouvrage: 'mur',
    methode: 'bishop',
    D: '0,5',
    premierLit: '0,375',
    Sv: '0,75',
    gammaR: '19',
    phiR: '36',
    gammaB: '18',
    phiB: '30',
    drainageF: 'draine',
    gammaF: '19',
    phiF: '32',
    cF: '0',
    cuF: '',
    qG: '5',
    qQ: '10',
    armature: 'acier',
    nbParMetre: '4',
    largeur: '50',
    epaisseur: '4',
    fy: '355',
    galvanise: true,
    milieu: 'terrestre',
    dureeVie: '100',
    repartition: 'uniforme',
    // Valeurs FHWA pour φ'r = 36 degres (voir defautsFhwa).
    KsurKa0: '1,7',
    KsurKaZ0: '1,2',
    z0: '6',
    muPo0: '1,802',
    muPoZ0: '0,727',
    Tk: '80',
    etaGs: '0,45',
    gammaRd: '1',
    Rc: '1',
    kpo: '0,6',
    modeCercle: 'recherche',
    xc: '1',
    yc: '8',
    R: '7,5',
    methodeClassique: false,
    FminRupture: '2,5',
    FminArrachement: '2,5',
    FminGlissement: '3',
    FminRenversement: '3',
    FminPortance: '3',
    FminStabilite: '1,5',
  };
}

class Refus extends Error {}

/** Lit le nombre d'un champ, ou refuse en nommant le champ. */
function nb(brut: string, champ: string): number {
  const v = lireNombre(brut);
  if (v === null) throw new Refus(textes().refus.nombre(champ, brut));
  return v;
}

/** Angle de frottement : strictement entre 0 et 90 degres. */
function angle(brut: string, champ: string): number {
  const v = nb(brut, champ);
  if (!(v > 0 && v < 90)) throw new Refus(textes().refus.phi(champ, brut));
  return v;
}

/** c_u : strictement positif. */
function cuPositif(brut: string, champ: string): number {
  const v = nb(brut, champ);
  if (!(v > 0)) throw new Refus(textes().refus.cu(champ, brut));
  return v;
}

/** Diviseur de 1re generation : a saisir, la norme n'en donne aucun. */
function diviseur(brut: string, champ: string): number {
  if (brut.trim() === '') throw new Refus(textes().refus.diviseurVide(champ));
  return nb(brut, champ);
}

/** Seuil de la methode classique : strictement positif. */
function seuil(brut: string, champ: string): number {
  const v = nb(brut, champ);
  if (!(v > 0)) throw new Refus(textes().refus.seuilGlobal(champ, brut));
  return v;
}

/** Convertit la saisie ; refuse en nommant le premier champ illisible. */
export function lireSaisie(s: Saisie): Lecture {
  try {
    const c = textes().refus.champs;

    const geometrie = {
      H: nb(s.H, c.H),
      L: nb(s.L, c.L),
      ...(s.Lcrete.trim() === '' ? {} : { Lcrete: nb(s.Lcrete, c.Lcrete) }),
      ...(s.fruit.trim() === '' ? {} : { fruit: nb(s.fruit, c.fruit) }),
      D: nb(s.D, c.D),
      premierLit: nb(s.premierLit, c.premierLit),
      Sv: nb(s.Sv, c.Sv),
      ...(s.lits === undefined || s.lits.length === 0
        ? {}
        : {
            lits: s.lits.map((l, k) => ({
              h: nb(l.h, textes().refus.litCote(k + 1)),
              L: nb(l.L, textes().refus.litLongueur(k + 1)),
            })),
          }),
      ...(s.crete === undefined || s.crete.length === 0
        ? {}
        : {
            crete: s.crete.map((p, k) => ({
              x: nb(p.x, textes().refus.creteX(k + 1)),
              y: nb(p.y, textes().refus.creteY(k + 1)),
            })),
          }),
    };
    const remblaiRenforce = { gamma: nb(s.gammaR, c.gammaR), phiDeg: angle(s.phiR, c.phiR) };
    const remblaiRetenu = { gamma: nb(s.gammaB, c.gammaB), phiDeg: angle(s.phiB, c.phiB) };

    const gammaF = nb(s.gammaF, c.gammaF);
    const fondation: DonneesMur['fondation'] =
      s.drainageF === 'draine'
        ? { gamma: gammaF, drainage: 'draine', phiDeg: angle(s.phiF, c.phiF), c: nb(s.cF, c.cF) }
        : { gamma: gammaF, drainage: 'non_draine', cu: cuPositif(s.cuF, c.cuF) };

    const qG = nb(s.qG, c.qG);
    const qQ = nb(s.qQ, c.qQ);

    const armature: DonneesMur['armature'] =
      s.armature === 'acier'
        ? {
            type: 'acier',
            nbParMetre: nb(s.nbParMetre, c.nbParMetre),
            largeur: nb(s.largeur, c.largeur),
            epaisseur: nb(s.epaisseur, c.epaisseur),
            fy: nb(s.fy, c.fy),
            galvanise: s.galvanise,
            milieu: s.milieu,
            dureeVie: nb(s.dureeVie, c.dureeVie),
            repartition: s.repartition,
            KsurKa0: nb(s.KsurKa0, c.KsurKa0),
            KsurKaZ0: nb(s.KsurKaZ0, c.KsurKaZ0),
            z0: nb(s.z0, c.z0),
            muPo0: nb(s.muPo0, c.muPo0),
            muPoZ0: nb(s.muPoZ0, c.muPoZ0),
          }
        : {
            type: 'geosynthetique',
            Tk: nb(s.Tk, c.Tk),
            etaGs: nb(s.etaGs, c.etaGs),
            gammaRd: nb(s.gammaRd, c.gammaRd),
            Rc: nb(s.Rc, c.Rc),
            kpo: nb(s.kpo, c.kpo),
          };

    // 1re generation seulement : les diviseurs sont lus et refuses s'ils sont vides.
    const coefficientsInternes1g: DonneesMur['coefficientsInternes1g'] =
      s.generation === '1re' ? { gRt: diviseur(s.gRt, c.gRt), gRpo: diviseur(s.gRpo, c.gRpo) } : null;

    // ANB 2022 : l'approche est DA1, quelle que soit la liste.
    const approche: Approche = s.profilNormatif === 'anb2022' ? 'DA1' : s.approche1;

    const cercle: DonneesMur['cercle'] =
      s.modeCercle === 'impose' ? { xc: nb(s.xc, c.xc), yc: nb(s.yc, c.yc), R: nb(s.R, c.R) } : null;

    const donnees: DonneesMur = {
      generation: s.generation,
      profilNormatif: s.profilNormatif,
      ...(s.profilNormatif === 'lu' ? { profil1g: profilLu1g() } : {}),
      risque: s.risque,
      approche,
      coefficientsInternes1g,
      cc: s.consequences,
      approche2e: s.approche2e,
      facteurInterne: s.facteurInterne,
      geometrie,
      remblaiRenforce,
      remblaiRetenu,
      fondation,
      qG,
      qQ,
      armature,
      cercle,
    };

    // Methode classique : les seuils ne sont lus que si elle est active.
    const global: SeuilsGlobaux | null = s.methodeClassique
      ? {
          rupture: seuil(s.FminRupture, c.FminRupture),
          arrachement: seuil(s.FminArrachement, c.FminArrachement),
          glissement: seuil(s.FminGlissement, c.FminGlissement),
          renversement: seuil(s.FminRenversement, c.FminRenversement),
          portance: seuil(s.FminPortance, c.FminPortance),
          stabilite: seuil(s.FminStabilite, c.FminStabilite),
        }
      : null;

    const pente = s.ouvrage === 'pente';
    return {
      ok: true,
      calcul: { donnees, global, ouvrage: pente ? 'pente' : 'mur', ...(pente ? { methode: s.methode } : {}) },
    };
  } catch (e) {
    if (e instanceof Refus) return { ok: false, message: e.message };
    throw e;
  }
}

/**
 * Verification de la pente renforcee (noyau de pente). Leve si le calcul porte un mur, ou si le noyau refuse
 * la saisie (fruit hors de ]20 ; 45], validation commune) ; le message est celui du noyau.
 */
export function verifierPenteSaisie(calcul: Calcul): ResultatPente {
  if (calcul.ouvrage !== 'pente') {
    throw new Error(textes().refus.pasUnePente);
  }
  return verifierPente(calcul.donnees, methodePente(calcul.methode ?? 'bishop'));
}

/** Verification de l'ouvrage du calcul : le noyau du mur, ou celui de la pente. */
export function verifierOuvrage(calcul: Calcul): ResultatOuvrage {
  if (calcul.ouvrage === 'pente') {
    return { ouvrage: 'pente', pente: verifierPenteSaisie(calcul), methode: calcul.methode ?? 'bishop' };
  }
  return { ouvrage: 'mur', mur: verifier(calcul) };
}

/**
 * Verification du mur (noyau), la generation en plus. Leve si le noyau refuse la saisie ;
 * le message est celui du noyau.
 */
export function verifier(calcul: Calcul): Resultat {
  // Affichage de la pente : etape suivante ; le mur ne passe jamais par ici avec un fruit de pente.
  if (calcul.ouvrage === 'pente') throw new Error(textes().refus.penteAVenir);
  return {
    ...verifierMur(calcul.donnees),
    generation: calcul.donnees.generation,
    global: calcul.global === null ? null : facteursGlobaux(calcul.donnees, calcul.global),
  };
}

/**
 * Valeurs par defaut de la gravite coherente pour φ'r saisi (noyau, Cu = 4), ecrites a la
 * francaise ; null si φ'r est illisible ou hors de ]0 ; 90[.
 */
export function defautsFhwa(phiR: string): DefautsFhwa | null {
  const phi = lireNombre(phiR);
  if (phi === null || !(phi > 0 && phi < 90)) return null;
  const d = defautsGraviteCoherente(phi);
  return {
    KsurKa0: nombreAffiche(d.KsurKa0.valeur),
    KsurKaZ0: nombreAffiche(d.KsurKaZ0.valeur),
    z0: nombreAffiche(d.z0.valeur),
    muPo0: nombreAffiche(d.muPo0.valeur),
    muPoZ0: nombreAffiche(d.muPoZ0.valeur),
  };
}

/**
 * Les lits du generateur (H, L, L_crete, premier lit, S_v saisis), en texte, pour remplir le
 * tableau des lits ; refuse en nommant le premier champ illisible.
 */
export function genererLits(s: Saisie): { ok: true; lits: LitTexte[] } | { ok: false; message: string } {
  try {
    const c = textes().refus.champs;
    const lits = litsDepuisGenerateur({
      H: nb(s.H, c.H),
      L: nb(s.L, c.L),
      ...(s.Lcrete.trim() === '' ? {} : { Lcrete: nb(s.Lcrete, c.Lcrete) }),
      D: 0,
      premierLit: nb(s.premierLit, c.premierLit),
      Sv: nb(s.Sv, c.Sv),
    });
    return { ok: true, lits: lits.map((l) => ({ h: nombreAffiche(l.h, 6), L: nombreAffiche(l.L, 6) })) };
  } catch (e) {
    if (e instanceof Refus) return { ok: false, message: e.message };
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Crete « talus d'angle β sur une longueur horizontale, puis palier » : points (0 ; 0),
 * (Lt ; Lt tan β) et, si le palier est saisi et non nul, (Lt + Lp ; Lt tan β). Refuse en nommant le champ illisible.
 */
export function genererCrete(
  beta: string,
  longueur: string,
  palier: string,
): { ok: true; crete: PointCreteTexte[] } | { ok: false; message: string } {
  try {
    const t = textes().refus;
    const b = nb(beta, t.creteBeta);
    if (!(b > 0 && b < 90)) throw new Refus(t.phi(t.creteBeta, beta));
    const Lt = nb(longueur, t.creteLongueur);
    if (!(Lt > 0)) throw new Refus(t.cu(t.creteLongueur, longueur));
    const Lp = palier.trim() === '' ? 0 : nb(palier, t.cretePalier);
    if (!(Lp >= 0)) throw new Refus(t.cu(t.cretePalier, palier));
    const crete = creteTalusPalier(b, Lt, Lp).map((p) => ({ x: nombreAffiche(p.x, 6), y: nombreAffiche(p.y, 6) }));
    return { ok: true, crete };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

/** Un point de crete de plus : 2 m apres le dernier, a la meme cote ; premier point (0 ; 0) si le tableau est vide. */
export function pointCreteAjoute(crete: readonly PointCreteTexte[]): PointCreteTexte {
  const dernier = crete[crete.length - 1];
  if (dernier === undefined) return { x: '0', y: '0' };
  const x = lireNombre(dernier.x);
  return { x: x === null ? '' : nombreAffiche(x + 2, 6), y: dernier.y };
}

/** Un lit de plus au-dessus du dernier : 0,5 m plus haut (vide si le massif est atteint), meme longueur. */
export function litAjoute(lits: readonly LitTexte[], hauteur: string): LitTexte {
  const dernier = lits[lits.length - 1];
  if (dernier === undefined) return { h: '', L: '' };
  const h = lireNombre(dernier.h);
  const H = lireNombre(hauteur);
  const suite = h === null ? null : h + 0.5;
  return { h: suite !== null && H !== null && suite < H ? nombreAffiche(suite, 6) : '', L: dernier.L };
}

export function serialiser(s: Saisie): string {
  return JSON.stringify({ format: FORMAT, ...s }, null, 2);
}

function texteOu(valeur: unknown, defaut: string): string {
  return typeof valeur === 'string' ? valeur : defaut;
}

function boolOu(valeur: unknown, defaut: boolean): boolean {
  return typeof valeur === 'boolean' ? valeur : defaut;
}

/** Tableau des lits d'un fichier : absent dans un ancien fichier ; une ligne illisible est ignoree. */
function litsRelus(valeur: unknown): { lits?: LitTexte[] } {
  if (!Array.isArray(valeur)) return {};
  const lits = valeur.flatMap((x): LitTexte[] => {
    const l = x as { h?: unknown; L?: unknown } | null;
    return l !== null && typeof l === 'object' && typeof l.h === 'string' && typeof l.L === 'string' ? [{ h: l.h, L: l.L }] : [];
  });
  return lits.length === 0 ? {} : { lits };
}

/** Crete d'un fichier : absente dans un ancien fichier ; un point illisible est ignore. */
function creteRelue(valeur: unknown): { crete?: PointCreteTexte[] } {
  if (!Array.isArray(valeur)) return {};
  const crete = valeur.flatMap((x): PointCreteTexte[] => {
    const p = x as { x?: unknown; y?: unknown } | null;
    return p !== null && typeof p === 'object' && typeof p.x === 'string' && typeof p.y === 'string' ? [{ x: p.x, y: p.y }] : [];
  });
  return crete.length === 0 ? {} : { crete };
}

function choixOu<T extends string>(valeur: unknown, autorisees: readonly T[], defaut: T): T {
  return typeof valeur === 'string' && (autorisees as readonly string[]).includes(valeur) ? (valeur as T) : defaut;
}

/** Relit un document enregistre ; les champs absents ou aux choix inconnus prennent la valeur par defaut. */
export function relire(contenu: string): Saisie {
  const brut = JSON.parse(contenu) as Record<string, unknown>;
  if (brut.format !== FORMAT) {
    throw new Error(textes().refus.format(String(brut.format), FORMAT));
  }
  const d = saisieParDefaut();
  return {
    generation: choixOu(brut.generation, ['1re', '2e'] as const, d.generation),
    profilNormatif: choixOu(brut.profilNormatif, ['recommande', 'anb2022', 'lu'] as const, d.profilNormatif),
    risque: choixOu(brut.risque, ['faible', 'normal', 'eleve'] as const, d.risque),
    approche1: choixOu(brut.approche1, ['DA1', 'DA2', 'DA3'] as const, d.approche1),
    gRt: texteOu(brut.gRt, d.gRt),
    gRpo: texteOu(brut.gRpo, d.gRpo),
    consequences: choixOu(brut.consequences, ['CC1', 'CC2', 'CC3'] as const, d.consequences),
    approche2e: choixOu(brut.approche2e, ['a+b', 'c', 'd'] as const, d.approche2e),
    facteurInterne: choixOu(brut.facteurInterne, ['materiaux', 'resistances'] as const, d.facteurInterne),
    H: texteOu(brut.H, d.H),
    L: texteOu(brut.L, d.L),
    Lcrete: texteOu(brut.Lcrete, d.Lcrete),
    fruit: texteOu(brut.fruit, d.fruit),
    ouvrage: choixOu(brut.ouvrage, ['mur', 'pente'] as const, d.ouvrage),
    methode: choixOu(brut.methode, CHOIX_METHODE_PENTE, d.methode),
    D: texteOu(brut.D, d.D),
    premierLit: texteOu(brut.premierLit, d.premierLit),
    Sv: texteOu(brut.Sv, d.Sv),
    ...litsRelus(brut.lits),
    ...creteRelue(brut.crete),
    gammaR: texteOu(brut.gammaR, d.gammaR),
    phiR: texteOu(brut.phiR, d.phiR),
    gammaB: texteOu(brut.gammaB, d.gammaB),
    phiB: texteOu(brut.phiB, d.phiB),
    drainageF: choixOu(brut.drainageF, ['draine', 'non_draine'] as const, d.drainageF),
    gammaF: texteOu(brut.gammaF, d.gammaF),
    phiF: texteOu(brut.phiF, d.phiF),
    cF: texteOu(brut.cF, d.cF),
    cuF: texteOu(brut.cuF, d.cuF),
    qG: texteOu(brut.qG, d.qG),
    qQ: texteOu(brut.qQ, d.qQ),
    armature: choixOu(brut.armature, ['acier', 'geosynthetique'] as const, d.armature),
    nbParMetre: texteOu(brut.nbParMetre, d.nbParMetre),
    largeur: texteOu(brut.largeur, d.largeur),
    epaisseur: texteOu(brut.epaisseur, d.epaisseur),
    fy: texteOu(brut.fy, d.fy),
    galvanise: boolOu(brut.galvanise, d.galvanise),
    milieu: choixOu(brut.milieu, ['terrestre', 'eau_douce'] as const, d.milieu),
    dureeVie: texteOu(brut.dureeVie, d.dureeVie),
    repartition: choixOu(brut.repartition, ['uniforme', 'non_uniforme'] as const, d.repartition),
    KsurKa0: texteOu(brut.KsurKa0, d.KsurKa0),
    KsurKaZ0: texteOu(brut.KsurKaZ0, d.KsurKaZ0),
    z0: texteOu(brut.z0, d.z0),
    muPo0: texteOu(brut.muPo0, d.muPo0),
    muPoZ0: texteOu(brut.muPoZ0, d.muPoZ0),
    Tk: texteOu(brut.Tk, d.Tk),
    etaGs: texteOu(brut.etaGs, d.etaGs),
    gammaRd: texteOu(brut.gammaRd, d.gammaRd),
    Rc: texteOu(brut.Rc, d.Rc),
    kpo: texteOu(brut.kpo, d.kpo),
    modeCercle: choixOu(brut.modeCercle, ['recherche', 'impose'] as const, d.modeCercle),
    xc: texteOu(brut.xc, d.xc),
    yc: texteOu(brut.yc, d.yc),
    R: texteOu(brut.R, d.R),
    methodeClassique: boolOu(brut.methodeClassique, d.methodeClassique),
    FminRupture: texteOu(brut.FminRupture, d.FminRupture),
    FminArrachement: texteOu(brut.FminArrachement, d.FminArrachement),
    FminGlissement: texteOu(brut.FminGlissement, d.FminGlissement),
    FminRenversement: texteOu(brut.FminRenversement, d.FminRenversement),
    FminPortance: texteOu(brut.FminPortance, d.FminPortance),
    FminStabilite: texteOu(brut.FminStabilite, d.FminStabilite),
  };
}
