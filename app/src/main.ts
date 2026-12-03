/**
 * Cablage de l'interface du mur en sol renforce.
 *
 * Ce module ne calcule RIEN : il tient la saisie, appelle le noyau par `form`,
 * et confie la mise en forme aux modules purs. La generation et l'armature ne sont
 * que des champs de la saisie : les basculer ne touche a aucune valeur saisie.
 */

import { brancherFeuilles, type BarreFeuilles, type Json } from 'aedificium-ui';
import {
  blocsEnTexte,
  definirLangue,
  echapper,
  langueDuDocument,
  noteDeCalculHtml, telechargerNotePdf,
  notationHtml,
  ouvrirOuTelecharger,
  resultatsEnCsv,
  svgAutonome,
  telecharger,
  avertissement2eGeneration,
  avertissementAnnexeLu,
} from 'aedificium-ui';
import { defautsFhwa, genererCrete, genererLits, pointCreteAjoute, litAjoute, lireSaisie, relire, saisieParDefaut, serialiser, verifier, verifierPenteSaisie, type Calcul, type Resultat, type ResultatOuvrage, type Saisie } from './form';
import type { ResultatPente } from '../../src/pente';
import { coupePente } from './dessin-pente';
import { blocsPente, classeurPente, notePente, pentesHtml, vuePente } from './pente-app';
import { coupe, vueGouvernante, vuesDisponibles } from './dessin';
import { classeurDuCalcul, fichierExcel, TYPE_XLSX } from './excel';
import { STYLES_TRACE } from './export';
import { noteDuCalcul } from './note';
import { textes } from './textes';
import { blocEntrees, blocsResultat, creteSaisieHtml, litsHtml, litsSaisisHtml, messageDErreur, verdictsHtml, voletsHtml } from './vue';
import './style.css';
import { brancherAides, brancherColonnes, langueCourante } from 'aedificium-ui';
import { aide } from './aides';

// La langue d'abord : tout rendu la lit (`index.html` ou `en/index.html`).
definirLangue(langueDuDocument(document));

const CLE_SAISIE = 'sol-renforce/saisie';
const CLE_CARTOUCHE = 'sol-renforce:cartouche';

function exige<T extends Element>(selecteur: string): T {
  const e = document.querySelector<T>(selecteur);
  if (e === null) throw new Error(textes().page.elementAbsent(selecteur));
  return e;
}

const formulaire = exige<HTMLFormElement>('#formulaire');

// Infobulles d'aide des champs (aedificium-ui) : survol du libelle, focus au clavier, toucher.
// Delegation sur la racine : les listes regenerees gardent leur aide.
brancherAides(formulaire, aide);
const zones = {
  erreur: exige<HTMLElement>('[data-role="erreur"]'),
  vues: exige<HTMLElement>('[data-role="vues"]'),
  coupe: exige<HTMLElement>('[data-role="coupe"]'),
  verdicts: exige<HTMLElement>('[data-role="verdicts"]'),
  volets: exige<HTMLElement>('[data-role="volets"]'),
  lits: exige<HTMLElement>('[data-role="lits"]'),
  litsSaisis: exige<HTMLElement>('[data-role="lits-saisis"]'),
  creteSaisie: exige<HTMLElement>('[data-role="crete-saisie"]'),
  creteBeta: exige<HTMLInputElement>('[data-role="crete-beta"]'),
  creteLongueur: exige<HTMLInputElement>('[data-role="crete-longueur"]'),
  cretePalier: exige<HTMLInputElement>('[data-role="crete-palier"]'),
};
const champProjet = exige<HTMLInputElement>('[data-role="projet"]');
const champElement = exige<HTMLInputElement>('[data-role="element"]');

function charger(): Saisie | null {
  try {
    const t = window.localStorage.getItem(CLE_SAISIE);
    return t === null ? null : relire(t);
  } catch {
    return null;
  }
}

function memoriser(): void {
  try {
    window.localStorage.setItem(CLE_SAISIE, serialiser(saisie));
  } catch {
    // Stockage indisponible : la page fonctionne sans.
  }
}

function lireCartouche(): { projet: string; element: string } {
  try {
    const t = window.localStorage.getItem(CLE_CARTOUCHE);
    if (t === null) return { projet: '', element: '' };
    const c = JSON.parse(t) as { projet?: unknown; element?: unknown };
    return {
      projet: typeof c.projet === 'string' ? c.projet : '',
      element: typeof c.element === 'string' ? c.element : '',
    };
  } catch {
    return { projet: '', element: '' };
  }
}

let saisie: Saisie = charger() ?? saisieParDefaut();

/** Feuilles de calcul d'un projet de la suite. */
let barre: BarreFeuilles | null = null;

interface Dernier {
  calcul: Calcul;
  resultat: Resultat;
}
let dernier: Dernier | null = null;
/** Resultat de la pente renforcee, quand l'ouvrage est une pente (le mur est alors `dernier` = null). */
let dernierPente: { calcul: Calcul; pente: ResultatPente } | null = null;
/** Vue du dessin : le nom d'une combinaison de stabilite generale. */
let vue: string | null = null;
/** Combinaison interne dont le tableau des lits est affiche. */
let combinaison: string | null = null;

type Racine = Record<string, unknown>;

function boutons(selecteur: string): HTMLButtonElement[] {
  return [...formulaire.querySelectorAll<HTMLButtonElement>(selecteur)];
}

/** Recopie la saisie dans les champs `data-champ`, puis met l'affichage a jour. */
function ecrireSaisie(): void {
  for (const e of formulaire.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-champ]')) {
    const cle = e.dataset.champ;
    if (cle === undefined) continue;
    const v = (saisie as unknown as Racine)[cle];
    if (e instanceof HTMLInputElement && e.type === 'checkbox') e.checked = v === true;
    else e.value = cle === 'galvanise' ? (v === true ? 'oui' : 'non') : String(v);
  }
  rendreLitsSaisis();
  rendreCrete();
  ajusterAffichage();
}

/** Le tableau des lits saisis se redessine aux changements de structure, pas a chaque frappe. */
function rendreLitsSaisis(): void {
  zones.litsSaisis.innerHTML = litsSaisisHtml(saisie.lits);
}

/** Le tableau de la crete se redessine aux changements de structure, pas a chaque frappe. */
function rendreCrete(): void {
  zones.creteSaisie.innerHTML = creteSaisieHtml(saisie.crete);
}

function montrerErreur(message: string | null): void {
  zones.erreur.hidden = message === null;
  zones.erreur.innerHTML = message === null ? '' : notationHtml(message);
}

/** Les lignes qui dependent d'un choix s'affichent avec lui ; leur valeur reste en memoire. */
function ajusterAffichage(): void {
  for (const b of boutons('[data-generation]')) {
    b.setAttribute('aria-pressed', String(b.dataset.generation === saisie.generation));
  }
  const bandeau = document.querySelector<HTMLElement>('[data-role="bandeau-2e-gen"]');
  if (bandeau !== null) {
    bandeau.hidden = saisie.generation !== '2e';
    bandeau.textContent = avertissement2eGeneration();
  }
  const bandeauLu = document.querySelector<HTMLElement>('[data-role="bandeau-annexe"]');
  if (bandeauLu !== null) {
    bandeauLu.textContent = avertissementAnnexeLu(false);
    bandeauLu.hidden = saisie.generation !== '1re' || saisie.profilNormatif !== 'lu' || bandeauLu.textContent === '';
  }
  for (const b of boutons('[data-armature]')) {
    b.setAttribute('aria-pressed', String(b.dataset.armature === saisie.armature));
  }
  for (const b of boutons('[data-drainage]')) {
    b.setAttribute('aria-pressed', String(b.dataset.drainage === saisie.drainageF));
  }
  for (const b of boutons('[data-cercle]')) {
    b.setAttribute('aria-pressed', String(b.dataset.cercle === saisie.modeCercle));
  }
  for (const g of formulaire.querySelectorAll<HTMLElement>('[data-groupe]')) {
    g.hidden = g.dataset.groupe !== saisie.generation;
  }
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-armature]')) {
    z.hidden = z.dataset.siArmature !== saisie.armature;
  }
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-drainage]')) {
    z.hidden = z.dataset.siDrainage !== saisie.drainageF;
  }
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-cercle]')) {
    z.hidden = z.dataset.siCercle !== saisie.modeCercle;
  }
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-profil]')) {
    z.hidden = z.dataset.siProfil !== saisie.profilNormatif;
  }
  // Methode classique : ses six seuils ne s'affichent que si elle est active.
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-methode]')) {
    z.hidden = z.dataset.siMethode !== String(saisie.methodeClassique);
  }
  // ANB 2022 : l'approche est DA1, liste grisee (`lireSaisie` passe DA1 de toute facon).
  const approche = formulaire.querySelector<HTMLSelectElement>('[data-champ="approche1"]');
  if (approche !== null) {
    const anb = saisie.profilNormatif === 'anb2022';
    approche.disabled = anb;
    if (anb) approche.value = 'DA1';
  }
}

function optionsDessin(): { cotes: boolean; tractions: boolean } {
  return {
    cotes: exige<HTMLInputElement>('[data-option="cotes"]').checked,
    tractions: exige<HTMLInputElement>('[data-option="tractions"]').checked,
  };
}

function boutonsVues(vues: string[]): string {
  return vues.map((v) => `<button type="button" data-vue="${echapper(v)}" aria-pressed="${v === vue}">${notationHtml(v)}</button>`).join('');
}

function dessinerVues(): void {
  if (dernierPente !== null) {
    const noms = dernierPente.pente.cercles.map((c) => c.nom);
    if (vue === null || !noms.includes(vue)) vue = vuePente(dernierPente.pente);
    zones.vues.innerHTML = boutonsVues(noms);
    return;
  }
  const vues = dernier === null ? [] : vuesDisponibles(dernier.resultat);
  if (dernier !== null && (vue === null || !vues.includes(vue))) vue = vueGouvernante(dernier.resultat);
  zones.vues.innerHTML = boutonsVues(vues);
}

function renduDessin(): void {
  if (dernierPente !== null) {
    zones.coupe.innerHTML = vue === null ? '' : coupePente(dernierPente.calcul, dernierPente.pente, vue);
    return;
  }
  zones.coupe.innerHTML = dernier === null || vue === null ? '' : coupe(dernier.calcul, dernier.resultat, vue, optionsDessin());
}

/** Export d'une pente : note, coupe, classeur en valeurs, resultats en CSV. */
function exporterPente(action: string, e: { calcul: Calcul; pente: ResultatPente }): void {
  const infos = cartouche();
  if (action === 'exporter-note' || action === 'exporter-note-pdf') {
    const note = notePente(e.calcul, e.pente, infos);
    if (action === 'exporter-note-pdf') void telechargerNotePdf('sol-renforce-note.pdf', note, STYLES_TRACE).catch(() => ouvrirOuTelecharger('sol-renforce-note.html', noteDeCalculHtml(note, STYLES_TRACE)));
    else ouvrirOuTelecharger('sol-renforce-note.html', noteDeCalculHtml(note, STYLES_TRACE));
  } else if (action === 'exporter-coupe') {
    if (vue === null) return montrerErreur(textes().messages.rienAExporter);
    telecharger('sol-renforce-coupe.svg', svgAutonome(coupePente(e.calcul, e.pente, vue), STYLES_TRACE), 'image/svg+xml;charset=utf-8');
  } else if (action === 'exporter-excel') {
    const classeur = classeurPente(e.calcul, e.pente, { ...infos, titre: exige<HTMLElement>('header h1').textContent ?? 'sol-renforce' });
    const f = fichierExcel(classeur, e.calcul.donnees.generation);
    telecharger(f.nom, f.octets, TYPE_XLSX);
  } else if (action === 'exporter-resultats') {
    telecharger('sol-renforce-resultats.csv', resultatsEnCsv(blocsEnTexte(blocsPente(e.calcul, e.pente))), 'text/csv;charset=utf-8');
  }
}

/** La combinaison interne la plus chargee : son tableau des lits s'ouvre d'abord. */
function plusChargee(r: Resultat): string | null {
  let meilleure: Resultat['interne'][number] | null = null;
  for (const i of r.interne) {
    if (meilleure === null || i.tauxMax > meilleure.tauxMax) meilleure = i;
  }
  return meilleure === null ? null : meilleure.nom;
}

function dessinerLits(): void {
  if (dernier === null) {
    zones.lits.innerHTML = '';
    return;
  }
  const r = dernier.resultat;
  const noms = r.interne.map((i) => i.nom);
  if (combinaison === null || !noms.includes(combinaison)) combinaison = plusChargee(r);
  if (combinaison === null) {
    zones.lits.innerHTML = '';
    return;
  }
  const choix = noms
    .map((n) => `<button type="button" data-combinaison="${echapper(n)}" aria-pressed="${n === combinaison}">${notationHtml(n)}</button>`)
    .join('');
  zones.lits.innerHTML = `<div class="boutons">${choix}</div>${litsHtml(r, combinaison)}`;
}

function viderResultats(): void {
  dernier = null;
  dernierPente = null;
  vue = null;
  combinaison = null;
  zones.vues.innerHTML = '';
  zones.verdicts.innerHTML = '';
  zones.volets.innerHTML = '';
  zones.lits.innerHTML = '';
  renduDessin();
}

function recalculer(): void {
  if (barre?.dansUnProjet()) barre.signaler();
  else memoriser();
  ajusterAffichage();
  const lecture = lireSaisie(saisie);
  if (!lecture.ok) {
    montrerErreur(lecture.message);
    viderResultats();
    return;
  }
  let ouvrage: ResultatOuvrage;
  try {
    ouvrage =
      lecture.calcul.ouvrage === 'pente'
        ? { ouvrage: 'pente', pente: verifierPenteSaisie(lecture.calcul), methode: lecture.calcul.methode ?? 'bishop' }
        : { ouvrage: 'mur', mur: verifier(lecture.calcul) };
  } catch (e) {
    montrerErreur(messageDErreur(e));
    viderResultats();
    return;
  }
  montrerErreur(null);
  if (ouvrage.ouvrage === 'pente') {
    dernier = null;
    dernierPente = { calcul: lecture.calcul, pente: ouvrage.pente };
    zones.verdicts.innerHTML = pentesHtml(ouvrage.pente, ouvrage.methode);
    zones.volets.innerHTML = '';
    zones.lits.innerHTML = '';
    dessinerVues();
    renduDessin();
    return;
  }
  const resultat: Resultat = ouvrage.mur;
  dernierPente = null;
  dernier = { calcul: lecture.calcul, resultat };
  zones.verdicts.innerHTML = verdictsHtml(resultat);
  zones.volets.innerHTML = voletsHtml(resultat);
  dessinerVues();
  dessinerLits();
  renduDessin();
}

/** Une saisie dans un champ `data-champ` : la valeur va dans la saisie, puis le calcul se refait. */
function lireEdition(cible: EventTarget | null): void {
  if (!(cible instanceof HTMLInputElement || cible instanceof HTMLSelectElement)) return;
  const cle = cible.dataset.champ;
  if (cle === undefined) return;
  (saisie as unknown as Racine)[cle] =
    cible instanceof HTMLInputElement && cible.type === 'checkbox'
      ? cible.checked
      : cle === 'galvanise'
        ? cible.value === 'oui'
        : cible.value;
  recalculer();
}

/** Une saisie dans le tableau des lits : la cote ou la longueur du lit va dans la saisie. */
function lireEditionLit(cible: EventTarget | null): boolean {
  if (!(cible instanceof HTMLInputElement)) return false;
  const c = cible.dataset.litChamp;
  const i = Number(cible.dataset.litI);
  if ((c !== 'h' && c !== 'L') || saisie.lits === undefined || saisie.lits[i] === undefined) return false;
  saisie.lits[i][c] = cible.value;
  recalculer();
  return true;
}

/** Une saisie dans le tableau de la crete. */
function lireEditionCrete(cible: EventTarget | null): boolean {
  if (!(cible instanceof HTMLInputElement)) return false;
  const c = cible.dataset.creteChamp;
  const i = Number(cible.dataset.creteI);
  if ((c !== 'x' && c !== 'y') || saisie.crete === undefined || saisie.crete[i] === undefined) return false;
  saisie.crete[i][c] = cible.value;
  recalculer();
  return true;
}

formulaire.addEventListener('input', (evenement) => {
  if (!lireEditionLit(evenement.target) && !lireEditionCrete(evenement.target)) lireEdition(evenement.target);
});

for (const option of document.querySelectorAll<HTMLInputElement>('[data-option]')) {
  option.addEventListener('input', () => renduDessin());
}

function cartouche(): { projet: string; element: string; date: string } {
  return {
    projet: champProjet.value,
    element: champElement.value,
    date: new Date().toISOString().slice(0, 10),
  };
}

document.addEventListener('click', (evenement) => {
  const cible = evenement.target;
  if (!(cible instanceof HTMLElement)) return;
  const bouton = cible.closest('button');
  if (bouton === null) return;
  const d = bouton.dataset;

  if (d.generation === '1re' || d.generation === '2e') {
    saisie.generation = d.generation;
    ajusterAffichage();
    return recalculer();
  }
  if (d.armature === 'acier' || d.armature === 'geosynthetique') {
    saisie.armature = d.armature;
    ajusterAffichage();
    return recalculer();
  }
  if (d.drainage === 'draine' || d.drainage === 'non_draine') {
    saisie.drainageF = d.drainage;
    ajusterAffichage();
    return recalculer();
  }
  if (d.cercle === 'recherche' || d.cercle === 'impose') {
    saisie.modeCercle = d.cercle;
    ajusterAffichage();
    return recalculer();
  }
  if (d.vue !== undefined) {
    vue = d.vue;
    dessinerVues();
    return renduDessin();
  }
  if (d.combinaison !== undefined) {
    combinaison = d.combinaison;
    return dessinerLits();
  }

  const action = d.action;
  if (action === undefined) return;

  if (action === 'defauts-fhwa') {
    const valeurs = defautsFhwa(saisie.phiR);
    if (valeurs === null) return montrerErreur(textes().page.defautsIllisibles);
    Object.assign(saisie, valeurs);
    ecrireSaisie();
    return recalculer();
  }
  if (action === 'lits-generer') {
    const g = genererLits(saisie);
    if (!g.ok) return montrerErreur(g.message);
    saisie.lits = g.lits;
    rendreLitsSaisis();
    return recalculer();
  }
  if (action === 'lits-ajouter') {
    const lits = saisie.lits ?? [];
    saisie.lits = [...lits, litAjoute(lits, saisie.H)];
    rendreLitsSaisis();
    return recalculer();
  }
  if (action === 'lits-supprimer') {
    const i = Number(d.i);
    saisie.lits = (saisie.lits ?? []).filter((_l, k) => k !== i);
    if (saisie.lits.length === 0) delete saisie.lits;
    rendreLitsSaisis();
    return recalculer();
  }
  if (action === 'lits-revenir') {
    delete saisie.lits;
    rendreLitsSaisis();
    return recalculer();
  }
  if (action === 'crete-generer') {
    const g = genererCrete(zones.creteBeta.value, zones.creteLongueur.value, zones.cretePalier.value);
    if (!g.ok) return montrerErreur(g.message);
    saisie.crete = g.crete;
    rendreCrete();
    return recalculer();
  }
  if (action === 'crete-ajouter') {
    const crete = saisie.crete ?? [];
    saisie.crete = [...crete, pointCreteAjoute(crete)];
    rendreCrete();
    return recalculer();
  }
  if (action === 'crete-supprimer') {
    const i = Number(d.i);
    saisie.crete = (saisie.crete ?? []).filter((_p, k) => k !== i);
    if (saisie.crete.length === 0) delete saisie.crete;
    rendreCrete();
    return recalculer();
  }
  if (action === 'crete-horizontale') {
    delete saisie.crete;
    rendreCrete();
    return recalculer();
  }
  if (action === 'enregistrer') {
    return telecharger('sol-renforce.json', serialiser(saisie), 'application/json;charset=utf-8');
  }
  if (action === 'reinitialiser') {
    saisie = saisieParDefaut();
    ecrireSaisie();
    return recalculer();
  }

  if (!action.startsWith('exporter-')) return;
  if (dernierPente !== null) return exporterPente(action, dernierPente);
  if (dernier === null) return montrerErreur(textes().messages.rienAExporter);
  const e = dernier;
  if (action === 'exporter-note' || action === 'exporter-note-pdf') {
    const note = noteDuCalcul(e.calcul, e.resultat, cartouche());
    const noteCalc = note;
    // PDF construit au clic ; en cas d'echec, la note HTML prend le relais.
    if (action === 'exporter-note-pdf') void telechargerNotePdf('sol-renforce-note.pdf', noteCalc, STYLES_TRACE).catch(() => ouvrirOuTelecharger('sol-renforce-note.html', noteDeCalculHtml(noteCalc, STYLES_TRACE)));
    else ouvrirOuTelecharger('sol-renforce-note.html', noteDeCalculHtml(noteCalc, STYLES_TRACE));
  } else if (action === 'exporter-coupe') {
    if (vue === null) return montrerErreur(textes().messages.rienAExporter);
    const trace = coupe(e.calcul, e.resultat, vue, optionsDessin());
    telecharger('sol-renforce-coupe.svg', svgAutonome(trace, STYLES_TRACE), 'image/svg+xml;charset=utf-8');
  } else if (action === 'exporter-excel') {
    const infos = cartouche();
    const classeur = classeurDuCalcul(e.calcul, e.resultat, { ...infos, titre: exige<HTMLElement>('header h1').textContent ?? 'sol-renforce' });
    const f = fichierExcel(classeur, e.resultat.generation);
    telecharger(f.nom, f.octets, TYPE_XLSX);
  } else if (action === 'exporter-resultats') {
    const blocs = [blocEntrees(e.calcul), ...blocsResultat(e.resultat)];
    telecharger('sol-renforce-resultats.csv', resultatsEnCsv(blocsEnTexte(blocs)), 'text/csv;charset=utf-8');
  }
});

exige<HTMLInputElement>('[data-role="ouvrir"]').addEventListener('change', async (e) => {
  const entree = e.target as HTMLInputElement;
  const f = entree.files?.[0];
  entree.value = '';
  if (f === undefined) return;
  try {
    saisie = relire(await f.text());
  } catch (err) {
    return montrerErreur(messageDErreur(err));
  }
  ecrireSaisie();
  recalculer();
});

const cartoucheMemorise = lireCartouche();
champProjet.value = cartoucheMemorise.projet;
champElement.value = cartoucheMemorise.element;
for (const champ of [champProjet, champElement]) {
  champ.addEventListener('input', () => {
    try {
      window.localStorage.setItem(CLE_CARTOUCHE, JSON.stringify({ projet: champProjet.value, element: champElement.value }));
    } catch {
      // Stockage indisponible : la page fonctionne sans.
    }
  });
}

barre = brancherFeuilles({
  app: 'sol-renforce',
  nomApp: document.querySelector('header h1')?.textContent ?? 'sol-renforce',
  conteneur: document.querySelector('[data-role="feuilles"]') as HTMLElement,
  lire: () => JSON.parse(serialiser(saisie)) as Json,
  charger: (d) => {
    saisie = d === null ? saisieParDefaut() : relire(JSON.stringify(d));
    ecrireSaisie();
    recalculer();
  },
});

ecrireSaisie();
recalculer();

/**
 * Colonnes redimensionnables (aedificium-ui) : la saisie et les resultats se partagent la largeur au
 * gre de l'utilisateur, largeurs gardees dans ce navigateur, double-clic pour revenir
 * aux largeurs par defaut. Seulement au-dessus de 60rem ; en dessous, la feuille de
 * style empile les colonnes et rien n'est applique.
 */
const grille = document.querySelector('main');
if (grille instanceof HTMLElement) {
  brancherColonnes(grille, {
    cle: 'sol-renforce',
    minimums: [320, 400],
    actifSi: '(min-width: 60.01rem)',
    libelle:
      langueCourante() === 'en'
        ? 'Drag to resize the columns; double-click: default widths'
        : 'Tirer pour redimensionner les colonnes ; double-clic : largeurs par défaut',
  });
}

// Hors navigateur (tests), pas de service worker.
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void import('./pwa').then((m) => m.enregistrerServiceWorker());
}
