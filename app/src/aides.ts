/**
 * Textes des infobulles d'aide des champs (aedificium-ui, `brancherAides`). PUR.
 *
 * Cle : le `data-champ` (ou `data-role`) d'un champ de la page. Texte [francais, anglais],
 * lu au rendu dans la langue courante. Une clause n'est citee que si elle est sure.
 */

import { langueCourante } from 'aedificium-ui';

const AIDES: Record<string, [string, string]> = {
  // --- Geometrie ---
  H: ['Hauteur du massif renforcé, de la base au sommet du parement.', 'Height of the reinforced mass, from the base to the top of the facing.'],
  L: ['Longueur des armatures, la même pour tous les lits. Couramment 0,7 H au moins, et pas moins de 2,5 m environ pour un mur.', 'Reinforcement length, the same for all layers. Commonly at least 0.7 H, and not less than about 2.5 m for a wall.'],
  Lcrete: ['Longueur des armatures du lit le plus haut, si elle diffère : la longueur L devient celle du lit le plus bas et la longueur varie linéairement entre les deux. Vide : longueur uniforme.', 'Reinforcement length of the top layer, if different: L is then that of the bottom layer and the length varies linearly between them. Empty: uniform length.'],
  fruit: ['Inclinaison du parement sur la verticale. 0 : parement vertical.', 'Inclination of the facing from the vertical. 0: vertical facing.'],
  ouvrage: ['Mur (parement raide) ou pente renforcée (fruit de 20 à 45°), dont la stabilité interne se vérifie par une méthode de stabilité de pente.', 'Wall (steep facing) or reinforced slope (batter of 20 to 45°), whose internal stability is checked by a slope stability method.'],
  methode: ['Méthode des tranches pour la pente renforcée. Bishop simplifié suppose des cercles ; Spencer et Morgenstern-Price satisfont tous les équilibres ; Janbu simplifié seulement celui des forces.', 'Method of slices for the reinforced slope. Simplified Bishop assumes circles; Spencer and Morgenstern-Price satisfy all equilibrium conditions; simplified Janbu only force equilibrium.'],
  D: ['Profondeur du pied du parement sous le terrain fini devant le mur, de l’ordre de H/20 au moins pour un terrain horizontal.', 'Depth of the facing toe below the finished ground in front, of the order of H/20 at least for level ground.'],
  premierLit: ['Hauteur du premier lit d’armatures au-dessus de la base, souvent la moitié de l’espacement.', 'Height of the first reinforcement layer above the base, often half the spacing.'],
  Sv: ['Espacement vertical entre lits, souvent 0,75 m pour des feuillards (hauteur d’une écaille divisée en deux).', 'Vertical spacing between layers, often 0.75 m for steel strips (half a facing panel height).'],
  'crete-beta': ['Pente du talus au-dessus du mur, en degrés sur l’horizontale. Elle doit rester sous φ’ du remblai retenu.', 'Slope of the bank above the wall, in degrees from the horizontal. It must stay below φ’ of the retained fill.'],
  'crete-longueur': ['Longueur horizontale du talus au-dessus du mur, depuis le parement.', 'Horizontal length of the bank above the wall, from the facing.'],
  'crete-palier': ['Longueur du terrain plat après le talus, gardée dans la coupe.', 'Length of flat ground after the bank, kept in the section.'],
  // --- Sols ---
  gammaR: ['Poids volumique du remblai renforcé, souvent 18 à 20 kN/m³ pour un remblai granulaire compacté.', 'Unit weight of the reinforced fill, often 18 to 20 kN/m³ for a compacted granular fill.'],
  phiR: ['Angle de frottement effectif caractéristique du remblai renforcé, souvent 34 à 36° pour un remblai granulaire sélectionné. Il fixe K<sub>a</sub> et le frottement sur les armatures.', 'Characteristic effective friction angle of the reinforced fill, often 34 to 36° for a selected granular fill. It sets K<sub>a</sub> and the friction on the reinforcement.'],
  gammaB: ['Poids volumique du remblai retenu derrière le massif.', 'Unit weight of the retained fill behind the mass.'],
  phiB: ['Angle de frottement effectif caractéristique du remblai retenu : il donne la poussée sur l’arrière du massif.', 'Characteristic effective friction angle of the retained fill: it gives the earth pressure on the back of the mass.'],
  gammaF: ['Poids volumique du sol de fondation.', 'Unit weight of the foundation ground.'],
  phiF: ['Angle de frottement effectif caractéristique du sol de fondation, pour le glissement et la portance.', 'Characteristic effective friction angle of the foundation ground, for sliding and bearing.'],
  cF: ['Cohésion effective caractéristique du sol de fondation, souvent faible ou nulle à long terme.', 'Characteristic effective cohesion of the foundation ground, often small or zero in the long term.'],
  cuF: ['Cohésion non drainée caractéristique du sol de fondation, pour un sol fin à court terme.', 'Characteristic undrained shear strength of the foundation ground, for a fine soil in the short term.'],
  // --- Surcharges ---
  qG: ['Surcharge permanente répartie sur la crête (chaussée, remblai supplémentaire).', 'Permanent uniform surcharge on the crest (pavement, extra fill).'],
  qQ: ['Surcharge variable répartie sur la crête : 10 kPa environ pour un trafic routier courant.', 'Variable uniform surcharge on the crest: about 10 kPa for ordinary road traffic.'],
  // --- Armatures acier ---
  nbParMetre: ['Nombre de feuillards par mètre de parement, dans chaque lit.', 'Number of strips per metre of facing, in each layer.'],
  largeur: ['Largeur d’un feuillard, couramment 40 à 60 mm.', 'Width of one strip, commonly 40 to 60 mm.'],
  epaisseur: ['Épaisseur initiale d’un feuillard, avant corrosion : couramment 4 ou 5 mm.', 'Initial thickness of one strip, before corrosion: commonly 4 or 5 mm.'],
  fy: ['Limite d’élasticité de l’acier du feuillard.', 'Yield strength of the strip steel.'],
  galvanise: ['Une galvanisation retarde la corrosion et réduit l’épaisseur sacrifiée sur la durée d’utilisation.', 'Galvanising delays corrosion and reduces the sacrificial thickness over the design life.'],
  milieu: ['Milieu autour des armatures, qui fixe la vitesse de corrosion : terrestre (hors eau) ou eau douce (ouvrage inondable).', 'Environment around the reinforcement, which sets the corrosion rate: on land (out of water) or fresh water (flood-prone structure).'],
  dureeVie: ['Durée d’utilisation de projet : 100 ans pour un ouvrage d’art ou un mur routier courant.', 'Design working life: 100 years for a bridge or an ordinary road wall.'],
  repartition: ['Section du feuillard : résistance uniforme, ou non uniforme (trous de boulon, épaisseur variable), qui réduit la résistance de calcul.', 'Strip cross-section: uniform resistance, or non-uniform (bolt holes, variable thickness), which reduces the design resistance.'],
  KsurKa0: ['Rapport du coefficient de poussée dans le massif à K<sub>a</sub>, en tête : 1,7 pour des feuillards d’acier (FHWA-NHI-10-024).', 'Ratio of the earth pressure coefficient in the mass to K<sub>a</sub>, at the top: 1.7 for steel strips (FHWA-NHI-10-024).'],
  KsurKaZ0: ['Même rapport à la profondeur z<sub>0</sub> et au-delà : 1,2 pour des feuillards d’acier (FHWA-NHI-10-024).', 'Same ratio at depth z<sub>0</sub> and below: 1.2 for steel strips (FHWA-NHI-10-024).'],
  z0: ['Profondeur sous la crête où K/K<sub>a</sub> et μ<sub>po</sub> atteignent leur valeur profonde : 6 m dans la méthode FHWA.', 'Depth below the crest where K/K<sub>a</sub> and μ<sub>po</sub> reach their deep value: 6 m in the FHWA method.'],
  muPo0: ['Coefficient de frottement apparent sol-feuillard en tête, plus fort que tan φ’ grâce à la dilatance du remblai. FHWA : min(2 ; 1,2 + log C<sub>u</sub>).', 'Apparent soil-strip friction coefficient at the top, higher than tan φ’ owing to fill dilatancy. FHWA: min(2; 1.2 + log C<sub>u</sub>).'],
  muPoZ0: ['Coefficient de frottement apparent à z<sub>0</sub> et au-delà : tan φ’ du remblai renforcé dans la méthode FHWA.', 'Apparent friction coefficient at z<sub>0</sub> and below: tan φ’ of the reinforced fill in the FHWA method.'],
  // --- Geosynthetique ---
  Tk: ['Résistance caractéristique à la traction du géosynthétique, par mètre de largeur (fiche du produit, à court terme).', 'Characteristic tensile strength of the geosynthetic, per metre width (product data, short term).'],
  etaGs: ['Facteur qui regroupe les facteurs de conversion du géosynthétique (fluage, endommagement à la mise en œuvre, vieillissement). Couramment 0,3 à 0,6.', 'Factor combining the geosynthetic conversion factors (creep, installation damage, ageing). Commonly 0.3 to 0.6.'],
  gammaRd: ['Coefficient de modèle de la résistance du géosynthétique, 1 sans autre donnée.', 'Model factor for the geosynthetic resistance, 1 without other data.'],
  Rc: ['Part de la largeur couverte par le géosynthétique : 1 pour une nappe continue, moins pour des bandes espacées.', 'Share of the width covered by the geosynthetic: 1 for a continuous sheet, less for spaced strips.'],
  kpo: ['Coefficient d’interaction à l’arrachement : frottement sol-géosynthétique rapporté à tan φ’. Couramment 0,5 à 0,8, à tirer d’essais.', 'Pull-out interaction coefficient: soil-geosynthetic friction relative to tan φ’. Commonly 0.5 to 0.8, to be derived from tests.'],
  // --- Cercle ---
  xc: ['Abscisse du centre du cercle imposé.', 'Abscissa of the centre of the given circle.'],
  yc: ['Ordonnée du centre du cercle imposé.', 'Ordinate of the centre of the given circle.'],
  R: ['Rayon du cercle imposé.', 'Radius of the given circle.'],
  // --- Methode classique ---
  methodeClassique: ['Affiche, à côté des taux de l’Eurocode, les coefficients de sécurité globaux de la méthode classique, hors Eurocode.', 'Shows, next to the Eurocode utilisations, the global factors of safety of the classical method, outside the Eurocodes.'],
  FminRupture: ['Coefficient global requis pour la rupture des armatures, souvent 2,5.', 'Required global factor for reinforcement rupture, often 2.5.'],
  FminArrachement: ['Coefficient global requis pour l’arrachement, souvent 2,5.', 'Required global factor for pull-out, often 2.5.'],
  FminGlissement: ['Coefficient global requis pour le glissement sur la base.', 'Required global factor for sliding on the base.'],
  FminRenversement: ['Coefficient global requis pour le renversement.', 'Required global factor for overturning.'],
  FminPortance: ['Coefficient global requis pour la portance du sol de fondation.', 'Required global factor for bearing of the foundation ground.'],
  FminStabilite: ['Coefficient global requis pour la stabilité générale, souvent 1,5.', 'Required global factor for overall stability, often 1.5.'],
  // --- Coefficients ---
  profilNormatif: ['Jeu de coefficients partiels : valeurs recommandées de l’EN 1997-1 ou annexe nationale.', 'Set of partial factors: recommended values of EN 1997-1 or a national annex.'],
  risque: ['Niveau de risque de l’ouvrage, qui module les coefficients avec l’annexe belge.', 'Risk level of the structure, which adjusts the factors with the Belgian annex.'],
  approche1: ['Approche de calcul de l’EN 1997-1:2004 : DA1 (deux combinaisons), DA2 (actions et résistances), DA3 (actions et matériaux).', 'Design approach of EN 1997-1:2004: DA1 (two combinations), DA2 (actions and resistances), DA3 (actions and materials).'],
  gRt: ['Coefficient partiel sur la résistance à la rupture des armatures. L’EN 1997-1:2004 n’en donne pas : à fixer par le projet.', 'Partial factor on the reinforcement rupture resistance. EN 1997-1:2004 gives none: to be set by the project.'],
  gRpo: ['Coefficient partiel sur la résistance à l’arrachement. L’EN 1997-1:2004 n’en donne pas : à fixer par le projet.', 'Partial factor on the pull-out resistance. EN 1997-1:2004 gives none: to be set by the project.'],
  consequences: ['Classe de conséquences de l’ouvrage (2<sup>e</sup> génération) : CC3 pour une rupture aux conséquences graves.', 'Consequence class of the structure (2nd generation): CC3 for a failure with severe consequences.'],
  approche2e: ['Cas de vérification externe de la 2<sup>e</sup> génération : (a) + (b), (c) ou (d), comme pour un mur de soutènement.', 'External verification case of the 2nd generation: (a) + (b), (c) or (d), as for a retaining wall.'],
  facteurInterne: ['Approche interne : coefficients sur les matériaux (VC3 + M2) ou sur les résistances (VC1).', 'Internal approach: factors on the materials (VC3 + M2) or on the resistances (VC1).'],
};

/** Texte de l'aide d'une cle, dans la langue courante ; `undefined` si la cle n'a pas d'aide. */
export function aide(cle: string): string | undefined {
  const a = AIDES[cle];
  return a ? a[langueCourante() === 'en' ? 1 : 0] : undefined;
}

/** Toutes les cles qui ont une aide. */
export const CLES_AIDE: readonly string[] = Object.keys(AIDES);
