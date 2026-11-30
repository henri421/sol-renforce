/**
 * Mur en sol renforce a parement vertical : noyau de verification.
 *
 * 2e generation : EN 1997-3:2025, clause 9 et annexe F (9.3.4 corrosion, 9.5.4 arrachement,
 * 9.6 et tableau 9.4) ; clauses 5 et 7 pour le glissement, la portance et le basculement ;
 * clause 4 et F.3.1 pour la stabilite generale et mixte.
 * 1re generation : EN 1997-1:2004 (DA1, DA2, DA3, EQU) pour l'externe et la stabilite ;
 * coefficients internes saisis par l'utilisateur (aucune valeur dans la norme).
 *
 * Unites : m, kN/m (par metre de parement), kPa, kN/m3 ; mm, mm2 et MPa pour les armatures ;
 * angles en degres dans les donnees. Repere : x horizontal vers l'arriere du massif,
 * pied du parement en (0 ; 0), base du massif a y = 0.
 *
 * Squelette (T0) : types imposes par PLAN.md, fonctions a ecrire.
 */
import type {
  Approche,
  Approche2e,
  Cercle,
  ClasseConsequences,
  CombinaisonStabilite,
  CoucheTalus,
  DonneesBishop,
  Renfort,
  ResultatCercle,
  Risque,
  Combinaison,
} from 'sol-ec7';
import {
  analyserCercle,
  combinaisons1g,
  combinaisons2g,
  combinaisonsStabilite1g,
  combinaisonsStabilite2g,
  kCoulomb,
  kRankine,
  profil1g,
  profil2g,
  portanceDrainee1g,
  portanceDrainee2g,
  portanceNonDrainee1g,
  portanceNonDrainee2g,
  profilAnb2022,
  rechercherCercleCritique,
  coinCritique,
  repartitionCoin,
  type DonneesCoin,
  type Profil1g,
} from 'sol-ec7';

/** Un lit saisi : sa cote et la longueur de son armature (tableau des lits). */
export interface LitSaisi {
  /** Cote du lit au-dessus de la base (m), 0 < h < H. */
  h: number;
  /** Longueur de l'armature depuis le parement (m), > 0. */
  L: number;
}

/** Point de la crete : x depuis le parement vers le remblai, y au-dessus de la tete du massif (m). */
export interface PointCrete {
  x: number;
  y: number;
}

/** Ecart minimal entre deux lits (m). */
const ECART_MIN_LITS = 0.05;

export interface Geometrie {
  /** Hauteur du massif, de la base a la crete (m). */
  H: number;
  /**
   * Longueur des armatures (m) : uniforme, ou celle du lit le plus bas si `Lcrete` est saisie.
   * La stabilite externe prend le massif de largeur L (le plus court si les longueurs croissent).
   */
  L: number;
  /** Longueur du lit le plus haut (m) ; variation lineaire de L (lit bas) a Lcrete. Absente : uniforme. */
  Lcrete?: number;
  /** Encastrement : cote du terrain devant le parement, 0 <= D < H (m). */
  D: number;
  /** Hauteur du premier lit au-dessus de la base (m). */
  premierLit: number;
  /** Espacement vertical des lits, uniforme (m). */
  Sv: number;
  /**
   * Tableau des lits. Present, il prime sur `premierLit`, `Sv`, `L` et `Lcrete`, qui restent le
   * generateur du tableau (`litsDepuisGenerateur`). La stabilite externe prend alors le massif
   * de largeur egale a la longueur du lit le plus bas.
   */
  lits?: LitSaisi[];
  /**
   * Crete du remblai au-dessus de la tete du massif, en polyligne : premier point (0 ; 0), x
   * croissants, y >= 0 ; prolongee horizontalement au-dela du dernier point. Absente, ou toute a
   * y = 0 : crete horizontale (calcul de Rankine d'origine).
   */
  crete?: PointCrete[];
  /**
   * Fruit du parement : angle omega sur la verticale (degres, 0 a 20). Le parement penche vers le
   * remblai : son pied est en x = 0, sa tete en x = H tan omega ; chaque lit part du parement a sa
   * cote (x = h tan omega) et sa longueur est comptee depuis ce point. Le dos du massif est vertical,
   * au bout du lit le plus bas. Absent ou 0 : parement vertical (calcul d'origine).
   */
  fruit?: number;
}

export interface Remblai {
  gamma: number;
  phiDeg: number;
}

export interface SolFondation {
  gamma: number;
  drainage: 'draine' | 'non_draine';
  phiDeg?: number;
  c?: number;
  cu?: number;
}

/** Feuillards d'acier (terre armee) ; gravite coherente (F.3.2). */
export interface ArmatureAcier {
  type: 'acier';
  /** Nombre de feuillards par metre de parement et par lit. */
  nbParMetre: number;
  /** Largeur et epaisseur initiales (mm). */
  largeur: number;
  epaisseur: number;
  /** Limite d'elasticite nominale (MPa). */
  fy: number;
  galvanise: boolean;
  milieu: 'terrestre' | 'eau_douce';
  /** Duree d'utilisation de projet (ans). */
  dureeVie: number;
  /** Repartition de la resistance dans la section (tableau 9.3). */
  repartition: 'uniforme' | 'non_uniforme';
  /** Profil K/Ka : valeur en tete, valeur a z0 et au-dela, z0 (m). */
  KsurKa0: number;
  KsurKaZ0: number;
  z0: number;
  /** Coefficient d'interaction mu_po (9.10) en tete et a z0 et au-dela. */
  muPo0: number;
  muPoZ0: number;
}

/** Nappe geosynthetique ; coin de Rankine (F.3.3). */
export interface ArmatureGeosynthetique {
  type: 'geosynthetique';
  /** Resistance caracteristique a la traction T_k (kN/m). */
  Tk: number;
  /** Facteur de reduction eta_gs (9.2), dans ]0 ; 1]. */
  etaGs: number;
  /** Facteur de modele gamma_Rd,gs (9.17), 2e generation, >= 1. */
  gammaRd: number;
  /** Taux de couverture R_c, dans ]0 ; 1]. */
  Rc: number;
  /** Facteur d'arrachement k_po (9.9), > 0. */
  kpo: number;
}

export type Armature = ArmatureAcier | ArmatureGeosynthetique;

/** 1re generation : diviseurs saisis des resistances internes, > 0. Aucune valeur par defaut. */
export interface CoefficientsInternes1g {
  gRt: number;
  gRpo: number;
}

export interface DonneesMur {
  generation: '1re' | '2e';
  /** 1re generation. */
  profilNormatif: 'recommande' | 'anb2022' | 'lu';
  /** Profil 1re generation fourni par l'app (annexe nationale, lot E) ; prime sur `profilNormatif`. */
  profil1g?: Profil1g;
  risque: Risque;
  approche: Approche;
  coefficientsInternes1g: CoefficientsInternes1g | null;
  /** 2e generation. */
  cc: ClasseConsequences;
  approche2e: Approche2e;
  facteurInterne: 'materiaux' | 'resistances';
  geometrie: Geometrie;
  remblaiRenforce: Remblai;
  remblaiRetenu: Remblai;
  fondation: SolFondation;
  /** Surcharges uniformes sur toute la crete, permanente et variable (kPa). */
  qG: number;
  qQ: number;
  armature: Armature;
  /** Cercle impose pour la stabilite generale et mixte ; null : recherche par combinaison. */
  cercle: Cercle | null;
}

export interface Lit {
  /** Hauteur au-dessus de la base (m). */
  h: number;
  /** Profondeur sous la crete, H - h (m). */
  z: number;
  /** Hauteur d'influence (m). */
  Sv: number;
}

export interface ValeurNommee {
  nom: string;
  valeur: number;
  source: string;
}

export interface ResultatLit extends Lit {
  /** Longueur des armatures du lit (m). */
  L: number;
  /** K de calcul (-). */
  K: number;
  /** Contrainte verticale de calcul au lit (kPa). */
  sigmaV: number;
  /** Effort de calcul dans le lit (kN/m). */
  T: number;
  /** Longueur active et longueur d'ancrage (m). */
  La: number;
  Le: number;
  /** Resistances de calcul a la rupture et a l'arrachement (kN/m). */
  Rt: number;
  Rpo: number;
  tauxRupture: number;
  tauxArrachement: number;
  taux: number;
}

export interface ResultatInterne {
  nom: string;
  Ka: number;
  phi_d: number;
  lits: ResultatLit[];
  tauxMax: number;
  conforme: boolean;
  coefficients: ValeurNommee[];
}

export interface Verification {
  taux: number;
  conforme: boolean;
  detail: Record<string, number>;
}

export interface ResultatExterne {
  nom: string;
  glissement: Verification;
  portance: Verification;
}

export interface ResultatStabilite {
  nom: string;
  cercle: Cercle;
  F: number;
  taux: number;
  conforme: boolean;
  resultat: Extract<ResultatCercle, { valide: true }>;
}

/** Grandeurs du parement incline (valeurs representatives, coefficients a 1), pour la note et le classeur. */
export interface ResultatFruit {
  /** Fruit omega (degres) et abscisse de la tete du parement H tan omega (m). */
  omegaDeg: number;
  xTete: number;
  /** Largeur du massif a la base B (dos vertical au bout du lit le plus bas) et largeur en tete (m). */
  B: number;
  Lc: number;
  /** Poids du massif sans le remblai au-dessus (kN/m) et abscisse de son centre de gravite depuis le pied (m). */
  Wb: number;
  xb: number;
}

/** Grandeurs de la crete non horizontale (valeurs representatives, coefficients a 1), pour la note et le classeur. */
export interface ResultatCrete {
  /** Largeur du massif en tete, de la tete du parement au dos (egale a la largeur sans fruit) ; hauteur du dos fictif H + y(L) (m). */
  L: number;
  Hdos: number;
  /** Poussees (kN/m) et bras de levier au-dessus du pied (m) : poids du retenu, surcharges G et Q. */
  poussees: Poussees;
  /** Remblai au-dessus du massif : aire sous la crete (m2), poids (kN/m), abscisse du centre de gravite (m). */
  aire: number;
  Wc: number;
  xc: number;
  /** Poids du massif sans ce remblai, W0 sans Wc (kN/m). */
  Wb: number;
}

export interface ResultatMur {
  /** Nom du profil de coefficients. */
  profil: string;
  /** Presente seulement si la crete n'est pas horizontale. */
  crete?: ResultatCrete;
  /** Present seulement si le parement est incline (fruit > 0). */
  fruit?: ResultatFruit;
  lits: Lit[];
  /** Acier seulement : perte d'epaisseur par face (mm) et section par feuillard (mm2). */
  section: { deltaE: number; A0: number; Ar: number; rapport: number } | null;
  interne: ResultatInterne[];
  externe: ResultatExterne[];
  /** 1re generation : EQU ; 2e generation : VC2(a) ou VC2(b), le plus defavorable. */
  renversement: { nom: string; Mdst: number; Mstb: number; taux: number; conforme: boolean };
  /** 2e generation seulement (tableau 5.3). */
  excentricite: { eG: number; tauxG: number; eGQ: number; tauxGQ: number; taux: number; conforme: boolean } | null;
  stabilite: ResultatStabilite[];
  gouvernant: { verification: string; combinaison: string; taux: number };
  alertes: string[];
}

const RAD = Math.PI / 180;

/** Nombre au format francais, pour les messages. */
function fr(x: number, decimales = 2): string {
  return x.toFixed(decimales).replace('.', ',');
}

function strictementPositif(v: number, nom: string, unite: string): void {
  if (!(Number.isFinite(v) && v > 0)) {
    throw new Error(`${nom} doit être un nombre strictement positif (${unite}).`);
  }
}

function positifOuNul(v: number, nom: string, unite: string): void {
  if (!(Number.isFinite(v) && v >= 0)) {
    throw new Error(`${nom} doit être un nombre positif ou nul (${unite}).`);
  }
}

/** Angle de frottement saisi en degres : strictement dans ]0 ; 90[. */
function angleSaisi(phiDeg: number, nom: string): void {
  if (!(Number.isFinite(phiDeg) && phiDeg > 0 && phiDeg < 90)) {
    throw new Error(`L'angle de frottement φ ${nom} doit être strictement compris entre 0 et 90 degrés (φ = ${phiDeg}).`);
  }
}

/** Positivite de toutes les grandeurs d'un feuillard d'acier (refus de saisie). */
function verifierAcier(a: ArmatureAcier): void {
  strictementPositif(a.nbParMetre, 'Le nombre de feuillards par mètre n', 'sans unité');
  strictementPositif(a.largeur, 'La largeur b du feuillard', 'mm');
  strictementPositif(a.epaisseur, "L'épaisseur e du feuillard", 'mm');
  strictementPositif(a.fy, "La limite d'élasticité fy", 'MPa');
  strictementPositif(a.dureeVie, "La durée d'utilisation de projet", 'ans');
  strictementPositif(a.KsurKa0, 'Le rapport K/Ka en tête', 'sans unité');
  strictementPositif(a.KsurKaZ0, 'Le rapport K/Ka à z0', 'sans unité');
  strictementPositif(a.z0, 'La profondeur z0', 'm');
  strictementPositif(a.muPo0, 'Le coefficient μpo,0', 'sans unité');
  strictementPositif(a.muPoZ0, 'Le coefficient μpo,z0', 'sans unité');
}

/** Refus de saisie d'une nappe geosynthetique (EN 1997-3:2025, 9.2 et 9.9, 9.17). */
function verifierGeosynthetique(a: ArmatureGeosynthetique): void {
  strictementPositif(a.Tk, 'La résistance caractéristique Tk', 'kN/m');
  if (!(a.etaGs > 0 && a.etaGs <= 1)) {
    throw new Error(`Le facteur de réduction η_gs doit être dans ]0 ; 1] (sans unité) ; valeur saisie : ${a.etaGs}.`);
  }
  if (!(a.Rc > 0 && a.Rc <= 1)) {
    throw new Error(`Le taux de couverture Rc doit être dans ]0 ; 1] (sans unité) ; valeur saisie : ${a.Rc}.`);
  }
  if (!(Number.isFinite(a.gammaRd) && a.gammaRd >= 1)) {
    throw new Error(`Le facteur de modèle γRd,gs doit être supérieur ou égal à 1 (sans unité) ; valeur saisie : ${a.gammaRd}.`);
  }
  strictementPositif(a.kpo, "Le facteur d'arrachement kpo", 'sans unité');
}

/** Refus de saisie de l'ensemble des donnees ; leve au premier defaut, message en francais. */
export function verifierSaisie(d: DonneesMur): void {
  const g = d.geometrie;
  strictementPositif(g.H, 'La hauteur H', 'm');
  verifierCrete(g);
  verifierFruit(g);
  if (g.lits !== undefined) {
    litsTries(g);
  } else {
    strictementPositif(g.L, 'La longueur L des armatures', 'm');
    if (g.Lcrete !== undefined) strictementPositif(g.Lcrete, 'La longueur des armatures en crête', 'm');
    strictementPositif(g.Sv, "L'espacement vertical Sv", 'm');
    strictementPositif(g.premierLit, 'La hauteur du premier lit', 'm');
    if (g.premierLit >= g.H) {
      throw new Error(`La hauteur du premier lit (${g.premierLit} m) doit être inférieure à H (${g.H} m).`);
    }
  }
  if (fruitActif(g) && !(largeurCrete(g) > 0)) {
    throw new Error(
      `Le dos du massif (x = ${fr(largeurMassif(g))} m) doit se trouver en arrière de la tête du parement (x = ${fr(g.H * tanFruit(g))} m) : allonger les lits ou réduire le fruit.`,
    );
  }
  if (!(Number.isFinite(g.D) && g.D >= 0 && g.D < g.H)) {
    throw new Error(`L'encastrement D doit être positif ou nul et inférieur à H (${g.H} m) : valeur saisie ${g.D} m.`);
  }

  for (const [nom, s] of [
    ['du remblai renforcé', d.remblaiRenforce],
    ['du remblai retenu', d.remblaiRetenu],
  ] as const) {
    strictementPositif(s.gamma, `Le poids volumique γ ${nom}`, 'kN/m3');
    angleSaisi(s.phiDeg, nom);
  }

  const f = d.fondation;
  strictementPositif(f.gamma, 'Le poids volumique γ de la fondation', 'kN/m3');
  if (f.drainage === 'draine') {
    if (f.phiDeg === undefined) throw new Error("La fondation drainée exige l'angle de frottement φ' de la fondation.");
    angleSaisi(f.phiDeg, 'de la fondation');
    positifOuNul(f.c ?? 0, "La cohésion c' de la fondation", 'kPa');
  } else {
    strictementPositif(f.cu ?? Number.NaN, 'La cohésion non drainée c_u de la fondation', 'kPa');
  }

  positifOuNul(d.qG, 'La surcharge permanente qG', 'kPa');
  positifOuNul(d.qQ, 'La surcharge variable qQ', 'kPa');

  if (d.armature.type === 'acier') verifierAcier(d.armature);
  else verifierGeosynthetique(d.armature);

  if (d.generation === '1re') {
    const c = d.coefficientsInternes1g;
    if (c === null) {
      throw new Error("Les coefficients internes de 1re génération (γRt, γRpo) doivent être saisis : aucune valeur par défaut dans la norme.");
    }
    strictementPositif(c.gRt, 'Le coefficient interne γRt', 'sans unité');
    strictementPositif(c.gRpo, 'Le coefficient interne γRpo', 'sans unité');
  }
}

/** Refus d'une crete mal saisie (premier point (0 ; 0), x croissants, cotes positives ou nulles). */
function verifierCrete(g: Geometrie): void {
  const c = g.crete;
  if (c === undefined) return;
  if (c.length === 0) throw new Error('La crête est vide : saisir au moins le point (0 ; 0) ou la supprimer.');
  c.forEach((p, k) => {
    if (!(Number.isFinite(p.x) && Number.isFinite(p.y))) {
      throw new Error(`Le point ${k + 1} de la crête est illisible (x et y doivent être des nombres).`);
    }
    if (p.y < 0) {
      throw new Error(`La cote du point ${k + 1} de la crête (${fr(p.y)} m) doit être positive ou nulle : la crête est au-dessus de la tête du massif.`);
    }
  });
  if (c[0].x !== 0 || c[0].y !== 0) {
    throw new Error('Le premier point de la crête doit être (0 ; 0), à la tête du parement.');
  }
  for (let k = 1; k < c.length; k++) {
    if (!(c[k].x > c[k - 1].x)) {
      throw new Error(`Les abscisses de la crête doivent être strictement croissantes (point ${k + 1} : x = ${fr(c[k].x)} m).`);
    }
  }
}

/** Fruit maximal du parement (degres) : au-dela, l'ouvrage est une pente renforcee. */
const FRUIT_MAX = 20;

/** Refus d'un fruit mal saisi (de 0 a 20 degres). */
function verifierFruit(g: Geometrie): void {
  if (g.fruit === undefined) return;
  if (!Number.isFinite(g.fruit) || g.fruit < 0) {
    throw new Error(`Le fruit du parement doit être compris entre 0° et ${FRUIT_MAX}° sur la verticale ; valeur saisie : ${g.fruit}.`);
  }
  if (g.fruit > FRUIT_MAX) {
    throw new Error(`Le fruit du parement (${fr(g.fruit, 1)}°) est trop grand : au-delà de ${FRUIT_MAX}°, l'ouvrage est une pente renforcée (à venir).`);
  }
}

/** Vrai si le parement est incline (fruit saisi et non nul) ; sinon, chemin d'origine. */
export function fruitActif(g: Geometrie): boolean {
  return g.fruit !== undefined && g.fruit > 0;
}

/** tan omega du fruit, 0 sans fruit. */
export function tanFruit(g: Geometrie): number {
  return fruitActif(g) ? Math.tan((g.fruit ?? 0) * RAD) : 0;
}

/** Abscisse du parement a la cote h (m depuis le pied) : h tan omega, 0 sans fruit. */
export function abscisseParement(g: Geometrie, h: number): number {
  return h * tanFruit(g);
}

/**
 * Crete « talus d'angle beta (degres) sur une longueur horizontale, puis palier » : points (0 ; 0),
 * (Lt ; Lt tan beta) et, si le palier est non nul, (Lt + Lp ; Lt tan beta).
 */
export function creteTalusPalier(betaDeg: number, longueurTalus: number, palier: number): PointCrete[] {
  const y = longueurTalus * Math.tan(betaDeg * RAD);
  const c: PointCrete[] = [{ x: 0, y: 0 }, { x: longueurTalus, y }];
  if (palier > 0) c.push({ x: longueurTalus + palier, y });
  return c;
}

/** Vrai si la crete est saisie et n'est pas partout a y = 0 (sinon : chemin d'origine). */
export function creteNonPlate(g: Geometrie): boolean {
  return g.crete !== undefined && g.crete.some((p) => p.y !== 0);
}

/** Cote de la crete en x (interpolation lineaire, prolongee horizontalement), 0 si absente. */
export function hauteurCrete(g: Geometrie, x: number): number {
  const c = g.crete;
  if (c === undefined || x <= 0) return 0;
  for (let i = 0; i + 1 < c.length; i++) {
    if (x <= c[i + 1].x) return c[i].y + ((c[i + 1].y - c[i].y) * (x - c[i].x)) / (c[i + 1].x - c[i].x);
  }
  return c[c.length - 1].y;
}

/** Maximum de la cote de la crete sur [0 ; X] : atteint a un sommet ou en X (polyligne). */
export function maxCrete(g: Geometrie, X: number): number {
  const c = g.crete;
  if (c === undefined) return 0;
  let m = hauteurCrete(g, X);
  for (const p of c) if (p.x <= X && p.y > m) m = p.y;
  return m;
}

/** Aire sous la crete entre 0 et X (m2) et abscisse de son centre de gravite (m depuis le parement). */
export function aireCrete(g: Geometrie, X: number): { aire: number; xg: number } {
  const c = g.crete;
  if (c === undefined || X <= 0) return { aire: 0, xg: X / 2 };
  const xs = [0, ...c.map((p) => p.x).filter((x) => x > 0 && x < X), X];
  let aire = 0;
  let moment = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i];
    const b = xs[i + 1];
    const ya = hauteurCrete(g, a);
    const yb = hauteurCrete(g, b);
    const w = b - a;
    const A = ((ya + yb) / 2) * w;
    // Trapeze : centre de gravite a a + w (ya + 2 yb) / (3 (ya + yb)) ; rectangle si ya + yb = 0.
    const xg = ya + yb > 0 ? a + (w * (ya + 2 * yb)) / (3 * (ya + yb)) : a + w / 2;
    aire += A;
    moment += A * xg;
  }
  return { aire, xg: aire > 0 ? moment / aire : X / 2 };
}

/**
 * Tableau des lits verifie et trie par cote croissante. Refus (message en francais) : aucun lit,
 * cote ou longueur illisible, cote hors de ]0 ; H[, longueur nulle ou negative, deux lits a moins
 * de 0,05 m l'un de l'autre.
 */
function litsTries(g: Geometrie): LitSaisi[] {
  const lits = g.lits ?? [];
  if (lits.length === 0) throw new Error('Le tableau des lits est vide : saisir au moins un lit.');
  lits.forEach((l, k) => {
    const n = k + 1;
    if (!(Number.isFinite(l.h) && l.h > 0 && l.h < g.H)) {
      throw new Error(`La cote du lit ${n} (${fr(l.h)} m) doit être comprise strictement entre 0 et H (${fr(g.H)} m).`);
    }
    if (!(Number.isFinite(l.L) && l.L > 0)) {
      throw new Error(`La longueur du lit ${n} (${fr(l.L)} m) doit être strictement positive.`);
    }
  });
  const tries = [...lits].sort((u, v) => u.h - v.h);
  for (let k = 1; k < tries.length; k++) {
    if (tries[k].h - tries[k - 1].h < ECART_MIN_LITS - 1e-9) {
      throw new Error(
        `Deux lits sont à moins de ${fr(ECART_MIN_LITS)} m l'un de l'autre (h = ${fr(tries[k - 1].h, 3)} m et ${fr(tries[k].h, 3)} m).`,
      );
    }
  }
  return tries;
}

/** Cotes des lits du generateur : h_k = premierLit + k·Sv tant que h_k < H. */
function hauteursGenerateur(g: Geometrie): number[] {
  strictementPositif(g.H, 'La hauteur H', 'm');
  strictementPositif(g.Sv, "L'espacement vertical Sv", 'm');
  strictementPositif(g.premierLit, 'La hauteur du premier lit', 'm');
  const hs: number[] = [];
  for (let k = 0; ; k++) {
    const h = g.premierLit + k * g.Sv;
    if (h >= g.H - 1e-9) break;
    hs.push(h);
  }
  return hs;
}

/** Longueur du generateur au lit h : L uniforme, ou lineaire de L (lit bas) a Lcrete (lit haut). */
function longueurGenerateur(g: Geometrie, hs: number[], h: number): number {
  if (g.Lcrete === undefined) return g.L;
  const bas = hs[0];
  const haut = hs[hs.length - 1];
  if (!(haut > bas)) return g.L;
  return g.L + ((g.Lcrete - g.L) * (h - bas)) / (haut - bas);
}

/** Les lits du generateur (premier lit, S_v, L, L_crete), exactement ceux du calcul sans tableau. */
export function litsDepuisGenerateur(g: Geometrie): LitSaisi[] {
  const hs = hauteursGenerateur(g);
  return hs.map((h) => ({ h, L: longueurGenerateur(g, hs, h) }));
}

/**
 * Largeur du massif de la stabilite externe : L, ou la longueur du lit le plus bas si un tableau
 * des lits est saisi.
 */
export function largeurMassif(g: Geometrie): number {
  const L = g.lits === undefined ? g.L : litsTries(g)[0].L;
  if (!fruitActif(g)) return L;
  // Parement incline : le lit le plus bas part du parement a h tan omega ; le dos vertical est a son bout.
  const h0 = g.lits === undefined ? hauteursGenerateur(g)[0] : litsTries(g)[0].h;
  return abscisseParement(g, h0) + L;
}

/** Largeur du massif en tete : de la tete du parement au dos vertical (egale a la largeur sans fruit). */
export function largeurCrete(g: Geometrie): number {
  return largeurMassif(g) - g.H * tanFruit(g);
}

/**
 * Longueur des armatures du lit a la hauteur h : celle du tableau des lits s'il est saisi
 * (interpolation lineaire entre deux lits pour une cote qui n'en est pas une) ; sinon L uniforme,
 * ou interpolation lineaire de L (lit le plus bas) a Lcrete (lit le plus haut).
 */
export function longueurLit(g: Geometrie, h: number): number {
  if (g.lits !== undefined) {
    const t = litsTries(g);
    const exact = t.find((l) => Math.abs(l.h - h) < 1e-9);
    if (exact !== undefined) return exact.L;
    if (h <= t[0].h) return t[0].L;
    if (h >= t[t.length - 1].h) return t[t.length - 1].L;
    const k = t.findIndex((l) => l.h > h);
    const u = t[k - 1];
    const v = t[k];
    return u.L + ((v.L - u.L) * (h - u.h)) / (v.h - u.h);
  }
  if (g.Lcrete === undefined) return g.L;
  return longueurGenerateur(g, hauteursGenerateur(g), h);
}

/**
 * Positions des lits : le tableau des lits s'il est saisi, sinon h_k = premierLit + k·Sv tant
 * que h_k < H (PLAN.md, lits). Hauteur d'influence : de la base (lit du bas) ou du milieu avec le
 * lit inferieur, jusqu'au milieu avec le lit superieur ou jusqu'a la crete (lit du haut). Les
 * hauteurs d'influence de tous les lits font H ; la demi-somme evite de compter deux fois un lit.
 */
export function positionsLits(g: Geometrie): Lit[] {
  strictementPositif(g.H, 'La hauteur H', 'm');
  const hs = g.lits === undefined ? hauteursGenerateur(g) : litsTries(g).map((l) => l.h);
  return hs.map((h, k) => {
    const bas = k === 0 ? 0 : (hs[k - 1] + h) / 2;
    const haut = k === hs.length - 1 ? g.H : (h + hs[k + 1]) / 2;
    return { h, z: g.H - h, Sv: haut - bas };
  });
}

/**
 * Facteur de perte kcc (EN 1997-3:2025, tableau 9.3) : valeurs pour e <= 6 mm, 1,0 pour
 * e >= 12 mm, interpolation lineaire entre les deux.
 */
export function facteurKcc(a: ArmatureAcier): number {
  verifierAcier(a);
  const uniforme = a.repartition === 'uniforme';
  const k6 = a.galvanise ? (uniforme ? 1.7 : 2.0) : uniforme ? 2.5 : 3.0;
  const e = a.epaisseur;
  if (e <= 6) return k6;
  if (e >= 12) return 1.0;
  return k6 + ((1.0 - k6) * (e - 6)) / 6;
}

/**
 * Perte d'epaisseur par face Δe, en mm (EN 1997-3:2025, 9.3.4 et tableau 9.2) :
 * Δe = kcc·max(A·T^n − ez ; 0) en µm. A, n et ez viennent du tableau 9.2 ; T est la
 * duree d'utilisation de projet en ans.
 */
export function perteEpaisseur(a: ArmatureAcier): number {
  verifierAcier(a);
  const terrestre = a.milieu === 'terrestre';
  const A = terrestre ? 25 : 40;
  let n: number;
  if (a.galvanise) n = terrestre ? 0.65 : 0.6;
  else n = terrestre ? 0.8 : 0.75;
  const ez = a.galvanise ? 70 : 0;
  const microns = facteurKcc(a) * Math.max(A * Math.pow(a.dureeVie, n) - ez, 0);
  return microns / 1000;
}

/**
 * Section reduite d'un feuillard (EN 1997-3:2025, 9.3.4) : Ar = (b − 2Δe)(e − 2Δe), en mm2,
 * avec la perte sur tout le pourtour ; A0 = b·e. Le rapport Ar/A0 sert au refus à 50 %.
 */
export function sectionReduite(a: ArmatureAcier): { A0: number; Ar: number; rapport: number } {
  verifierAcier(a);
  const de = perteEpaisseur(a);
  const A0 = a.largeur * a.epaisseur;
  const Ar = (a.largeur - 2 * de) * (a.epaisseur - 2 * de);
  return { A0, Ar, rapport: Ar / A0 };
}

/**
 * Longueur active, depuis le parement (m) : acier, 0,6·h si h <= H/2, sinon 0,3·H (gravite
 * coherente, FHWA) ; geosynthetique, h·tan(45° − φr/2) (coin de Rankine). phiDeg est la
 * valeur caracteristique de φr.
 */
export function longueurActive(a: Armature, H: number, h: number, phiDeg: number): number {
  strictementPositif(H, 'La hauteur H', 'm');
  strictementPositif(h, 'La hauteur du lit h', 'm');
  if (a.type === 'acier') {
    verifierAcier(a);
    return h <= H / 2 ? 0.6 * h : 0.3 * H;
  }
  angleSaisi(phiDeg, 'du remblai renforcé');
  return h * Math.tan((45 - phiDeg / 2) * RAD);
}

/**
 * Valeurs par defaut de la gravite coherente (feuillards d'acier), FHWA-NHI-10-024 :
 * K/Ka en tete 1,7 ; K/Ka a z0 et au-dela 1,2 ; z0 = 6 m ; μpo,0 = min(2 ; 1,2 + log10 Cu) ;
 * μpo,z0 = tan φr. Chaque valeur porte sa source.
 */
export function defautsGraviteCoherente(
  phiRemblaiDeg: number,
  Cu = 4,
): {
  KsurKa0: ValeurNommee;
  KsurKaZ0: ValeurNommee;
  z0: ValeurNommee;
  muPo0: ValeurNommee;
  muPoZ0: ValeurNommee;
} {
  angleSaisi(phiRemblaiDeg, 'du remblai renforcé');
  strictementPositif(Cu, 'Le coefficient d uniformité Cu', 'sans unité');
  const src = 'FHWA-NHI-10-024, valeur par défaut de la gravité cohérente';
  return {
    KsurKa0: { nom: 'K/Ka en tête', valeur: 1.7, source: `${src}` },
    KsurKaZ0: { nom: 'K/Ka à z0 et au-delà', valeur: 1.2, source: `${src}` },
    z0: { nom: 'z0', valeur: 6, source: `${src}` },
    muPo0: {
      nom: 'μpo,0',
      valeur: Math.min(2, 1.2 + Math.log10(Cu)),
      source: `${src} : μpo,0 = min(2 ; 1,2 + log10 Cu), Cu = ${fr(Cu, 1)}`,
    },
    muPoZ0: { nom: 'μpo,z0', valeur: Math.tan(phiRemblaiDeg * RAD), source: `${src} : μpo,z0 = tan φr` },
  };
}

/** Jeu d'une combinaison interne, coefficients resolus. */
interface JeuInterne {
  nom: string;
  /** Actions de calcul sur le poids et la surcharge du massif (gamma_G,dst, gamma_Q,dst). */
  gGdst: number;
  gQdst: number;
  /** Action stabilisatrice gamma_G,stb, pour sigma_v,res. */
  gGstb: number;
  /** gamma_phi de Ka et de l'arrachement, et gamma_phi,po. */
  gPhi: number;
  gPhiPo: number;
  /** gamma de la rupture et gamma_R,po de l'arrachement. */
  gRt: number;
  gRpo: number;
  coefficients: ValeurNommee[];
}

const SRC_SAISI = "saisi par l'utilisateur (aucune valeur dans la norme)";
const GAMMA_M0 = 1.0;
const SRC_M0 = 'EN 1993-1-1, valeur recommandée, renvoyée par EN 1997-3:2025, tableau 9.4';
const GAMMA_M_GS = 1.25;
const SRC_M_GS = 'EN 1997-3:2025, tableau 9.4, valeur recommandée (γM,gs)';
const GAMMA_R_PO_RES = 1.25;
const SRC_R_PO_RES = 'EN 1997-3:2025, tableau 9.4, valeur recommandée, sans k_R';
const SRC_R_PO_MAT = 'EN 1997-3:2025, tableau 9.4, approche par les matériaux, sans coefficient';

/**
 * Diviseur de rupture de 2e generation, approche par les materiaux (tableau 9.4) : acier
 * gamma_M0 = 1,00 ; geosynthetique gamma_Rd,gs x gamma_M,gs = gamma_Rd,gs x 1,25.
 */
function rupture2g(a: Armature): ValeurNommee {
  return a.type === 'acier'
    ? { nom: 'γRt', valeur: GAMMA_M0, source: SRC_M0 }
    : { nom: 'γRt', valeur: a.gammaRd * GAMMA_M_GS, source: `${SRC_M_GS} × γRd,gs saisi` };
}

/**
 * Jeux des combinaisons internes : 1re generation, celles de combinaisons1g (gamma_Rt et
 * gamma_R,po saisis) ; 2e generation, VC3 + M2 (approche par les materiaux) ou VC1 (approche
 * par les resistances, gamma_R,po = 1,25 sans k_R, clause 9.6 et tableau 9.4).
 */
function jeuxInternes(d: DonneesMur): JeuInterne[] {
  const a = d.armature;
  if (d.generation === '1re') {
    const c = d.coefficientsInternes1g;
    if (c === null) {
      throw new Error("Les coefficients internes de 1re génération (γRt, γRpo) doivent être saisis : aucune valeur par défaut dans la norme.");
    }
    const p = profil1gDe(d);
    return combinaisons1g(d.approche, p).map((cb) => ({
      nom: cb.nom,
      gGdst: cb.geotechnique.gG_dst.valeur,
      gQdst: cb.geotechnique.gQ_dst.valeur,
      gGstb: cb.geotechnique.gG_stb.valeur,
      gPhi: cb.sol.gPhi.valeur,
      gPhiPo: cb.sol.gPhi.valeur,
      gRt: c.gRt,
      gRpo: c.gRpo,
      coefficients: [
        { nom: 'γφ', valeur: cb.sol.gPhi.valeur, source: cb.sol.gPhi.source },
        { nom: 'γRt', valeur: c.gRt, source: SRC_SAISI },
        { nom: 'γR,po', valeur: c.gRpo, source: SRC_SAISI },
      ],
    }));
  }

  const p2 = profil2g();
  const rupture = rupture2g(a);

  if (d.facteurInterne === 'materiaux') {
    const cb = combinaisonsStabilite2g(d.cc, p2)[0];
    return [{
      nom: cb.nom,
      gGdst: cb.actions.gG_dst.valeur,
      gQdst: cb.actions.gQ_dst.valeur,
      gGstb: cb.actions.gG_stb.valeur,
      gPhi: cb.sol.gPhi.valeur,
      gPhiPo: cb.sol.gPhi.valeur,
      gRt: rupture.valeur,
      gRpo: 1,
      coefficients: [
        { nom: 'γφ', valeur: cb.sol.gPhi.valeur, source: cb.sol.gPhi.source },
        { nom: 'γRt', valeur: rupture.valeur, source: rupture.source },
        { nom: 'γR,po', valeur: 1, source: SRC_R_PO_MAT },
      ],
    }];
  }

  const cb = combinaisons2g('a+b', d.cc, p2)[0];
  return [{
    nom: 'VC1',
    gGdst: cb.geotechnique.gG_dst.valeur,
    gQdst: cb.geotechnique.gQ_dst.valeur,
    gGstb: cb.geotechnique.gG_stb.valeur,
    gPhi: cb.sol.gPhi.valeur,
    gPhiPo: cb.sol.gPhi.valeur,
    gRt: rupture.valeur,
    gRpo: GAMMA_R_PO_RES,
    coefficients: [
      { nom: 'γφ', valeur: cb.sol.gPhi.valeur, source: cb.sol.gPhi.source },
      { nom: 'γRt', valeur: rupture.valeur, source: rupture.source },
      { nom: 'γR,po', valeur: GAMMA_R_PO_RES, source: SRC_R_PO_RES },
    ],
  }];
}

/** Diviseurs d'un jeu de resistances : sigma_v,res (gamma_G,stb), gamma_phi,po, gamma_Rt, gamma_R,po. */
interface JeuResistances {
  gGstb: number;
  gPhiPo: number;
  gRt: number;
  gRpo: number;
}

/**
 * Resistances de calcul d'un lit a la profondeur z, pour une longueur d'ancrage Le (kN/m) :
 * Rt (9.5.2 et 9.6) et Rpo (9.8 a 9.10 pour l'acier, 9.19 a 9.21 pour le geosynthetique).
 * Rt ne depend pas de Le. Rpo est lineaire en Le : Rpo(Le = 1) est le rpo par metre ancre
 * de la stabilite generale (T5), sans duplication de la formule.
 */
function resistancesLit(d: DonneesMur, j: JeuResistances, z: number, Le: number): { Rt: number; Rpo: number } {
  const a = d.armature;
  const phiR = d.remblaiRenforce.phiDeg;
  const sigmaRes = j.gGstb * (d.remblaiRenforce.gamma * z + d.qG);
  if (a.type === 'acier') {
    const section = sectionReduite(a);
    const Rt = (a.nbParMetre * section.Ar * a.fy) / 1000 / j.gRt;
    const mu = a.muPo0 + ((a.muPoZ0 - a.muPo0) * Math.min(z, a.z0)) / a.z0;
    const Rpo = (a.nbParMetre * 2 * (a.largeur / 1000) * Le * (mu / j.gPhiPo) * sigmaRes) / j.gRpo;
    return { Rt, Rpo };
  }
  const Rt = (a.etaGs * a.Tk) / j.gRt;
  const Rpo = (2 * a.Rc * Le * a.kpo * (Math.tan(phiR * RAD) / j.gPhiPo) * sigmaRes) / j.gRpo;
  return { Rt, Rpo };
}

/**
 * Calcul d'un lit (EN 1997-3:2025, 9.5 et 9.6) : K, sigma_v, T, longueurs, Rt, Rpo et taux.
 * Le taux du lit est le plus defavorable de la rupture et de l'arrachement ; sans ancrage
 * (Le = 0), Rpo = 0 et le taux d'arrachement est infini.
 */
function calculerInterne(d: DonneesMur, j: JeuInterne): ResultatInterne {
  const g = d.geometrie;
  const a = d.armature;
  const phiR = d.remblaiRenforce.phiDeg;
  const gamma = d.remblaiRenforce.gamma;
  // Angle de calcul phi_d = atan(tan phi_r / gamma_phi) et Ka = tan²(45° − phi_d/2) ; parement
  // incline : Ka de Coulomb (dos incline vers le remblai, delta = 0, terre-plein horizontal).
  const phiD = Math.atan(Math.tan(phiR * RAD) / j.gPhi);
  const Ka = fruitActif(g) ? kCoulomb({ phi: phiD, delta: 0, beta: 0, lambda: (g.fruit ?? 0) * RAD }) : kRankine(phiD);
  const tanW = tanFruit(g);

  const lits = positionsLits(g).map((lit): ResultatLit => {
    const z = lit.z;
    // Crete non horizontale : hauteur de remblai prise au maximum de la crete sur la longueur du lit
    // (regle sure, plus forte contrainte verticale que sous le seul remblai du massif).
    const Llit0 = longueurLit(g, lit.h);
    // Le lit part du parement a z tan(omega) en arriere de la tete : la crete se compte depuis la tete.
    const zCrete = z + maxCrete(g, Llit0 - z * tanW);
    const sigmaV = j.gGdst * (gamma * zCrete + d.qG) + j.gQdst * d.qQ;
    let K = Ka;
    if (a.type === 'acier') {
      const kz = a.KsurKa0 + ((a.KsurKaZ0 - a.KsurKa0) * Math.min(z, a.z0)) / a.z0;
      K = Ka * kz;
    }
    const T = K * sigmaV * lit.Sv;
    const La = longueurActive(a, g.H, lit.h, phiR);
    const Llit = longueurLit(g, lit.h);
    const Le = Math.max(0, Llit - La);
    const { Rt, Rpo } = resistancesLit(d, j, z, Le);

    const tauxRupture = T / Rt;
    const tauxArrachement = Rpo > 0 ? T / Rpo : Number.POSITIVE_INFINITY;
    return {
      ...lit,
      L: Llit,
      K,
      sigmaV,
      T,
      La,
      Le,
      Rt,
      Rpo,
      tauxRupture,
      tauxArrachement,
      taux: Math.max(tauxRupture, tauxArrachement),
    };
  });

  const tauxMax = Math.max(...lits.map((l) => l.taux));
  return {
    nom: j.nom,
    Ka,
    phi_d: phiD / RAD,
    lits,
    tauxMax,
    conforme: tauxMax <= 1,
    coefficients: j.coefficients,
  };
}

/** Nom du profil de coefficients retenu (1re generation : recommande ou ANB 2022 ; 2e : profil2g). */
function nomProfil(d: DonneesMur): string {
  if (d.generation === '2e') return profil2g().nom;
  return profil1gDe(d).nom;
}

/** Profil 1re generation retenu : fourni par l'app (annexe), sinon recommande ou ANB 2022 (classe de risque saisie). */
function profil1gDe(d: DonneesMur): Profil1g {
  return d.profil1g ?? (d.profilNormatif === 'anb2022' ? profilAnb2022(d.risque) : profil1g());
}

/** Coefficients resolus d'une combinaison de stabilite externe. */
interface ComboExterne {
  nom: string;
  gGdst: number;
  gGstb: number;
  gQdst: number;
  gPhi: number;
  gC: number;
  gCu: number;
  gRv: number;
  gRh: number;
}

function versCombo(cb: Combinaison): ComboExterne {
  return {
    nom: cb.nom,
    gGdst: cb.geotechnique.gG_dst.valeur,
    gGstb: cb.geotechnique.gG_stb.valeur,
    gQdst: cb.geotechnique.gQ_dst.valeur,
    gPhi: cb.sol.gPhi.valeur,
    gC: cb.sol.gC.valeur,
    gCu: cb.sol.gCu.valeur,
    gRv: cb.resistance.gRv.valeur,
    gRh: cb.resistance.gRh.valeur,
  };
}

function combinaisonsExternes(d: DonneesMur): ComboExterne[] {
  if (d.generation === '1re') {
    const p = profil1gDe(d);
    // Leve si le profil impose une autre approche (ANB 2022 : DA1), comme pour la stabilite generale.
    combinaisonsStabilite1g(d.approche, p);
    return combinaisons1g(d.approche, p).map(versCombo);
  }
  return combinaisons2g(d.approche2e, d.cc, profil2g()).map(versCombo);
}

/** Poussees horizontales du remblai retenu (kN/m) et leurs bras de levier au-dessus du pied (m). */
export interface Poussees {
  PG1: number;
  PG2: number;
  PQ: number;
  brasG1: number;
  brasG2: number;
  brasQ: number;
}

const memoPoussees = new Map<string, Poussees>();

/**
 * Poussee d'une crete non horizontale par la methode des coins d'essai (sol-ec7) : dos fictif
 * vertical a x = largeur du massif, de hauteur H + y(largeur), delta = 0, c = 0, terrain = la crete
 * au-dela du dos, translatee. Les surcharges sont des bandes sur tout le terrain ; chacune est
 * comptee en ajoutant sa charge au cas precedent (sol seul, + qG, + qQ), la difference etant la
 * poussee de la surcharge (le coin critique depend de la charge). Point d'application : repartition
 * des coins le long du dos (sol-ec7).
 */
function pousseesCoins(d: DonneesMur, gammaPhi: number): Poussees {
  const g = d.geometrie;
  // Dos vertical a la largeur en tete (de la tete du parement) : la crete se compte depuis la tete.
  const L = largeurCrete(g);
  const clef = JSON.stringify([g.H, L, g.crete, d.remblaiRetenu, gammaPhi, d.qG, d.qQ]);
  const connu = memoPoussees.get(clef);
  if (connu !== undefined) return connu;
  const Hdos = g.H + hauteurCrete(g, L);
  const phi = Math.atan(Math.tan(d.remblaiRetenu.phiDeg * RAD) / gammaPhi);
  const terrain = [{ x: 0, y: Hdos }, ...(g.crete ?? []).filter((p) => p.x > L).map((p) => ({ x: p.x - L, y: g.H + p.y }))];
  const cas = (q: number): { P: number; M: number } => {
    const dc: DonneesCoin = {
      H: Hdos,
      lambda: 0,
      terrain,
      gamma: d.remblaiRetenu.gamma,
      phi,
      c: 0,
      delta: 0,
      mode: 'actif',
      ...(q > 0 ? { bandes: [{ x0: 0, x1: 1e4, q }] } : {}),
    };
    const P = coinCritique(dc).Ph;
    const r = repartitionCoin(dc);
    return { P, M: P * (Hdos - r.zPh) };
  };
  const c0 = cas(0);
  const c1 = d.qG > 0 ? cas(d.qG) : c0;
  const c2 = d.qQ > 0 ? cas(d.qG + d.qQ) : c1;
  const bras = (a: { P: number; M: number }, b: { P: number; M: number }): number =>
    b.P - a.P > 1e-12 ? (b.M - a.M) / (b.P - a.P) : Hdos / 2;
  const r: Poussees = {
    PG1: c0.P,
    PG2: c1.P - c0.P,
    PQ: c2.P - c1.P,
    brasG1: c0.P > 0 ? c0.M / c0.P : Hdos / 3,
    brasG2: bras(c0, c1),
    brasQ: bras(c1, c2),
  };
  memoPoussees.set(clef, r);
  return r;
}

/**
 * Poussee horizontale du remblai retenu, coin de Rankine (PLAN.md, stabilite externe) :
 * tan phi_b,d = tan phi_b / gammaPhi ; PG1 = ½ Ka,b γb H² ; PG2 = Ka,b qG H ; PQ = Ka,b qQ H.
 * Crete non horizontale : coins d'essai (`pousseesCoins`).
 * gammaPhi vaut 1 pour la valeur representative (2e generation et stabilite).
 */
export function poussees(d: DonneesMur, gammaPhi: number): Poussees {
  if (creteNonPlate(d.geometrie)) return pousseesCoins(d, gammaPhi);
  const H = d.geometrie.H;
  const phiBd = Math.atan(Math.tan(d.remblaiRetenu.phiDeg * RAD) / gammaPhi);
  const Kab = kRankine(phiBd);
  return {
    PG1: 0.5 * Kab * d.remblaiRetenu.gamma * H * H,
    PG2: Kab * d.qG * H,
    PQ: Kab * d.qQ * H,
    brasG1: H / 3,
    brasG2: H / 2,
    brasQ: H / 2,
  };
}

/**
 * Poids du massif renforce par metre, W0 = γr H L + qG L (surcharge permanente sur la crete), plus
 * le remblai au-dessus du massif (aire sous la crete entre 0 et L, au poids γr) : `Wc`, applique a
 * l'abscisse `xc` depuis le parement. `Wb` est le poids sans ce remblai, applique en L/2.
 */
function poidsMassif(d: DonneesMur): { W0: number; Wb: number; Wc: number; xc: number; xb: number; Lc: number; xq: number } {
  const g = d.geometrie;
  const L = largeurMassif(g);
  const gamma = d.remblaiRenforce.gamma;
  if (!fruitActif(g)) {
    const Wb = gamma * g.H * L + d.qG * L;
    const { aire, xg } = aireCrete(g, L);
    const Wc = gamma * aire;
    return { W0: Wb + Wc, Wb, Wc, xc: xg, xb: L / 2, Lc: L, xq: L / 2 };
  }
  // Parement incline : le massif est le polygone (0 ; 0), (B ; 0), (B ; H), (H tan omega ; H). Largeur
  // en tete Lc, surcharges sur [H tan omega ; B], remblai de la crete compte depuis la tete.
  const t = tanFruit(g);
  const xt = g.H * t;
  const Lc = largeurCrete(g);
  const aireSol = g.H * L - (g.H * g.H * t) / 2;
  const momentSol = (g.H * L * L) / 2 - (g.H ** 3 * t * t) / 6;
  const Wb = gamma * aireSol + d.qG * Lc;
  const xb = (gamma * momentSol + d.qG * Lc * (xt + Lc / 2)) / Wb;
  const { aire, xg } = aireCrete(g, Lc);
  const Wc = gamma * aire;
  return { W0: Wb + Wc, Wb, Wc, xc: xt + xg, xb, Lc, xq: xt + Lc / 2 };
}

/**
 * Portance ultime avant gamma_Rv (sol-ec7). Drainee : angle et cohesion de calcul, q = γf D.
 * Non drainee : cu / gamma_cu, q = γf D. En 2e generation, Df = D (et B = L en non draine).
 */
function qUltime(d: DonneesMur, c: ComboExterne, Bp: number, Hd: number, Vd: number): number {
  const f = d.fondation;
  const D = d.geometrie.D;
  const q = f.gamma * D;
  if (f.drainage === 'draine') {
    const phi = Math.atan(Math.tan((f.phiDeg ?? 0) * RAD) / c.gPhi);
    const cohesion = (f.c ?? 0) / c.gC;
    const donnees = { Bp, Lp: null, T: Hd, N: Vd, phi, c: cohesion, gammaEff: f.gamma, q };
    return d.generation === '1re' ? portanceDrainee1g(donnees).q_u : portanceDrainee2g({ ...donnees, Df: D }).q_u;
  }
  const cu = (f.cu ?? 0) / c.gCu;
  const donnees = { Bp, Lp: null, T: Hd, cu, q };
  return d.generation === '1re'
    ? portanceNonDrainee1g(donnees).q_u
    : portanceNonDrainee2g({ ...donnees, B: largeurMassif(d.geometrie), Df: D }).q_u;
}

/** Glissement et portance d'une combinaison (EN 1997-1, clauses 6.5.3 et 6.5.4 ; EN 1997-3, clauses 5). */
function calculerExterne(d: DonneesMur, c: ComboExterne): ResultatExterne {
  const L = largeurMassif(d.geometrie);
  const f = d.fondation;
  const { PG1, PG2, PQ, brasG1, brasG2, brasQ } = poussees(d, c.gPhi);
  const { W0, Wb, Wc, xc, xb, Lc, xq } = poidsMassif(d);
  const tanPhiR = Math.tan(d.remblaiRenforce.phiDeg * RAD);

  // Glissement a la base.
  const Hd = c.gGdst * (PG1 + PG2) + c.gQdst * PQ;
  const Vs = c.gGstb * W0;
  let Rd: number;
  if (f.drainage === 'draine') {
    Rd = ((Vs * Math.min(tanPhiR, Math.tan((f.phiDeg ?? 0) * RAD))) / c.gPhi) / c.gRh;
  } else {
    Rd = Math.min(((f.cu ?? 0) / c.gCu) * L, (Vs * tanPhiR) / c.gPhi) / c.gRh;
  }
  const tauxG = Hd / Rd;

  // Portance : excentricite de la resultante, largeur efficace B' = L − 2e.
  const Vp = c.gGdst * W0 + c.gQdst * d.qQ * Lc;
  const Md = c.gGdst * (PG1 * brasG1 + PG2 * brasG2) + c.gQdst * PQ * brasQ;
  // Le remblai au-dessus du massif (xc ≠ L/2) decentre la charge verticale ; excentricite en valeur absolue.
  // Parement incline : le poids du massif (xb) et la surcharge variable (xq) sont aussi decentres ;
  // sans fruit, xb = xq = L/2 et ces deux termes sont nuls.
  const e = Math.abs(
    (Md - c.gGdst * Wc * (xc - L / 2) - c.gGdst * Wb * (xb - L / 2) - c.gQdst * d.qQ * Lc * (xq - L / 2)) / Vp,
  );
  const Bp = L - 2 * e;
  const detailP: Record<string, number> = { e, Bp, Vd: Vp, Hd };
  let tauxP: number;
  if (Bp <= 0) {
    // La resultante sort de la base du massif : la portance n'est pas calculable, taux infini.
    tauxP = Number.POSITIVE_INFINITY;
    detailP.qEd = Number.POSITIVE_INFINITY;
  } else {
    const qEd = Vp / Bp;
    const qRd = qUltime(d, c, Bp, Hd, Vp) / c.gRv;
    detailP.qEd = qEd;
    detailP.qRd = qRd;
    tauxP = qEd / qRd;
  }

  return {
    nom: c.nom,
    glissement: { taux: tauxG, conforme: tauxG <= 1, detail: { Hd, Vd: Vs, Rd } },
    portance: { taux: tauxP, conforme: tauxP <= 1, detail: detailP },
  };
}

/** Basculement autour du pied (Mdst et Mstb ; PLAN.md, stabilite externe). */
function basculement(
  d: DonneesMur,
  nom: string,
  gGdst: number,
  gQdst: number,
  gGstb: number,
  gammaPhi: number,
): { nom: string; Mdst: number; Mstb: number; taux: number; conforme: boolean } {
  const { PG1, PG2, PQ, brasG1, brasG2, brasQ } = poussees(d, gammaPhi);
  const Mdst = gGdst * (PG1 * brasG1 + PG2 * brasG2) + gQdst * PQ * brasQ;
  const { Wb, Wc, xc, xb } = poidsMassif(d);
  const Mstb = gGstb * (Wb * xb + Wc * xc);
  const taux = Mdst / Mstb;
  return { nom, Mdst, Mstb, taux, conforme: taux <= 1 };
}

/** Excentricite de la resultante, 2e generation seulement (EN 1997-3:2025, tableau 5.3). */
function excentricite2g(d: DonneesMur): NonNullable<ResultatMur['excentricite']> {
  const L = largeurMassif(d.geometrie);
  const { PG1, PG2, PQ, brasG1, brasG2, brasQ } = poussees(d, 1);
  const { W0, Wb, Wc, xc, xb } = poidsMassif(d);
  const eGs = (PG1 * brasG1 + PG2 * brasG2 - Wc * (xc - L / 2) - Wb * (xb - L / 2)) / W0;
  const eG = Math.abs(eGs);
  const tauxG = eG / (L / 6);
  const eGQ = Math.abs(eGs + (PQ * brasQ) / W0);
  const tauxGQ = eGQ / (L / 3);
  const taux = Math.max(tauxG, tauxGQ);
  return { eG, tauxG, eGQ, tauxGQ, taux, conforme: taux <= 1 };
}

/** Combinaisons de stabilite generale : 1re generation, combinaisonsStabilite1g ; 2e, VC3 + M2. */
export function combinaisonsStabilite(d: DonneesMur): CombinaisonStabilite[] {
  if (d.generation === '1re') return combinaisonsStabilite1g(d.approche, profil1gDe(d));
  return combinaisonsStabilite2g(d.cc, profil2g());
}

/**
 * Diviseurs de resistance d'une combinaison de stabilite (PLAN.md, stabilite generale) :
 * gamma_phi,po = sol.gPhi de la combinaison et sigma_v,res avec gamma_G,stb de la combinaison.
 * 1re generation : gamma_Rt et gamma_R,po saisis. 2e generation : approche par les materiaux,
 * quel que soit facteurInterne (clause 4).
 */
function jeuResistancesStabilite(d: DonneesMur, cb: CombinaisonStabilite): JeuResistances {
  const gGstb = cb.actions.gG_stb.valeur;
  const gPhiPo = cb.sol.gPhi.valeur;
  if (d.generation === '1re') {
    const c = d.coefficientsInternes1g;
    if (c === null) {
      throw new Error("Les coefficients internes de 1re génération (γRt, γRpo) doivent être saisis : aucune valeur par défaut dans la norme.");
    }
    return { gGstb, gPhiPo, gRt: c.gRt, gRpo: c.gRpo };
  }
  return { gGstb, gPhiPo, gRt: rupture2g(d.armature).valeur, gRpo: 1 };
}

/**
 * Donnees de Bishop d'une combinaison (PLAN.md, stabilite generale et mixte) : profil avec
 * parement incline de 1 cm sur H (x strictement croissants), couches retenu et fondation,
 * zone du massif renforce, surcharges sur [0 ; L + 3H], un renfort par lit de x = 0 a L.
 * Tranches : nbTranches = 200 (50 tranches donnent un ecart de 0,6 % sur F).
 */
export function donneesBishop(d: DonneesMur, cb: CombinaisonStabilite): DonneesBishop {
  const { H, D } = d.geometrie;
  const L = largeurMassif(d.geometrie);
  const rr = d.remblaiRenforce;
  const rb = d.remblaiRetenu;
  const f = d.fondation;
  // Couche de fondation : drainee (phi', c') ou non drainee (cu). Pas d'eau (hors perimetre).
  const fondation: CoucheTalus =
    f.drainage === 'draine'
      ? { nom: 'fondation', base: -3 * H, gamma: f.gamma, gammaSat: f.gamma, drainage: 'draine', phi: (f.phiDeg ?? 0) * RAD, c: f.c ?? 0 }
      : { nom: 'fondation', base: -3 * H, gamma: f.gamma, gammaSat: f.gamma, drainage: 'non_draine', cu: f.cu };
  const crete = d.geometrie.crete ?? [{ x: 0, y: 0 }];
  const xt = H * tanFruit(d.geometrie);
  const xFin = Math.max(L + 3 * H, xt + crete[crete.length - 1].x + 0.01 + H);
  const jr = jeuResistancesStabilite(d, cb);
  const renforts: Renfort[] = positionsLits(d.geometrie).map((lit) => ({
    y: lit.h,
    // Parement incline : le lit part du parement a sa cote, x = h tan(omega).
    x0: abscisseParement(d.geometrie, lit.h),
    x1: abscisseParement(d.geometrie, lit.h) + longueurLit(d.geometrie, lit.h),
    Rt: resistancesLit(d, jr, lit.z, 0).Rt,
    // rpo : arrachement par metre ancre, sans Le (Rpo lineaire en Le).
    rpo: resistancesLit(d, jr, lit.z, 1).Rpo,
  }));
  return {
    // Le parement est incline de 1 cm sur H : les x doivent croitre strictement.
    profil: [
      { x: -2 * H, y: D },
      { x: abscisseParement(d.geometrie, D), y: D },
      // Crete : ses points, depuis la tete du parement (x = H tan omega) decales de 1 cm (le premier est la tete).
      ...crete.map((p) => ({ x: xt + 0.01 + p.x, y: H + p.y })),
      { x: xFin, y: H + crete[crete.length - 1].y },
    ],
    couches: [
      { nom: 'remblai retenu', base: 0, gamma: rb.gamma, gammaSat: rb.gamma, drainage: 'draine', phi: rb.phiDeg * RAD, c: 0 },
      fondation,
    ],
    // Zone du massif : le terrain devant le parement, entre 0 et D, est compte en remblai retenu.
    zones: [
      {
        xMin: 0,
        xMax: L,
        yMin: 0,
        couche: { nom: 'remblai renforcé', base: 0, gamma: rr.gamma, gammaSat: rr.gamma, drainage: 'draine', phi: rr.phiDeg * RAD, c: 0 },
      },
    ],
    piezo: null,
    gammaW: 9.81,
    bandes: [
      { x0: xt, x1: xFin, q: d.qG, nature: 'G' },
      { x0: xt, x1: xFin, q: d.qQ, nature: 'Q' },
    ],
    combinaison: cb,
    nbTranches: 200,
    renforts,
  };
}

/**
 * Stabilite generale et mixte d'une combinaison : cercle impose (analyse, refus si invalide)
 * ou recherche du cercle critique (refus si aucun cercle valide). taux = gamma_R;e / F.
 */
function stabiliteGenerale(d: DonneesMur, cb: CombinaisonStabilite): ResultatStabilite {
  const donnees = donneesBishop(d, cb);
  if (d.cercle !== null) {
    const c = d.cercle;
    const r = analyserCercle(donnees, c);
    if (!r.valide) {
      throw new Error(
        `Le cercle imposé (xc = ${fr(c.xc)} m, yc = ${fr(c.yc)} m, R = ${fr(c.R)} m) est refusé pour la combinaison ${cb.nom} : ${r.motif}.`,
      );
    }
    return { nom: cb.nom, cercle: c, F: r.F, taux: r.taux, conforme: r.taux <= 1, resultat: r };
  }
  // Sortie au pied ou devant : le parement retient le massif (au plus 1e-4 m de fruit, soit
  // environ H/100 au-dessus du pied).
  const trouve = rechercherCercleCritique(donnees, { xGaucheMax: abscisseParement(d.geometrie, d.geometrie.D) + 1e-4 });
  if (trouve === null) {
    throw new Error(`Aucun cercle valide pour la combinaison ${cb.nom} : la recherche du cercle critique n'aboutit pas.`);
  }
  return {
    nom: cb.nom,
    cercle: trouve.cercle,
    F: trouve.resultat.F,
    taux: trouve.resultat.taux,
    conforme: trouve.resultat.taux <= 1,
    resultat: trouve.resultat,
  };
}

export function verifierMur(d: DonneesMur): ResultatMur {
  verifierSaisie(d);
  let section: ResultatMur['section'] = null;
  if (d.armature.type === 'acier') {
    const a = d.armature;
    // Limites de 9.3.4, dans cet ordre : la limite d'elasticite avant la section reduite.
    if (!a.galvanise && a.fy > 500) {
      throw new Error(`La limite d'élasticité fy = ${fr(a.fy, 0)} MPa dépasse 500 MPa pour un acier non galvanisé : refus (EN 1997-3:2025, 9.3.4).`);
    }
    if (a.galvanise && a.fy > 600) {
      throw new Error(`La limite d'élasticité fy = ${fr(a.fy, 0)} MPa dépasse 600 MPa pour un acier galvanisé : refus (EN 1997-3:2025, 9.3.4).`);
    }
    const s = sectionReduite(a);
    if (s.rapport < 0.5) {
      throw new Error(`La section réduite Ar = ${fr(s.Ar, 1)} mm² est inférieure à 50 % de A0 = ${fr(s.A0, 1)} mm² après corrosion : refus (EN 1997-3:2025, 9.3.4).`);
    }
    section = { deltaE: perteEpaisseur(a), A0: s.A0, Ar: s.Ar, rapport: s.rapport };
  }

  const lits = positionsLits(d.geometrie);
  const interne = jeuxInternes(d).map((j) => calculerInterne(d, j));
  const externe = combinaisonsExternes(d).map((c) => calculerExterne(d, c));

  let renversement: ResultatMur['renversement'];
  let excentricite: ResultatMur['excentricite'] = null;
  if (d.generation === '1re') {
    const eq = profil1gDe(d).EQU;
    renversement = basculement(
      d,
      'EQU',
      eq.actions.gG_dst.valeur,
      eq.actions.gQ_dst.valeur,
      eq.actions.gG_stb.valeur,
      eq.sol.gPhi.valeur,
    );
  } else {
    // VC2(a) : facteurs de la partie defavorable (k_F) et gamma_G,stb = 1,15 ; VC2(b) : facteurs
    // unitaires sur le poids, k_F sur la surcharge variable. Le plus defavorable est garde.
    const p2 = profil2g();
    const kF = p2.kF[d.cc].valeur;
    const va = basculement(d, 'VC2(a)', kF * p2.gG.valeur, kF * p2.gQ.valeur, p2.gG_stb_VC2a.valeur, 1);
    const vb = basculement(d, 'VC2(b)', 1, kF * p2.gQ.valeur, 1, 1);
    renversement = va.taux >= vb.taux ? va : vb;
    excentricite = excentricite2g(d);
  }

  const alertes = new Set<string>();
  for (const i of interne) {
    for (const l of i.lits) {
      if (l.Le === 0) {
        alertes.add(`Longueur d'ancrage nulle au lit h = ${fr(l.h)} m : arrachement nul, taux infini.`);
      }
    }
  }
  for (const e of externe) {
    if (e.portance.detail.Bp <= 0) {
      alertes.add('La résultante sort de la base du massif (B\' ≤ 0) : portance non calculée, taux infini.');
    }
  }
  const gm = d.geometrie;
  const Lmin = gm.lits === undefined ? Math.min(gm.L, gm.Lcrete ?? gm.L) : Math.min(...gm.lits.map((l) => l.L));
  if (Lmin < 0.7 * gm.H) {
    alertes.add('L < 0,7·H : en dessous de la longueur minimale usuelle (FHWA)');
  }
  if (gm.lits !== undefined) {
    const tries = litsTries(gm);
    for (const l of tries) {
      if (l.L < tries[0].L - 1e-9) {
        alertes.add(
          `Le lit h = ${fr(l.h, 3)} m (L = ${fr(l.L)} m) est plus court que le lit le plus bas (L = ${fr(tries[0].L)} m) : la stabilité externe retient la largeur du lit le plus bas.`,
        );
      }
    }
  }

  const stabilite = combinaisonsStabilite(d).map((cb) => stabiliteGenerale(d, cb));
  for (const s of stabilite) {
    for (const av of s.resultat.avertissements) alertes.add(av);
  }

  const candidats: { verification: string; combinaison: string; taux: number }[] = [];
  for (const i of interne) candidats.push({ verification: 'interne', combinaison: i.nom, taux: i.tauxMax });
  for (const e of externe) {
    candidats.push({ verification: 'glissement', combinaison: e.nom, taux: e.glissement.taux });
    candidats.push({ verification: 'portance', combinaison: e.nom, taux: e.portance.taux });
  }
  candidats.push({ verification: 'renversement', combinaison: renversement.nom, taux: renversement.taux });
  if (excentricite !== null) {
    candidats.push({ verification: 'excentricite', combinaison: 'caractéristique', taux: excentricite.taux });
  }
  for (const s of stabilite) candidats.push({ verification: 'stabilite', combinaison: s.nom, taux: s.taux });
  const gouvernant = candidats.reduce((m, c) => (c.taux > m.taux ? c : m));

  let crete: ResultatCrete | undefined;
  if (creteNonPlate(d.geometrie)) {
    const L = largeurCrete(d.geometrie);
    const pm = poidsMassif(d);
    crete = {
      L,
      Hdos: d.geometrie.H + hauteurCrete(d.geometrie, L),
      poussees: poussees(d, 1),
      aire: aireCrete(d.geometrie, L).aire,
      Wc: pm.Wc,
      xc: pm.xc,
      Wb: pm.Wb,
    };
  }

  let fruit: ResultatFruit | undefined;
  if (fruitActif(d.geometrie)) {
    const pm = poidsMassif(d);
    fruit = {
      omegaDeg: d.geometrie.fruit ?? 0,
      xTete: d.geometrie.H * tanFruit(d.geometrie),
      B: largeurMassif(d.geometrie),
      Lc: pm.Lc,
      Wb: pm.Wb,
      xb: pm.xb,
    };
  }

  return {
    profil: nomProfil(d),
    ...(crete === undefined ? {} : { crete }),
    ...(fruit === undefined ? {} : { fruit }),
    lits,
    section,
    interne,
    externe,
    renversement,
    excentricite,
    stabilite,
    gouvernant,
    alertes: [...alertes],
  };
}
