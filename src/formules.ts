/**
 * Description du calcul pour le classeur Excel commun (fiche 11.3, T5), mode « valeurs » :
 * les resultats iteratifs du noyau (cercle critique et sommes de Bishop, contraintes de calcul
 * des lits, poussees et resistances des combinaisons externes) sont ecrits en VALEURS FIGEES ;
 * les calculs fermes sont en formules : cote et effort d'un lit, longueur active et longueur
 * d'ancrage, resistances a la rupture et a l'arrachement, section apres corrosion, largeur
 * efficace, contrainte sous la base, excentricite ; les verifications renvoient aux noms.
 * Un classeur a valeurs figees a ses donnees verrouillees.
 *
 * Contenu : celui de la note de calcul (donnees, coefficients des combinaisons internes,
 * calculs, verifications), au lit gouvernant de chaque combinaison interne, deux generations,
 * acier et geosynthetique, longueurs variables comprises. La mise en page est celle
 * d'aedificium-ui (`classeurDeCalcul`) ; ce module ne fournit que des donnees.
 *
 * Import de TYPES seulement : le noyau reste sans dependance a l'execution, et rien de `app/`.
 * Unites : m, kN/m, kPa, kN/m3 ; mm, mm2 et MPa pour les armatures ; angles en degres.
 */

import type { CartoucheXlsx, ClasseurCalcul, GroupeXlsx, LigneCalculXlsx, LigneDonneeXlsx, VerificationXlsx } from 'aedificium-ui';
import type { FacteurGlobal, NomGlobal } from './global';
import type { DonneesMur, ResultatInterne, ResultatLit, ResultatMur } from './mur';

/** Plus petit nombre de decimales (0 a 3) qui ecrit la valeur sans la deformer. */
function decimalesDe(v: number): number {
  for (let d = 0; d < 3; d++) if (Math.abs(Number(v.toFixed(d)) - v) < 1e-9) return d;
  return 3;
}

/** Source abregee a sa derniere partie : la colonne Source est etroite. */
function court(source: string): string {
  if (source.startsWith('saisi par')) return 'saisi';
  const parties = source.split(', ');
  return parties[parties.length - 1];
}

const donnee = (grandeur: string, symbole: string, nom: string, valeur: number, unite: string, decimales?: number, source?: string): LigneDonneeXlsx => ({
  grandeur, symbole, nom, valeur, unite, decimales: decimales ?? decimalesDe(valeur), source,
});
const texte = (grandeur: string, valeur: string, source?: string): LigneDonneeXlsx => ({ grandeur, symbole: '', valeur, unite: '', source });
/** Ligne de calcul : sans formule, valeur figee du noyau. */
const ligne = (grandeur: string, symbole: string, nom: string, valeur: number, unite: string, formule?: string, decimales?: number, clause?: string): LigneCalculXlsx => ({
  grandeur, symbole, nom, formule, valeur, unite, decimales, clause,
});

/** Clauses des verifications, par generation (celles de la note de calcul). */
const CLAUSES = {
  '1re': {
    stabilite: 'EN 1997-1 §11.5.1',
    interne: 'coefficients saisis',
    glissement: 'EN 1997-1 §6.5.3',
    portance: 'EN 1997-1 §6.5.2',
    renversement: 'EN 1997-1 §2.4.7.2',
    excentricite: '',
  },
  '2e': {
    stabilite: 'EN 1997-3 §4.6.3, F.3.1',
    interne: 'EN 1997-3 §9.6, tableau 9.4',
    glissement: 'EN 1997-3 §5.6',
    portance: 'EN 1997-3 §5.6, B.4',
    renversement: 'EN 1990 tableau A.1.8',
    excentricite: 'EN 1997-3 tableau 5.3',
  },
} as const;

const PROFILS = { recommande: 'valeurs recommandées', anb2022: 'NBN EN 1997-1 ANB:2022', lu: 'Luxembourg (AN-LU:2020, à vérifier)' } as const;
const RISQUES = { faible: 'faible', normal: 'normal', eleve: 'élevé' } as const;
const CAS = { a: '(a) + (b)', c: '(c)', d: '(d)' } as const;
const FACTEURS_INTERNES = { materiaux: 'matériaux (VC3 + M2)', resistances: 'résistances (VC1)' } as const;

/** Coefficients d'une combinaison interne : libelle, symbole et nom (sans le suffixe de combinaison). */
const COEFFICIENTS: Record<string, [string, string, string]> = {
  'γφ': ['Coefficient sur tan φ′', 'γ_φ', 'gPhi'],
  'γRt': ['Diviseur de rupture', 'γ_Rt', 'gRt'],
  'γR,po': ['Diviseur d’arrachement', 'γ_R,po', 'gRpo'],
};

/** Methode classique : libelles des seuils, des facteurs et des verifications (ceux de la note). */
export const LIBELLES_GLOBAUX: Record<NomGlobal, { seuil: string; facteur: string; verification: string }> = {
  rupture: { seuil: 'Seuil, rupture des armatures', facteur: 'Facteur, rupture des armatures', verification: 'Coefficient global, rupture' },
  arrachement: { seuil: 'Seuil, arrachement', facteur: 'Facteur, arrachement', verification: 'Coefficient global, arrachement' },
  glissement: { seuil: 'Seuil, glissement', facteur: 'Facteur, glissement', verification: 'Coefficient global, glissement' },
  renversement: { seuil: 'Seuil, renversement', facteur: 'Facteur, renversement', verification: 'Coefficient global, renversement' },
  portance: { seuil: 'Seuil, portance', facteur: 'Facteur, portance', verification: 'Coefficient global, portance' },
  stabilite: { seuil: 'Seuil, stabilité générale', facteur: 'Facteur, stabilité générale', verification: 'Coefficient global, stabilité générale' },
};

/** Lit gouvernant d'une combinaison interne : le premier de taux maximal. */
function litGouvernant(i: ResultatInterne): ResultatLit | undefined {
  return i.lits.reduce<ResultatLit | undefined>((m, l) => (m === undefined || l.taux > m.taux ? l : m), undefined);
}

/** Facteur K/K_a d'un lit en acier, a la profondeur z (interpolation lineaire jusqu'a z0). */
function facteurKsurKa(a: { KsurKa0: number; KsurKaZ0: number; z0: number }, z: number): number {
  return a.KsurKa0 + ((a.KsurKaZ0 - a.KsurKa0) * Math.min(z, a.z0)) / a.z0;
}

/** Coefficient d'interaction mu_po d'un lit en acier, a la profondeur z. */
function interactionMuPo(a: { muPo0: number; muPoZ0: number; z0: number }, z: number): number {
  return a.muPo0 + ((a.muPoZ0 - a.muPo0) * Math.min(z, a.z0)) / a.z0;
}

/**
 * Le classeur du calcul : donnees, calcul et verifications. `global` : facteurs de la methode
 * classique (verifications en plus, comme dans la note) ; un facteur infini (taux nul) n'est pas
 * ecrit. Un taux infini (longueur d'ancrage nulle, resultante hors de la base) s'ecrit : la
 * resistance est alors nulle ou la largeur efficace non positive, et le verdict est non conforme.
 */
export function classeurMur(d: DonneesMur, r: ResultatMur, cartouche: CartoucheXlsx, global: readonly FacteurGlobal[] | null = null): ClasseurCalcul {
  const g = d.geometrie;
  const gen = d.generation;
  const cl = CLAUSES[gen];
  const a = d.armature;

  // --- Donnees ----------------------------------------------------------------------------
  // Tableau des lits saisi : la largeur du massif est la longueur du lit le plus bas (premier lit
  // des resultats, tries par cote croissante) ; le tableau remplace le generateur dans les donnees.
  const litsDuTableau = g.lits === undefined ? null : (r.interne[0]?.lits ?? []);
  const largeur = litsDuTableau === null ? g.L : (litsDuTableau[0]?.L ?? g.L);
  const geometrie: LigneDonneeXlsx[] =
    litsDuTableau === null
      ? [
          donnee('Hauteur du massif', 'H', 'H', g.H, 'm'),
          donnee('Longueur des armatures', 'L', 'L', g.L, 'm'),
          ...(g.Lcrete === undefined ? [] : [donnee('Longueur des armatures en crête', 'L_crête', 'L_crete', g.Lcrete, 'm')]),
          donnee('Encastrement, terrain devant le parement', 'D', 'D', g.D, 'm'),
          donnee('Hauteur du premier lit', 'h_1', 'h_1', g.premierLit, 'm'),
          donnee('Espacement vertical des lits', 'S_v', 'S_v', g.Sv, 'm'),
        ]
      : [
          donnee('Hauteur du massif', 'H', 'H', g.H, 'm'),
          donnee('Largeur du massif, longueur du lit le plus bas', 'L', 'L', largeur, 'm'),
          donnee('Encastrement, terrain devant le parement', 'D', 'D', g.D, 'm'),
          ...litsDuTableau.flatMap((l, k) => [
            donnee(`Lit ${k + 1}, cote`, `h_${k + 1}`, `hlit_${k + 1}`, l.h, 'm', 3),
            donnee(`Lit ${k + 1}, longueur`, `L_${k + 1}`, `Llit_${k + 1}`, l.L, 'm', 3),
          ]),
        ];
  // Parement incline : fruit et largeur en pied (dos vertical), valeurs du noyau ; les formules du massif s'y reportent.
  if (r.fruit !== undefined) {
    geometrie.push(
      donnee('Fruit du parement, angle sur la verticale', 'ω', 'omega_f', r.fruit.omegaDeg, '°'),
      donnee('Largeur du massif en pied, dos vertical', 'B', 'B_base', r.fruit.B, 'm', 3),
    );
  }
  const nomL = r.fruit === undefined ? 'L' : 'B_base';
  const largeurBase = r.fruit?.B ?? largeur;
  (g.crete ?? []).forEach((p, k) => {
    if (r.crete === undefined) return;
    geometrie.push(
      donnee(`Crête, point ${k + 1}, abscisse depuis le parement`, `x_crête,${k + 1}`, `xcr_${k + 1}`, p.x, 'm', 3),
      donnee(`Crête, point ${k + 1}, cote au-dessus de la tête`, `y_crête,${k + 1}`, `ycr_${k + 1}`, p.y, 'm', 3),
    );
  });
  if (d.cercle !== null) {
    geometrie.push(
      donnee('Cercle imposé, abscisse du centre', 'x_c', 'xc_circ', d.cercle.xc, 'm', 2),
      donnee('Cercle imposé, ordonnée du centre', 'y_c', 'yc_circ', d.cercle.yc, 'm', 2),
      donnee('Cercle imposé, rayon', 'R', 'R_circ', d.cercle.R, 'm', 2),
    );
  }

  const f = d.fondation;
  const materiaux: LigneDonneeXlsx[] = [
    donnee('Poids volumique du remblai renforcé', 'γ_R', 'gamma_R', d.remblaiRenforce.gamma, 'kN/m³', 2),
    donnee('Angle de frottement du remblai renforcé', 'φ′_R', 'phi_R', d.remblaiRenforce.phiDeg, '°', 1),
    donnee('Poids volumique du remblai retenu', 'γ_B', 'gamma_B', d.remblaiRetenu.gamma, 'kN/m³', 2),
    donnee('Angle de frottement du remblai retenu', 'φ′_B', 'phi_B', d.remblaiRetenu.phiDeg, '°', 1),
    donnee('Poids volumique du sol de fondation', 'γ_F', 'gamma_F', f.gamma, 'kN/m³', 2),
    ...(f.drainage === 'draine'
      ? [
          donnee('Angle de frottement du sol de fondation', 'φ′_F', 'phi_F', f.phiDeg ?? 0, '°', 1),
          donnee('Cohésion effective du sol de fondation', 'c′_F', 'c_F', f.c ?? 0, 'kPa', 2),
        ]
      : [donnee('Cohésion non drainée du sol de fondation', 'c_u', 'c_u', f.cu ?? 0, 'kPa', 2)]),
    ...(a.type === 'acier'
      ? [
          donnee('Feuillards par mètre de parement et par lit', 'n', 'n_str', a.nbParMetre, '-'),
          donnee('Largeur initiale des feuillards', 'b', 'b_str', a.largeur, 'mm'),
          donnee('Épaisseur initiale des feuillards', 'e', 'e_str', a.epaisseur, 'mm'),
          donnee('Limite d’élasticité nominale', 'f_y', 'f_y', a.fy, 'MPa'),
          texte('Protection', a.galvanise ? 'galvanisé' : 'non galvanisé'),
          texte('Milieu', a.milieu === 'terrestre' ? 'terrestre' : 'eau douce'),
          donnee('Durée d’utilisation de projet', 't_d', 't_d', a.dureeVie, 'ans'),
          texte('Répartition de la résistance', a.repartition === 'uniforme' ? 'uniforme' : 'non uniforme'),
          donnee('K/Ka en tête', 'K/K_a,0', 'KKa_0', a.KsurKa0, '-'),
          donnee('K/Ka à z0 et au-delà', 'K/K_a,z0', 'KKa_z0', a.KsurKaZ0, '-'),
          donnee('Profondeur z0', 'z_0', 'z_0', a.z0, 'm'),
          donnee('μpo en tête', 'μ_po,0', 'mu_po_0', a.muPo0, '-'),
          donnee('μpo à z0 et au-delà', 'μ_po,z0', 'mu_po_z0', a.muPoZ0, '-'),
        ]
      : [
          donnee('Résistance caractéristique à la traction', 'T_k', 'T_k', a.Tk, 'kN/m'),
          donnee('Facteur de réduction', 'η_gs', 'eta_gs', a.etaGs, '-'),
          donnee('Facteur de modèle', 'γ_Rd,gs', 'gamma_Rd_gs', a.gammaRd, '-'),
          donnee('Taux de couverture', 'R_c', 'R_cov', a.Rc, '-'),
          donnee('Facteur d’arrachement', 'k_po', 'k_po', a.kpo, '-'),
        ]),
  ];

  const hypotheses: LigneDonneeXlsx[] = [];
  if (gen === '1re') {
    hypotheses.push(texte('Approche de calcul', d.approche));
    hypotheses.push(texte('Profil normatif', PROFILS[d.profilNormatif]));
    if (d.profilNormatif === 'anb2022') hypotheses.push(texte('Risque', RISQUES[d.risque as keyof typeof RISQUES] ?? String(d.risque)));
  } else {
    hypotheses.push(texte('Classe de conséquences', d.cc));
    hypotheses.push(texte('Cas externe', CAS[d.approche2e as keyof typeof CAS] ?? String(d.approche2e)));
    hypotheses.push(texte('Approche interne', FACTEURS_INTERNES[d.facteurInterne]));
  }

  const charges: LigneDonneeXlsx[] = [
    donnee('Surcharge permanente sur la crête', 'q_G', 'q_G', d.qG, 'kPa'),
    donnee('Surcharge variable sur la crête', 'q_Q', 'q_Q', d.qQ, 'kPa'),
  ];

  const donnees: GroupeXlsx<LigneDonneeXlsx>[] = [
    { titre: 'Géométrie', lignes: geometrie },
    { titre: 'Matériaux', lignes: materiaux },
    { titre: 'Hypothèses', lignes: hypotheses },
    { titre: 'Charges', lignes: charges },
    ...r.interne.map((i, k): GroupeXlsx<LigneDonneeXlsx> => ({
      titre: `Coefficients partiels, ${i.nom}`,
      lignes: i.coefficients.map((c) => {
        const [grandeur, symbole, nom] = COEFFICIENTS[c.nom] ?? [c.nom, c.nom, `coef_${c.nom}`];
        return donnee(grandeur, symbole, `${nom}_i${k + 1}`, c.valeur, '-', 3, court(c.source));
      }),
    })),
  ];
  const facteursGlobaux = (global ?? []).filter((x) => Number.isFinite(x.F));
  if (facteursGlobaux.length > 0) {
    donnees.push({
      titre: 'Méthode classique, seuils',
      lignes: facteursGlobaux.map((x) => donnee(LIBELLES_GLOBAUX[x.nom].seuil, 'F_min', `Fmin_${x.nom}`, x.Fmin, '-', decimalesDe(x.Fmin))),
    });
  }

  // --- Calcul -----------------------------------------------------------------------------
  const calcul: GroupeXlsx<LigneCalculXlsx>[] = [];
  const verifications: VerificationXlsx[] = [];

  if (r.section !== null) {
    const s = r.section;
    calcul.push({
      titre: 'Section après corrosion',
      lignes: [
        ligne('Perte d’épaisseur par face', 'Δe', 'de_corr', s.deltaE, 'mm', undefined, 3, '9.3.4'),
        ligne('Section initiale d’un feuillard', 'A_0', 'A_0', s.A0, 'mm²', 'b_str*e_str', 1, '9.3.4'),
        ligne('Section réduite d’un feuillard', 'A_r', 'A_r', s.Ar, 'mm²', '(b_str-2*de_corr)*(e_str-2*de_corr)', 1, '9.3.4'),
        ligne('Rapport Ar / A0', '', 'rapport_A', s.rapport, '-', 'A_r/A_0', 3, '9.3.4'),
      ],
    });
  }

  // Stabilite generale : le cercle et les sommes de Bishop de chaque combinaison sont figes ;
  // F est refait depuis ces sommes.
  r.stabilite.forEach((s, k) => {
    const n = k + 1;
    const gRe = s.taux * s.F;
    const momentArmatures = s.resultat.renforts.reduce((somme, rf) => somme + rf.T * (s.cercle.yc - rf.y), 0);
    const momentTranches = s.F * s.resultat.momentMoteur - momentArmatures;
    calcul.push({
      titre: `Stabilité générale, ${s.nom}`,
      lignes: [
        ligne('Abscisse du centre du cercle', 'x_c', `xc_s${n}`, s.cercle.xc, 'm', undefined, 2),
        ligne('Ordonnée du centre du cercle', 'y_c', `yc_s${n}`, s.cercle.yc, 'm', undefined, 2),
        ligne('Rayon du cercle', 'R', `R_s${n}`, s.cercle.R, 'm', undefined, 2),
        ligne('Moment moteur des tranches', 'M_mot', `Mmot_s${n}`, s.resultat.momentMoteur, 'kN·m/m', undefined, 1),
        ligne('Moment résistant des tranches', 'M_tr', `Mtr_s${n}`, momentTranches, 'kN·m/m', undefined, 1),
        ligne('Moment des armatures coupées', 'M_arm', `Marm_s${n}`, momentArmatures, 'kN·m/m', undefined, 1),
        ligne('Facteur de stabilité', 'F_d', `F_s${n}`, s.F, '-', `(Mtr_s${n}+Marm_s${n})/Mmot_s${n}`, 3, cl.stabilite),
        ligne('Coefficient γR;e de la combinaison', 'γ_R;e', `gRe_s${n}`, gRe, '-', undefined, 3, cl.stabilite),
      ],
    });
    verifications.push({
      nom: `Stabilité générale, ${s.nom}`,
      sollicitation: `gRe_s${n}`,
      resistance: `F_s${n}`,
      unite: '-',
      valeurSollicitation: gRe,
      valeurResistance: s.F,
      clause: cl.stabilite,
    });
  });

  // Stabilite interne : le lit gouvernant de chaque combinaison.
  r.interne.forEach((i, k) => {
    const l = litGouvernant(i);
    if (l === undefined) return;
    const n = k + 1;
    const sfx = `_i${n}`;
    const gPhi = i.coefficients.find((c) => c.nom === 'γφ')?.valeur ?? 1;
    const gRpo = i.coefficients.find((c) => c.nom === 'γR,po')?.valeur ?? 1;
    const lignes: LigneCalculXlsx[] = [
      ligne('Angle de frottement de calcul', 'φ_d', `phid${sfx}`, i.phi_d, '°', undefined, 2),
      // Parement incline : K_a de Coulomb, valeur du noyau.
      ligne('Coefficient de poussée', 'K_a', `Ka${sfx}`, i.Ka, '-', r.fruit === undefined ? `POWER(TAN(RADIANS(45-phid${sfx}/2)),2)` : undefined, 3),
      ligne('Hauteur du lit le plus chargé', 'h', `h${sfx}`, l.h, 'm', undefined, 3),
      ligne('Profondeur sous la crête', 'z', `z${sfx}`, l.z, 'm', `H-h${sfx}`, 3),
      ligne('Hauteur d’influence du lit', 'S', `Sinf${sfx}`, l.Sv, 'm', undefined, 3),
    ];
    if (a.type === 'acier') {
      lignes.push(
        ligne('Facteur K/Ka du lit', 'K/K_a', `kz${sfx}`, facteurKsurKa(a, l.z), '-', `KKa_0+(KKa_z0-KKa_0)*MIN(z${sfx},z_0)/z_0`, 3),
        ligne('Coefficient de poussée de calcul', 'K', `K${sfx}`, l.K, '-', `Ka${sfx}*kz${sfx}`, 3),
      );
    } else {
      lignes.push(ligne('Coefficient de poussée de calcul', 'K', `K${sfx}`, l.K, '-', `Ka${sfx}`, 3));
    }
    lignes.push(
      ligne('Contrainte verticale de calcul', 'σ_v', `sigv${sfx}`, l.sigmaV, 'kPa', undefined, 1),
      ligne('Effort dans le lit', 'T', `T${sfx}`, l.T, 'kN/m', `K${sfx}*sigv${sfx}*Sinf${sfx}`, 2, cl.interne),
      ligne(
        'Longueur active',
        'L_a',
        `La${sfx}`,
        l.La,
        'm',
        a.type === 'acier' ? `IF(h${sfx}<=H/2,0.6*h${sfx},0.3*H)` : `h${sfx}*TAN(RADIANS(45-phi_R/2))`,
        2,
      ),
      ligne('Longueur des armatures du lit', 'L_l', `Ll${sfx}`, l.L, 'm', undefined, 2),
      ligne('Longueur d’ancrage', 'L_e', `Le${sfx}`, l.Le, 'm', `MAX(0,Ll${sfx}-La${sfx})`, 2),
      ligne(
        'Résistance à la rupture',
        'R_t',
        `Rt${sfx}`,
        l.Rt,
        'kN/m',
        a.type === 'acier' ? `n_str*A_r*f_y/1000/gRt${sfx}` : `eta_gs*T_k/gRt${sfx}`,
        1,
        cl.interne,
      ),
    );

    // Arrachement : la contrainte verticale resistante (gamma_G,stb du jeu) n'est pas rendue par
    // le noyau ; elle est deduite de R_po quand la longueur d'ancrage n'est pas nulle.
    let facteurAncrage: number;
    let formuleAncrage: string;
    if (a.type === 'acier') {
      const mu = interactionMuPo(a, l.z);
      lignes.push(ligne('Coefficient d’interaction', 'μ_po', `mupo${sfx}`, mu, '-', `mu_po_0+(mu_po_z0-mu_po_0)*MIN(z${sfx},z_0)/z_0`, 3));
      facteurAncrage = (a.nbParMetre * 2 * (a.largeur / 1000) * (mu / gPhi)) / gRpo;
      formuleAncrage = `n_str*2*(b_str/1000)*Le${sfx}*(mupo${sfx}/gPhi${sfx})*sigres${sfx}/gRpo${sfx}`;
    } else {
      facteurAncrage = (2 * a.Rc * a.kpo * (Math.tan((d.remblaiRenforce.phiDeg * Math.PI) / 180) / gPhi)) / gRpo;
      formuleAncrage = `2*R_cov*Le${sfx}*k_po*(TAN(RADIANS(phi_R))/gPhi${sfx})*sigres${sfx}/gRpo${sfx}`;
    }
    if (l.Le > 0 && facteurAncrage > 0) {
      lignes.push(
        ligne('Contrainte verticale résistante', 'σ_v,res', `sigres${sfx}`, l.Rpo / (facteurAncrage * l.Le), 'kPa', undefined, 1),
        ligne('Résistance à l’arrachement', 'R_po', `Rpo${sfx}`, l.Rpo, 'kN/m', formuleAncrage, 1, cl.interne),
      );
    } else {
      // Sans ancrage, R_po est nulle : valeur du noyau, taux infini.
      lignes.push(ligne('Résistance à l’arrachement', 'R_po', `Rpo${sfx}`, l.Rpo, 'kN/m', undefined, 1, cl.interne));
    }
    calcul.push({ titre: `Rupture et arrachement, ${i.nom}`, lignes });
    verifications.push({
      nom: `Rupture et arrachement, ${i.nom}`,
      sollicitation: `T${sfx}`,
      resistance: `MIN(Rt${sfx},Rpo${sfx})`,
      unite: 'kN/m',
      valeurSollicitation: l.T,
      valeurResistance: Math.min(l.Rt, l.Rpo),
      decimales: 2,
      clause: cl.interne,
    });
  });

  // Stabilite externe : glissement et portance de chaque combinaison (efforts figes).
  r.externe.forEach((e, k) => {
    const n = k + 1;
    const sfx = `_e${n}`;
    const gl = e.glissement.detail;
    const po = e.portance.detail;
    calcul.push({
      titre: `Glissement, ${e.nom}`,
      lignes: [
        ligne('Action horizontale de calcul', 'H_d', `Hd${sfx}`, gl.Hd, 'kN/m', undefined, 2, cl.glissement),
        ligne('Action verticale stabilisatrice', 'V_d', `Vs${sfx}`, gl.Vd, 'kN/m', undefined, 2),
        ligne('Résistance au glissement', 'R_d', `Rd${sfx}`, gl.Rd, 'kN/m', undefined, 2, cl.glissement),
      ],
    });
    verifications.push({
      nom: `Glissement, ${e.nom}`,
      sollicitation: `Hd${sfx}`,
      resistance: `Rd${sfx}`,
      unite: 'kN/m',
      valeurSollicitation: gl.Hd,
      valeurResistance: gl.Rd,
      decimales: 2,
      clause: cl.glissement,
    });

    const portanceLignes: LigneCalculXlsx[] = [
      ligne('Action verticale de calcul', 'V_d', `Vp${sfx}`, po.Vd, 'kN/m', undefined, 2),
      ligne('Excentricité de la résultante', 'e', `ep${sfx}`, po.e, 'm', undefined, 3),
      ligne('Largeur efficace', 'B′', `Bp${sfx}`, po.Bp, 'm', `${nomL}-2*ep${sfx}`, 3, cl.portance),
    ];
    if (po.Bp > 0 && po.qRd !== undefined) {
      portanceLignes.push(
        ligne('Contrainte de calcul sous la base', 'q_Ed', `qEd${sfx}`, po.qEd, 'kPa', `Vp${sfx}/Bp${sfx}`, 1, cl.portance),
        ligne('Portance de calcul', 'q_Rd', `qRd${sfx}`, po.qRd, 'kPa', undefined, 1, cl.portance),
      );
      calcul.push({ titre: `Portance, ${e.nom}`, lignes: portanceLignes });
      verifications.push({
        nom: `Portance, ${e.nom}`,
        sollicitation: `qEd${sfx}`,
        resistance: `qRd${sfx}`,
        unite: 'kPa',
        valeurSollicitation: po.qEd,
        valeurResistance: po.qRd,
        decimales: 1,
        clause: cl.portance,
      });
    } else {
      // La resultante sort de la base : portance non calculable, taux infini. La verification
      // compare la largeur de la base a la largeur efficace, nulle ou negative.
      calcul.push({ titre: `Portance, ${e.nom}`, lignes: portanceLignes });
      verifications.push({
        nom: `Portance, ${e.nom}`,
        sollicitation: nomL,
        resistance: `Bp${sfx}`,
        unite: 'm',
        valeurSollicitation: largeurBase,
        valeurResistance: po.Bp,
        decimales: 3,
        clause: cl.portance,
      });
    }
  });

  // Basculement.
  const b = r.renversement;
  calcul.push({
    titre: `Basculement, ${b.nom}`,
    lignes: [
      ligne('Moment moteur', 'M_dst', 'Mdst', b.Mdst, 'kN·m/m', undefined, 0, cl.renversement),
      ligne('Moment stabilisant', 'M_stb', 'Mstb', b.Mstb, 'kN·m/m', undefined, 0, cl.renversement),
    ],
  });
  verifications.push({
    nom: `Basculement, ${b.nom}`,
    sollicitation: 'Mdst',
    resistance: 'Mstb',
    unite: 'kN·m/m',
    valeurSollicitation: b.Mdst,
    valeurResistance: b.Mstb,
    decimales: 0,
    clause: cl.renversement,
  });

  // Excentricite (2e generation) : calcul ferme, valeurs caracteristiques (coefficients a 1).
  if (r.excentricite !== null) {
    const x = r.excentricite;
    const c = r.crete;
    let lignes: LigneCalculXlsx[];
    if (c === undefined) {
      const Kab = Math.tan(((45 - d.remblaiRetenu.phiDeg / 2) * Math.PI) / 180) ** 2;
      const PG1 = 0.5 * Kab * d.remblaiRetenu.gamma * g.H * g.H;
      const PG2 = Kab * d.qG * g.H;
      const PQ = Kab * d.qQ * g.H;
      const W0 = r.fruit === undefined ? d.remblaiRenforce.gamma * g.H * largeur + d.qG * largeur : r.fruit.Wb;
      // Parement incline : le poids est une valeur du noyau, centree en x_b ; l'excentricite se compte autour de B/2.
      const decentre = r.fruit === undefined ? '' : '-v_W0*(v_xb-B_base/2)';
      lignes = [
        ligne('Coefficient de poussée du remblai retenu', 'K_a,B', 'Kab', Kab, '-', 'POWER(TAN(RADIANS(45-phi_B/2)),2)', 3, cl.excentricite),
        ligne('Poussée du poids du remblai retenu', 'P_G1', 'v_PG1', PG1, 'kN/m', '0.5*Kab*gamma_B*H*H', 2),
        ligne('Poussée de la surcharge permanente', 'P_G2', 'v_PG2', PG2, 'kN/m', 'Kab*q_G*H', 2),
        ligne('Poussée de la surcharge variable', 'P_Q', 'PQ', PQ, 'kN/m', 'Kab*q_Q*H', 2),
        ligne('Poids du massif renforcé', 'W_0', 'v_W0', W0, 'kN/m', r.fruit === undefined ? 'gamma_R*H*L+q_G*L' : undefined, 2),
        ...(r.fruit === undefined ? [] : [ligne('Abscisse du poids du massif renforcé', 'x_b', 'v_xb', r.fruit.xb, 'm', undefined, 3)]),
        r.fruit === undefined
          ? ligne('Excentricité sous G', 'e_G', 'eG', x.eG, 'm', '(v_PG1*H/3+v_PG2*H/2)/v_W0', 3, cl.excentricite)
          : ligne('Excentricité sous G', 'e_G', 'eG', x.eG, 'm', `ABS((v_PG1*H/3+v_PG2*H/2${decentre})/v_W0)`, 3, cl.excentricite),
        r.fruit === undefined
          ? ligne('Excentricité sous G + Q', 'e_G+Q', 'eGQ', x.eGQ, 'm', 'eG+PQ*H/2/v_W0', 3, cl.excentricite)
          : ligne('Excentricité sous G + Q', 'e_G+Q', 'eGQ', x.eGQ, 'm', `ABS((v_PG1*H/3+v_PG2*H/2${decentre}+PQ*H/2)/v_W0)`, 3, cl.excentricite),
      ];
    } else {
      // Crete non horizontale : poussees par coins d'essai (valeurs figees) ; poids et excentricites en formules.
      const p = c.poussees;
      const decentreCrete = r.fruit === undefined ? '' : '-v_Wb*(v_xb-B_base/2)';
      lignes = [
        ligne('Poussée du poids du remblai retenu (coins d’essai)', 'P_G1', 'v_PG1', p.PG1, 'kN/m', undefined, 2, cl.excentricite),
        ligne('Bras de levier de la poussée du remblai retenu', 'b_G1', 'v_bG1', p.brasG1, 'm', undefined, 3),
        ligne('Poussée de la surcharge permanente (coins d’essai)', 'P_G2', 'v_PG2', p.PG2, 'kN/m', undefined, 2),
        ligne('Bras de levier de la poussée de la surcharge permanente', 'b_G2', 'v_bG2', p.brasG2, 'm', undefined, 3),
        ligne('Poussée de la surcharge variable (coins d’essai)', 'P_Q', 'PQ', p.PQ, 'kN/m', undefined, 2),
        ligne('Bras de levier de la poussée de la surcharge variable', 'b_Q', 'v_bQ', p.brasQ, 'm', undefined, 3),
        ligne('Poids du remblai au-dessus du massif', 'W_c', 'v_Wc', c.Wc, 'kN/m', undefined, 2),
        ligne('Abscisse du poids du remblai au-dessus du massif', 'x_c', 'v_xc', c.xc, 'm', undefined, 3),
        ...(r.fruit === undefined
          ? []
          : [
              ligne('Poids du massif renforcé sans le remblai au-dessus', 'W_b', 'v_Wb', c.Wb, 'kN/m', undefined, 2),
              ligne('Abscisse du poids du massif renforcé', 'x_b', 'v_xb', r.fruit.xb, 'm', undefined, 3),
            ]),
        ligne('Poids du massif renforcé et du remblai au-dessus', 'W_0', 'v_W0', c.Wb + c.Wc, 'kN/m', r.fruit === undefined ? 'gamma_R*H*L+q_G*L+v_Wc' : 'v_Wb+v_Wc', 2),
        ligne('Excentricité sous G', 'e_G', 'eG', x.eG, 'm', `ABS((v_PG1*v_bG1+v_PG2*v_bG2-v_Wc*(v_xc-${nomL}/2)${decentreCrete})/v_W0)`, 3, cl.excentricite),
        ligne('Excentricité sous G + Q', 'e_G+Q', 'eGQ', x.eGQ, 'm', `ABS((v_PG1*v_bG1+v_PG2*v_bG2-v_Wc*(v_xc-${nomL}/2)${decentreCrete}+PQ*v_bQ)/v_W0)`, 3, cl.excentricite),
      ];
    }
    calcul.push({
      titre: 'Excentricité',
      lignes,
    });
    // La plus defavorable des deux limites : L/6 sous G, L/3 sous G + Q.
    const sousG = x.tauxG >= x.tauxGQ;
    verifications.push({
      nom: 'Excentricité',
      sollicitation: sousG ? 'eG' : 'eGQ',
      resistance: sousG ? `${nomL}/6` : `${nomL}/3`,
      unite: 'm',
      valeurSollicitation: sousG ? x.eG : x.eGQ,
      valeurResistance: sousG ? largeurBase / 6 : largeurBase / 3,
      clause: cl.excentricite,
    });
  }

  // Methode classique : facteurs F figes, compares a leurs seuils.
  if (facteursGlobaux.length > 0) {
    calcul.push({
      titre: 'Méthode classique, facteurs',
      lignes: facteursGlobaux.map((x) => ligne(LIBELLES_GLOBAUX[x.nom].facteur, 'F', `F_${x.nom}`, x.F, '-', undefined, 3)),
    });
    for (const x of facteursGlobaux) {
      verifications.push({
        nom: LIBELLES_GLOBAUX[x.nom].verification,
        sollicitation: `Fmin_${x.nom}`,
        resistance: `F_${x.nom}`,
        unite: '-',
        valeurSollicitation: x.Fmin,
        valeurResistance: x.F,
        clause: 'F ≥ Fmin',
      });
    }
  }

  return { cartouche, donnees, calcul, verifications };
}
