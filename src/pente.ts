/**
 * Pente renforcee (T-A4a) : mur a parement incline de fruit omega entre 20 et 45 degres.
 * Pas de coin de Rankine ni de verification externe du bloc : la stabilite generale seule, les lits
 * comptes comme renforts generaux (inclinaison 0, sens +1, tete au parement).
 * Cercles : Bishop par defaut (ou methode choisie). Blocs : rechercherBlocs, Spencer sauf GLE ou Janbu.
 */
import {
  analyserCercle,
  rechercherBlocs,
  rechercherCercleCritique,
  type CombinaisonStabilite,
  type DonneesBishop,
  type FonctionInterTranches,
  type MethodeStabilite,
  type ResultatCercle,
  type SurfacePolyligne,
} from 'sol-ec7';
import {
  abscisseParement,
  combinaisonsStabilite,
  donneesBishop,
  longueurLit,
  positionsLits,
  verifierSaisie,
  type DonneesMur,
  type Geometrie,
  type ResultatStabilite,
} from './mur';

/** Bornes du fruit d'une pente renforcee (degres) : au-dessous, le mur en sol renforce ; au-dessus, hors domaine. */
const FRUIT_PENTE_MIN = 20;
const FRUIT_PENTE_MAX = 45;

/** Bloc critique a 2 segments : la surface polyligne est donnee en plus du resultat commun. */
export interface ResultatBloc extends Omit<ResultatStabilite, 'cercle'> {
  surface: SurfacePolyligne;
}

export interface ResultatLitPente {
  /** Cote h (m), R_t et r_po de calcul de la combinaison gouvernante (kN/m, kN/m par m ancre). */
  h: number;
  Rt: number;
  rpo: number;
  /** Effort mobilise maximal sur les surfaces critiques de la combinaison gouvernante (kN/m), 0 si non coupe. */
  T: number;
  /** Ce qui limite l'effort (rupture, arrachement...), null si le lit n'est pas coupe. */
  gouverne: string | null;
}

export interface ResultatPente {
  /** Par combinaison : cercle critique (Bishop par defaut) ou cercle impose. */
  cercles: ResultatStabilite[];
  /** Par combinaison : bloc critique a 2 segments. */
  blocs: ResultatBloc[];
  /** Par lit (ordre de positionsLits). */
  lits: ResultatLitPente[];
  gouvernant: string;
  tauxMax: number;
  conforme: boolean;
}

function verifierFruitPente(g: Geometrie): void {
  const w = g.fruit;
  if (w === undefined || !Number.isFinite(w) || w <= FRUIT_PENTE_MIN) {
    const saisi = w === undefined ? 'absent' : String(w);
    throw new Error(
      `Le fruit du parement (${saisi}°) ne définit pas une pente renforcée : au plus ${FRUIT_PENTE_MIN}°, utiliser le mur en sol renforcé.`,
    );
  }
  if (w > FRUIT_PENTE_MAX) {
    throw new Error(`Le fruit du parement (${w.toFixed(1)}°) dépasse ${FRUIT_PENTE_MAX}° : hors domaine de la pente renforcée.`);
  }
}

/** Donnees de Bishop avec les lits comme renforts generaux (au lieu de renforts). */
function donneesPente(
  d: DonneesMur,
  cb: CombinaisonStabilite,
  methode: MethodeStabilite | undefined,
  fonction: FonctionInterTranches | undefined,
): DonneesBishop {
  const { renforts, ...reste } = donneesBishop(d, cb);
  return {
    ...reste,
    methode,
    ...(fonction === undefined ? {} : { fonction }),
    renfortsGeneraux: (renforts ?? []).map((r) => ({
      type: 'geosynthetique' as const,
      x0: r.x0,
      y0: r.y,
      L: r.x1 - r.x0,
      inclinaison: 0,
      sens: 1 as const,
      Rt: r.Rt,
      rpo: r.rpo,
    })),
  };
}

/** Cercle : cercle impose, sinon recherche du cercle critique (sortie au pied ou devant). */
function cerclePente(d: DonneesMur, donnees: DonneesBishop, cb: CombinaisonStabilite): ResultatStabilite {
  if (d.cercle !== null) {
    const c = d.cercle;
    const r = analyserCercle(donnees, c);
    if (!r.valide) {
      throw new Error(`Le cercle imposé (xc = ${c.xc} m, yc = ${c.yc} m, R = ${c.R} m) est refusé pour la combinaison ${cb.nom} : ${r.motif}.`);
    }
    return { nom: cb.nom, cercle: c, F: r.F, taux: r.taux, conforme: r.taux <= 1, resultat: r };
  }
  const trouve = rechercherCercleCritique(donnees, {
    xGaucheMax: abscisseParement(d.geometrie, d.geometrie.D) + 1e-4,
  });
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

/**
 * Bloc : entree sur la crete, x dans [tete + 0,5 ; tete + L_max + 2H] (sans depasser le profil),
 * sortie au pied, x dans [-H ; 0,01]. Methode Spencer si la methode choisie est Bishop ou absente.
 */
function blocPente(d: DonneesMur, donnees: DonneesBishop, cb: CombinaisonStabilite, methodeChoisie: MethodeStabilite | undefined): ResultatBloc {
  const g = d.geometrie;
  const H = g.H;
  const xt = abscisseParement(g, H);
  const lmax = Math.max(...positionsLits(g).map((l) => longueurLit(g, l.h)));
  const X1 = donnees.profil[donnees.profil.length - 1].x;
  const xEntree: [number, number] = [xt + 0.5, Math.min(xt + lmax + 2 * H, X1 - 0.05)];
  const methodeBloc = methodeChoisie === undefined || methodeChoisie === 'bishop' ? undefined : methodeChoisie;
  const r = rechercherBlocs({ ...donnees, methode: methodeBloc }, { xEntree, xSortie: [-H, 0.01] });
  const c: ResultatCercle = r.critique;
  if (!c.valide) {
    throw new Error(`Aucun bloc valide pour la combinaison ${cb.nom} : ${c.motif}.`);
  }
  return { nom: cb.nom, F: c.F, taux: c.taux, conforme: c.taux <= 1, resultat: c, surface: r.surface };
}

/** Options : methode (Bishop par defaut) ; fonction f(x) de Morgenstern-Price seulement (defaut demi-sinus). */
export function verifierPente(d: DonneesMur, options: { methode?: MethodeStabilite; fonction?: FonctionInterTranches } = {}): ResultatPente {
  verifierFruitPente(d.geometrie);
  // Validation commune, sans le controle du fruit de verifierMur.
  verifierSaisie({ ...d, geometrie: { ...d.geometrie, fruit: undefined } });

  const methode: MethodeStabilite = options.methode ?? 'bishop';
  const combos = combinaisonsStabilite(d).map((cb) => {
    const donnees = donneesPente(d, cb, methode, options.fonction);
    return { cb, donnees, cercle: cerclePente(d, donnees, cb), bloc: blocPente(d, donnees, cb, options.methode) };
  });

  const cercles = combos.map((k) => k.cercle);
  const blocs = combos.map((k) => k.bloc);

  // Surface gouvernante : taux maximal parmi les cercles et les blocs de toutes les combinaisons.
  let gouvernant = '';
  let tauxMax = -Infinity;
  let indiceGouv = 0;
  combos.forEach((k, i) => {
    if (k.cercle.taux > tauxMax) {
      tauxMax = k.cercle.taux;
      gouvernant = `cercle, ${k.cb.nom}`;
      indiceGouv = i;
    }
    if (k.bloc.taux > tauxMax) {
      tauxMax = k.bloc.taux;
      gouvernant = `bloc, ${k.cb.nom}`;
      indiceGouv = i;
    }
  });

  // Lits : grandeurs de la combinaison gouvernante ; T et gouverne du lit sur ses cercle et bloc.
  const gouv = combos[indiceGouv];
  const lits: ResultatLitPente[] = positionsLits(d.geometrie).map((lit, k) => {
    const forces = [gouv.cercle.resultat, gouv.bloc.resultat].flatMap((res) =>
      res.renfortsGeneraux.filter((f) => f.indice === k),
    );
    const max = forces.reduce<(typeof forces)[number] | null>((m, f) => (m === null || f.T > m.T ? f : m), null);
    const renfort = gouv.donnees.renfortsGeneraux?.[k];
    return {
      h: lit.h,
      Rt: renfort?.Rt ?? 0,
      rpo: renfort?.rpo ?? 0,
      T: max?.T ?? 0,
      gouverne: max?.gouverne ?? null,
    };
  });

  return {
    cercles,
    blocs,
    lits,
    gouvernant,
    tauxMax,
    conforme: tauxMax <= 1,
  };
}
