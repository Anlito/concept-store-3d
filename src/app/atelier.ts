import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Ctx } from './state';
import type { Crayon, Creation, Dessin, Face, Matiere, Poignee, Police, Volume, VolumeType } from '../model/types';
import { CRAYONS, POLICES, type Surface, canDraw, dessinCount, faceAt, facesOf, onDessinImage, outline, rememberImage, surface, surfacePoint, turnDessins } from '../library/dessins3d';
import { MAX_IMAGE_MB, readImageFile, shrinkDataUrl } from '../library/images';
import { Store } from '../model/store';
import { uid } from '../model/geometry';
import { h, icon } from '../ui/dom';
import { type Bound, alert, button, choose, numberField, section, segmented, swatches, toast, toggle } from '../ui/components';
import { HEAVY_TRIANGLES, importObjFiles } from '../library/objImport';
import { CATEGORIES } from '../library/library';
import { ELEMENT_TYPES, VOLUME_LABEL, VOLUME_TYPES, buildVolumes, isElement, newVolume, totalSize, volumeBox, volumeMesh, MATIERES } from '../library/volumes3d';
import { type MatiereInfo, matierePreview } from '../library/matieres';
import { saveCreation } from './creations';
import { openPrint3d } from './print3dDialog';
import { helpButton, offerTour } from './guide/guide';

/* Atelier de création de mobilier (maquette 05) : l'élève assemble des volumes simples (boîte, cylindre,
   plan, arche), règle leurs dimensions au clavier, leur couleur, puis enregistre le meuble dans
   « Mes créations ». L'atelier a son propre historique (annuler / rétablir). */

/** Nuancier de l'atelier, une ligne par famille : bois, neutres, chauds, verts, bleus et violets, métaux. */
const COLORS = [
  { name: 'Bouleau', hex: '#E3CDA4' }, { name: 'Hêtre', hex: '#D9B88F' }, { name: 'Chêne', hex: '#C9A97E' }, { name: 'Bambou', hex: '#D8C27A' },
  { name: 'Teck', hex: '#A87545' }, { name: 'Noyer', hex: '#8A5A3B' }, { name: 'Acajou', hex: '#7A3B2A' }, { name: 'Wengé', hex: '#4A3426' },
  { name: 'Blanc pur', hex: '#FFFFFF' }, { name: 'Blanc cassé', hex: '#F6F4F0' }, { name: 'Lin', hex: '#E8DCC8' }, { name: 'Sable', hex: '#D8C7A8' },
  { name: 'Greige', hex: '#BFB3A3' }, { name: 'Gris béton', hex: '#B8B4AD' }, { name: 'Anthracite', hex: '#4A4A4A' }, { name: 'Noir', hex: '#2E2D2B' },
  { name: 'Rose poudré', hex: '#E8C8BC' }, { name: 'Corail', hex: '#E8836B' }, { name: 'Terracotta', hex: '#BF4E36' }, { name: 'Rouille', hex: '#9C4A26' },
  { name: 'Rouge', hex: '#B3262E' }, { name: 'Bordeaux', hex: '#6E1F2B' }, { name: 'Ocre', hex: '#D9A54A' }, { name: 'Moutarde', hex: '#C99A2E' },
  { name: 'Jaune soleil', hex: '#F2C94C' }, { name: 'Pistache', hex: '#C5D49A' }, { name: 'Sauge', hex: '#6E8B6B' }, { name: 'Olive', hex: '#7D7A3A' },
  { name: 'Kaki', hex: '#6B6A4A' }, { name: 'Vert d’eau', hex: '#A8D5C8' }, { name: 'Émeraude', hex: '#1F7A5C' }, { name: 'Vert sapin', hex: '#3F5E4A' },
  { name: 'Bleu ciel', hex: '#BCD3DF' }, { name: 'Bleu ardoise', hex: '#5B6B7A' }, { name: 'Bleu canard', hex: '#1F5F6B' }, { name: 'Bleu roi', hex: '#2F4FA2' },
  { name: 'Marine', hex: '#1F2A44' }, { name: 'Lavande', hex: '#B9A9D4' }, { name: 'Lilas', hex: '#C8A2C8' }, { name: 'Prune', hex: '#5E2A4B' },
  { name: 'Chromé', hex: '#D9DCDF' }, { name: 'Acier', hex: '#A7ABAF' }, { name: 'Graphite', hex: '#3A3B3D' }, { name: 'Laiton', hex: '#C9A54B' },
  { name: 'Doré', hex: '#D4AF37' }, { name: 'Or rose', hex: '#D9A08B' }, { name: 'Cuivre', hex: '#B87333' }, { name: 'Bronze', hex: '#8C6A3F' },
];
/** Couleurs des poignées, tringles et roues. */
const ACCENT_COLORS = ['Noir', 'Graphite', 'Blanc pur', 'Chromé', 'Acier', 'Laiton', 'Doré', 'Or rose', 'Cuivre', 'Bronze', 'Chêne', 'Noyer']
  .map(n => COLORS.find(c => c.name === n)!);
const ACCENT_MATIERES = MATIERES.filter(m => [undefined, 'laque', 'metal', 'miroir', 'bois', 'cuir'].includes(m.value));
/** Variantes des éléments de meuble. */
const STYLES: Partial<Record<VolumeType, { value: string; label: string }[]>> = {
  porte: [{ value: 'pleine', label: 'Pleine' }, { value: 'moulure', label: 'Moulurée' }, { value: 'vitree', label: 'Vitrée' }, { value: 'cannee', label: 'Cannée' }, { value: 'persienne', label: 'Persienne' }],
  pieds: [{ value: 'rond', label: 'Ronds' }, { value: 'carre', label: 'Carrés' }, { value: 'fuseau', label: 'Fuseau' }, { value: 'compas', label: 'Compas' },
    { value: 'epingle', label: 'Épingle' }, { value: 'boule', label: 'Boules' }, { value: 'roulette', label: 'Roulettes' }, { value: 'central', label: 'Pied central' }],
  poignee: [{ value: 'bouton', label: 'Bouton' }, { value: 'barre', label: 'Barre' }, { value: 'longue', label: 'Longue' }, { value: 'coquille', label: 'Coquille' }],
  rideau: [{ value: 'ferme', label: 'Fermé' }, { value: 'ouvert', label: 'Ouvert' }],
  claustra: [{ value: 'lattes', label: 'Lattes' }, { value: 'ronds', label: 'Tasseaux ronds' }],
  coussin: [{ value: 'galette', label: 'Galette' }, { value: 'boudin', label: 'Boudin' }],
};
const POIGNEES: { value: Poignee; label: string }[] = [{ value: 'aucune', label: 'Aucune' }, { value: 'bouton', label: 'Bouton' }, { value: 'barre', label: 'Barre' },
  { value: 'longue', label: 'Longue' }, { value: 'coquille', label: 'Coquille' }];
/** Aide affichée en haut du panneau d'un élément de meuble. */
const ELEMENT_HELP: Partial<Record<VolumeType, string>> = {
  porte: 'Astuce : choisis d’abord le caisson, puis ajoute la porte : elle se pose devant lui, à sa taille.',
  pieds: 'Astuce : choisis d’abord le plateau (posé en hauteur), puis ajoute les pieds : ils se placent dessous, aux quatre coins.',
  caisson: 'Un meuble ouvert : côtés, dessus, dessous et tablettes. Ajoute une porte ou des tiroirs devant.',
  rideau: 'Pour une cabine d’essayage, une réserve ou une vitrine.',
  claustra: 'Une cloison légère en lattes, pour séparer un coin de la boutique.',
  portant: 'Un portant à vêtements : deux montants, une barre et deux pieds.',
};
const PICTO: Record<VolumeType, string> = {
  boite: '<path d="M8 15 24 7l16 8v18l-16 8-16-8z M8 15l16 8 16-8 M24 23v18"/>',
  cylindre: '<ellipse cx="24" cy="12" rx="12" ry="5"/><path d="M12 12v22c0 3 5 5 12 5s12-2 12-5V12"/>',
  plan: '<path d="M5 26 24 17l19 9-19 9z M5 26v3l19 9 19-9v-3"/>',
  arche: '<path d="M10 42V22a14 14 0 0 1 28 0v20h-7V22a7 7 0 0 0-14 0v20z"/>',
  boule: '<circle cx="24" cy="24" r="15"/><path d="M9 24c0 4 7 7 15 7s15-3 15-7"/>',
  demiboule: '<path d="M8 31a16 16 0 0 1 32 0"/><ellipse cx="24" cy="31" rx="16" ry="5"/>',
  arrondie: '<rect x="7" y="12" width="34" height="26" rx="8"/><path d="M13 19h22"/>',
  pyramide: '<path d="M24 7 7 33l17 8 17-8z"/><path d="M24 7v34"/>',
  cone: '<path d="M24 7 11 36c0 3 6 5 13 5s13-2 13-5z"/><path d="M11 36c0-3 6-5 13-5s13 2 13 5"/>',
  tube: '<ellipse cx="24" cy="12" rx="12" ry="5"/><ellipse cx="24" cy="12" rx="6" ry="2.5"/><path d="M12 12v22c0 3 5 5 12 5s12-2 12-5V12"/>',
  demirond: '<path d="M8 14h32c0 7-7 11-16 11S8 21 8 14z"/><path d="M8 14v20c0 7 7 9 16 9s16-2 16-9V14"/>',
  prisme: '<path d="M6 38 20 12l22 6-14 26z"/><path d="M20 12l8 32"/>',
  modele: '',
  porte: '<rect x="12" y="5" width="24" height="38" rx="1"/><rect x="16" y="9" width="16" height="30"/><path d="M29 21v6"/>',
  tiroirs: '<rect x="8" y="7" width="32" height="34" rx="1"/><path d="M8 18.5h32M8 29.5h32M20 12.5h8M20 24h8M20 35h8"/>',
  caisson: '<rect x="9" y="5" width="30" height="38"/><path d="M9 17h30M9 30h30"/>',
  pieds: '<path d="M6 16h36v4H6z M11 20l-2 22 M37 20l2 22 M17 20l-1 16 M31 20l1 16"/>',
  poignee: '<path d="M10 30V22h28v8"/><path d="M6 30h10M32 30h10"/>',
  rideau: '<path d="M6 7h36"/><path d="M10 7c-2 12 2 24-2 36h10c-3-12 1-24-2-36 M38 7c2 12-2 24 2 36H30c3-12-1-24 2-36"/>',
  claustra: '<path d="M10 6v36M17 6v36M24 6v36M31 6v36M38 6v36"/>',
  portant: '<path d="M10 42V8h28v34 M4 42h12M32 42h12"/><path d="M18 8v6l-4 6h8l-4-6 M30 8v6l-4 6h8l-4-6"/>',
  coussin: '<path d="M8 18c0-6 32-6 32 0v12c0 6-32 6-32 0z"/><path d="M8 24c10 3 22 3 32 0"/>',
};
const cmStr = (m: number) => String(Math.round(m * 100));

/** Réglages du crayon (gardés d'un volume à l'autre pendant la séance). */
interface Pen {
  on: boolean; face: Face; tool: Crayon | 'texte' | 'image'; color: string; size: number;
  texte: string; police: Police; taille: number; gras: boolean;
  /** Image à coller (déjà réduite à 1024 px) et image collée choisie sur la face (à régler ou déplacer). */
  img: PenImage | null; imgSel: string | null;
}
interface PenImage { name: string; data: string; w: number; h: number; el: HTMLImageElement; /** image d'origine (avant réduction) */ src: string }
type ImageItem = Extract<Dessin, { k: 'image' }>;
/** Les images collées sur un meuble sont réduites à 1024 px (fichier projet léger, faces nettes). */
const IMG_PX = 1024;
const EPAISSEURS = [{ value: 0.004, label: 'Fin' }, { value: 0.01, label: 'Moyen' }, { value: 0.025, label: 'Épais' }, { value: 0.06, label: 'Très épais' }];
const TAILLES = [{ value: 0.03, label: 'Petit' }, { value: 0.06, label: 'Moyen' }, { value: 0.12, label: 'Grand' }, { value: 0.2, label: 'Très grand' }];
/** Ce dont la vue 3D a besoin pour dessiner. */
interface PenHooks {
  pen: Pen;
  /** Face choisie en cliquant sur le volume (ou sur un autre volume). */
  pick(id: string, face: Face): void;
  /** Texte posé à cet endroit de la face. */
  placeText(x: number, y: number): void;
  /** Image collée à cet endroit de la face (renvoie son identifiant), ou image collée choisie. */
  placeImage(x: number, y: number, s: Surface): string | null;
  selectImage(id: string): void;
}

/** Grille de choix (variante d'un élément, type de poignée). */
function choiceGrid<T>(opts: { value: T; label: string }[], get: () => T, set: (v: T) => void): Bound {
  const btns = opts.map(o => h('button', { class: 'chx', type: 'button', onclick: () => set(o.value) }, o.label));
  const refresh = () => btns.forEach((b, i) => b.classList.toggle('on', opts[i].value === get()));
  refresh();
  return { el: h('div', { class: 'chx-g' }, btns), refresh };
}
/** Matières en vignettes, teintées de la couleur du volume. */
function matierePicker(list: MatiereInfo[], get: () => Matiere | undefined, set: (m: Matiere | undefined) => void, color: () => string, small = false): Bound {
  const pv = list.map(() => h('span', { class: 'mt-pv' }));
  const btns = list.map((m, i) => h('button', { class: 'mt', type: 'button', title: m.label, onclick: () => set(m.value) }, pv[i], h('span', null, m.label)));
  const look = (m: Matiere | undefined, c: string) => {
    const img = m ? matierePreview(m) : null;
    if (img) return { background: `url(${img}) center / cover, ${c}`, blend: 'multiply' };
    switch (m) {
      case 'laque': return { background: `radial-gradient(circle at 32% 28%, #fff 0 12%, transparent 34%), ${c}`, blend: 'normal' };
      case 'metal': return { background: `linear-gradient(135deg, #fff, #777 45%, #fff 60%, #555), ${c}`, blend: 'multiply' };
      case 'miroir': return { background: `linear-gradient(160deg, #fff 0 30%, #9aa 31% 55%, #fff 56% 62%, #667), ${c}`, blend: 'multiply' };
      case 'verre': return { background: 'linear-gradient(135deg, rgba(220,235,238,.5), rgba(255,255,255,.9) 50%, rgba(200,220,225,.5)), repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 10px 10px', blend: 'normal' };
      case 'plexi': return { background: `linear-gradient(135deg, transparent, rgba(255,255,255,.7) 50%, transparent), linear-gradient(${c}99, ${c}99), repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 10px 10px`, blend: 'normal' };
      default: return { background: c, blend: 'normal' };
    }
  };
  const refresh = () => {
    const cur = get(), c = color();
    btns.forEach((b, i) => b.classList.toggle('on', list[i].value === cur));
    pv.forEach((p, i) => { const l = look(list[i].value, c); p.style.background = l.background; p.style.backgroundBlendMode = l.blend; });
  };
  refresh();
  return { el: h('div', { class: 'mt-g' + (small ? ' mt-sm' : '') }, btns), refresh };
}

export function atelierScreen(ctx: Ctx, opts: { creation?: Creation; copy?: boolean; back: () => void; done: (id: string) => void }) {
  // Copie : on repart d'une création existante, enregistrée comme un nouveau meuble (l'original ne change pas).
  const copy = !!opts.creation && !!opts.copy;
  const editing = !!opts.creation && !copy;
  const st = new Store<Creation>(opts.creation
    ? (copy ? { ...structuredClone(opts.creation), id: 'c-' + uid(), name: copyName(opts.creation.name), team: ctx.store.doc.team.name, updated: 0 } : structuredClone(opts.creation))
    :{ id: 'c-' + uid(), name: 'Mon meuble', cat: 'decor', team: ctx.store.doc.team.name, volumes: [], updated: 0 });
  let sel: string | null = st.doc.volumes[0]?.id ?? null;
  // Volume de référence pour « Placer par rapport à » : par défaut, le volume choisi juste avant.
  let refId: string | null = null, prevSel: string | null = null;
  const vol = () => st.doc.volumes.find(v => v.id === sel);
  const edit = (fn: (v: Volume) => void) => st.update(d => { const v = d.volumes.find(x => x.id === sel); if (v) fn(v); });

  // ---------- Vue 3D ----------
  const view = new AtelierView(st, () => sel, id => { sel = id; renderAll(); });

  // ---------- Crayon : dessiner et écrire sur les faces ----------
  const pen: Pen = { on: false, face: 'devant', tool: 'feutre', color: '#2E2D2B', size: 0.01, texte: '', police: 'arrondie', taille: 0.06, gras: false, img: null, imgSel: null };
  const penHooks: PenHooks = {
    pen,
    pick: (id, face) => {
      const changed = id !== sel;
      sel = id; pen.face = face; pen.imgSel = null;
      if (changed && !canDraw(vol()!)) { stopPen(); toast(CANT_DRAW, undefined, 'warning'); return; }
      renderAll(); view.lookAtFace(face);
    },
    placeImage: (x, y, s) => {
      const im = pen.img;
      if (!im) { toast('Choisis d’abord une image dans le panneau de droite (ou importe-la).', undefined, 'warning'); return null; }
      // Taille de départ : bien visible sur la partie de la face vue de devant.
      const ratio = im.h / im.w;
      const vw = s.kind === 'tour' && !s.lying ? Math.min(s.w, 2 * s.r) : s.w, vh = s.kind === 'tour' && s.lying ? Math.min(s.h, 2 * s.r) : s.h;
      const w = r3(Math.max(0.02, Math.min(vw * 0.7, (vh * 0.7) / ratio)));
      const id = uid();
      rememberImage(id, im.el);
      edit(v => { ((v.dessins ??= {})[pen.face] ??= []).push({ k: 'image', id, name: im.name, data: im.data, x: r3(x), y: r3(y), w, h: r3(w * ratio) }); });
      pen.imgSel = id; renderAll();
      return id;
    },
    selectImage: id => { pen.imgSel = id; renderAll(); },
    placeText: (x, y) => {
      const t = pen.texte.trim();
      if (!t) { toast('Écris d’abord ton texte dans le panneau de droite.', undefined, 'warning'); return; }
      edit(v => { const l = ((v.dessins ??= {})[pen.face] ??= []); l.push({ k: 'texte', t, c: pen.color, police: pen.police, e: pen.taille, x: r3(x), y: r3(y), ...(pen.gras ? { gras: true } : {}) }); });
    },
  };
  function startPen(face?: Face, tool?: Pen['tool']) {
    const v = vol(); if (!v || !canDraw(v)) return;
    pen.on = true; pen.imgSel = null;
    if (tool) pen.tool = tool;
    const faces = facesOf(v);
    if (face) pen.face = face;
    else if (!v.dessins?.[pen.face]?.length || !faces.some(f => f.value === pen.face)) pen.face = (faces.find(f => v.dessins?.[f.value]?.length) ?? faces[0]).value;
    renderAll(); view.lookAtFace(pen.face);
  }
  function stopPen() { pen.on = false; pen.imgSel = null; renderAll(); }
  function clearFace() {
    edit(v => { if (!v.dessins) return; delete v.dessins[pen.face]; if (!Object.keys(v.dessins).length) delete v.dessins; });
    pen.imgSel = null;
  }
  /** Image collée choisie (sur la face en cours). */
  const selImage = () => vol()?.dessins?.[pen.face]?.find((d): d is ImageItem => d.k === 'image' && d.id === pen.imgSel) ?? null;
  const editImage = (fn: (d: ImageItem) => void) => edit(v => { const d = v.dessins?.[pen.face]?.find(x => x.k === 'image' && x.id === pen.imgSel); if (d?.k === 'image') fn(d); });
  /** Images proposées : celles déjà importées dans la boutique, celles déjà collées sur ce meuble, celles importées ici. */
  const sessionImages: { name: string; data: string }[] = [];
  function imageChoices() {
    const out: { name: string; data: string }[] = [], seen = new Set<string>();
    const add = (name: string, data: string) => { if (!seen.has(data)) { seen.add(data); out.push({ name, data }); } };
    for (const x of sessionImages) add(x.name, x.data);
    for (const v of st.doc.volumes) for (const l of Object.values(v.dessins ?? {})) for (const d of l ?? []) if (d.k === 'image') add(d.name, d.data);
    for (const a of ctx.store.doc.assets) add(a.name, a.data);
    return out;
  }
  async function useImage(name: string, data: string) {
    try {
      const r = await shrinkDataUrl(data, IMG_PX);
      const el = new Image(); el.src = r.data; await el.decode();
      pen.img = { name, data: r.data, w: r.w, h: r.h, el, src: data };
      renderPanel();
    } catch { toast('Cette image est illisible.', undefined, 'warning'); }
  }
  function importImage() {
    const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,.png,.jpg,.jpeg', style: { display: 'none' } });
    input.addEventListener('change', async () => {
      const f = input.files?.[0]; input.remove(); if (!f) return;
      try {
        const r = await readImageFile(f, IMG_PX);
        sessionImages.unshift({ name: r.asset.name, data: r.asset.data });
        await useImage(r.asset.name, r.asset.data);
        toast(`« ${r.asset.name} » est prête : clique sur la face pour la coller.`);
      } catch (e) { toast((e as Error).message, undefined, 'warning'); }
    });
    document.body.appendChild(input); input.click();
  }

  // ---------- Colonne de gauche ----------
  const list = h('div', { class: 'at-list', 'data-testid': 'volumes' });
  const listTitle = h('div', { class: 'p-sec-t' });
  const addTile = (t: VolumeType) => {
    const pic = h('span', { class: 'at-pic' }); pic.innerHTML = `<svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${PICTO[t]}</svg>`;
    return h('button', { class: 'at-tile', type: 'button', title: 'Ajouter : ' + VOLUME_LABEL[t], 'aria-label': 'Ajouter : ' + VOLUME_LABEL[t], onclick: () => addVolume(t) }, pic, VOLUME_LABEL[t]);
  };
  // Deux onglets : formes simples, ou éléments de meuble tout faits (porte, tiroirs, pieds, rideau…)
  let tab: 'formes' | 'elements' = 'formes';
  const tiles = h('div', { class: 'at-tiles', 'data-testid': 'at-tiles' });
  const tabs = segmented([{ value: 'formes' as const, label: 'Formes' }, { value: 'elements' as const, label: 'Éléments' }], () => tab, t => { tab = t; renderTiles(); }, 'at-tabs');
  const renderTiles = () => { tiles.replaceChildren(...(tab === 'formes' ? VOLUME_TYPES : ELEMENT_TYPES).map(addTile)); tabs.refresh(); };
  renderTiles();
  const left = h('aside', { class: 'at-left' },
    section('Ajouter', tabs.el, tiles),
    h('div', { class: 'p-sec', style: { flex: '1', minHeight: '0' } }, listTitle, list),
    h('div', { class: 'p-sec' },
      h('button', { class: 'btn at-import', type: 'button', onclick: () => pickObj() }, icon('upload_file'), 'Importer un fichier Tinkercad (OBJ)'),
      h('p', { class: 'p-help', style: { textAlign: 'center' } }, 'Fichier .obj · 5 Mo maximum')));

  function addVolume(t: VolumeType) {
    const n = st.doc.volumes.filter(v => v.type === t).length + 1;
    const cur = vol();
    const v = newVolume(t, n, cur?.color || '#C9A97E');
    // Porte devant le volume choisi, pieds sous le plateau choisi : à sa taille.
    let fitted = '';
    if (cur && (t === 'porte' || t === 'pieds')) {
      const B = bbox(cur), s = B.getSize(new THREE.Vector3());
      if (t === 'porte' && s.y >= 0.05) Object.assign(v, { w: r3(s.x), h: r3(s.y), x: r3(B.min.x), y: r3(B.max.z), z: r3(Math.max(0, B.min.y)) }), fitted = `devant « ${cur.name} »`;
      if (t === 'pieds' && B.min.y >= 0.05) Object.assign(v, { w: r3(s.x), d: r3(s.z), h: r3(B.min.y), x: r3(B.min.x), y: r3(B.min.z), z: 0 }), fitted = `sous « ${cur.name} »`;
    }
    if (!fitted && st.doc.volumes.length) { const s = totalSize(st.doc.volumes); v.x = Math.round((s.w + 0.1) * 100) / 100; }
    st.update(d => { d.volumes.push(v); });
    if (cur) prevSel = cur.id;
    sel = v.id; renderAll();
    if (fitted) toast(`${VOLUME_LABEL[t]} posée ${fitted}, à sa taille.`.replace('Pieds posée', 'Pieds posés'));
    view.frame();
  }
  function renderList() {
    listTitle.textContent = `Mon meuble · ${st.doc.volumes.length} volume${st.doc.volumes.length > 1 ? 's' : ''}`;
    if (!st.doc.volumes.length) { list.replaceChildren(h('p', { class: 'p-help' }, 'Ajoute un premier volume avec les boutons ci-dessus.')); return; }
    list.replaceChildren(...st.doc.volumes.map(v => h('div', { class: 'at-row' + (v.id === sel ? ' on' : ''), onclick: () => { sel = v.id; renderAll(); } },
      h('span', { class: 'at-dot', style: { background: v.color || 'conic-gradient(#BF4E36 0 25%, #6E8B6B 0 50%, #C9A97E 0 75%, #5B6B7A 0)' } }), h('span', { class: 'at-name' }, v.name),
      h('button', { class: 'btn btn-ghost btn-icon', type: 'button', title: v.hidden ? 'Afficher' : 'Masquer (dans l’atelier seulement)',
        onclick: (e: MouseEvent) => { e.stopPropagation(); st.update(d => { const x = d.volumes.find(q => q.id === v.id)!; x.hidden = !x.hidden; }); } }, icon(v.hidden ? 'visibility_off' : 'visibility')))));
  }

  // ---------- Panneau de droite ----------
  const panelHost = h('div', { style: { display: 'contents' } });
  let panelKey = '', binds: Bound[] = [];
  const saveBtn = h('button', { class: 'btn btn-primary btn-xl', type: 'button', onclick: () => void save() }, icon('bookmark_add'), editing ? 'Enregistrer le meuble' : 'Ajouter à Mes créations');
  function renderPanel() {
    const v = vol();
    if (pen.on && !(v && canDraw(v))) pen.on = false;
    if (v && pen.on && !facesOf(v).some(f => f.value === pen.face)) pen.face = facesOf(v)[0].value;
    if (pen.imgSel && !selImage()) pen.imgSel = null;
    view.pen = pen.on ? penHooks : null;
    if (v && pen.on) {
      const key = `pen|${v.id}|${v.type}|${v.turned}|${pen.tool}|${pen.face}|${pen.imgSel}|${pen.img?.data.length}|${pen.tool === 'image' ? imageChoices().length : ''}`;
      saveBtn.disabled = !st.doc.volumes.length;
      if (key === panelKey) { binds.forEach(b => b.refresh()); return; }
      panelKey = key; binds = [];
      penPanel(v);
      binds.forEach(x => x.refresh());
      return;
    }
    const key = v ? `${v.id}|${v.type}|${v.turned}|${v.style}|${v.poignee}|${v.fond}|${st.doc.volumes.map(x => x.id + x.name).join()}` : 'meuble';
    saveBtn.disabled = !st.doc.volumes.length;
    if (key === panelKey) { binds.forEach(b => b.refresh()); return; }
    panelKey = key; binds = [];
    if (v && prevSel && prevSel !== v.id && st.doc.volumes.some(x => x.id === prevSel)) refId = prevSel;
    if (v) prevSel = v.id;
    const b = <T extends Bound>(x: T) => { binds.push(x); return x.el; };
    const nf = (label: string, k: 'w' | 'd' | 'h' | 't' | 'x' | 'y' | 'z', min = 1, max = 400) => b(numberField({ label, unit: 'cm', min, max,
      get: () => (vol()?.[k] ?? 0) * 100, set: val => edit(x => { x[k] = val / 100; fixArch(x); }) }));
    const intf = (label: string, k: 'n' | 'n2', min: number, max: number, def: number) => b(numberField({ label, unit: '', min, max,
      get: () => vol()?.[k] ?? def, set: val => edit(x => { x[k] = Math.round(val); }) }));
    let body: (Node | null)[];
    if (v) {
      const dims: Record<VolumeType, () => HTMLElement> = {
        boite: () => h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h')),
        cylindre: () => h('div', { class: 'g2' }, nf('Diamètre', 'w'), nf(v.turned ? 'Longueur' : 'Hauteur', 'h')),
        plan: () => h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Largeur', 'd'), nf('Épaisseur', 't', 1, 50)),
        arche: () => h('div', { class: 'g2' }, nf('Largeur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h'), nf('Épaisseur', 't', 1, 100)),
        boule: () => h('div', { class: 'g2' }, nf('Diamètre', 'w')),
        demiboule: () => h('div', { class: 'g2' }, nf('Diamètre', 'w')),
        arrondie: () => h('div', { class: 'g2' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h'), nf('Arrondi', 't', 1, 100)),
        pyramide: () => h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h')),
        cone: () => h('div', { class: 'g3' }, nf('Diamètre bas', 'w'), nf('Diamètre haut', 'd', 0), nf('Hauteur', 'h')),
        tube: () => h('div', { class: 'g3' }, nf('Diamètre', 'w'), nf(v.turned ? 'Longueur' : 'Hauteur', 'h'), nf('Épaisseur', 't', 1, 100)),
        demirond: () => h('div', { class: 'g2' }, nf('Diamètre', 'w'), nf(v.turned ? 'Longueur' : 'Hauteur', 'h')),
        prisme: () => h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h')),
        modele: () => modelDims(),
        porte: () => h('div', { class: 'g3' }, nf('Largeur', 'w'), nf('Hauteur', 'h'), nf('Épaisseur', 't', 1, 10)),
        tiroirs: () => h('div', { class: 'p-sec' }, h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h')), h('div', { class: 'g2' }, intf('Nombre de tiroirs', 'n', 1, 10, 3))),
        caisson: () => h('div', { class: 'p-sec' }, h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h')),
          h('div', { class: 'g3' }, nf('Planches', 't', 1, 10), intf('Tablettes', 'n', 0, 15, 3), intf('Séparations', 'n2', 0, 10, 0))),
        pieds: () => h('div', { class: 'p-sec' }, h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h')), h('div', { class: 'g2' }, nf('Section du pied', 't', 1, 30))),
        poignee: () => h('div', { class: 'g2' }, nf('Longueur', 'w', 2, 200)),
        rideau: () => h('div', { class: 'g3' }, nf('Largeur', 'w'), nf('Hauteur', 'h'), nf('Plis', 't', 1, 30)),
        claustra: () => h('div', { class: 'p-sec' }, h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Hauteur', 'h'), nf('Profondeur', 'd', 1, 30)),
          h('div', { class: 'g2' }, nf('Largeur des lattes', 't', 1, 30), intf('Nombre de lattes', 'n', 2, 80, 12))),
        portant: () => h('div', { class: 'p-sec' }, h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Hauteur', 'h')), h('div', { class: 'g2' }, nf('Diamètre du tube', 't', 1, 8))),
        coussin: () => v.style === 'boudin' ? h('div', { class: 'g2' }, nf('Longueur', 'w'), nf('Diamètre', 'h')) : h('div', { class: 'g3' }, nf('Longueur', 'w'), nf('Profondeur', 'd'), nf('Épaisseur', 'h', 1, 100)),
      };
      const nameIn = h('input', { value: v.name, 'aria-label': 'Nom du volume', maxLength: 40 });
      nameIn.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') nameIn.blur(); });
      nameIn.addEventListener('change', () => edit(x => { x.name = nameIn.value.trim() || x.name; }));
      const turn = v.type === 'cylindre' || v.type === 'tube' || v.type === 'demirond' ? toggle('Couché', 'rotate_right', () => !!vol()?.turned, val => edit(x => { if (x.turned !== val) turnDessins(x); x.turned = val; }))
        : v.type === 'plan' ? toggle('Debout', 'rotate_right', () => !!vol()?.turned, val => edit(x => { x.turned = val; }))
        : v.type === 'prisme' ? toggle('En coin (triangle droit)', 'rotate_right', () => !!vol()?.turned, val => edit(x => { x.turned = val; }))
        : v.type === 'demiboule' ? toggle('À l’envers (côté plat en haut)', 'swap_vert', () => !!vol()?.turned, val => edit(x => { x.turned = val; }))
        : v.type === 'porte' ? toggle('Poignée à gauche', 'swap_horiz', () => !!vol()?.turned, val => edit(x => { x.turned = val; }))
        : v.type === 'tiroirs' ? toggle('Tiroirs côte à côte', 'view_column', () => !!vol()?.turned, val => edit(x => { x.turned = val; }))
        : v.type === 'claustra' ? toggle('Lattes horizontales', 'rotate_right', () => !!vol()?.turned, val => edit(x => { x.turned = val; }))
        : v.type === 'poignee' ? toggle('Verticale', 'rotate_right', () => !!vol()?.turned, val => edit(x => { x.turned = val; })) : null;
      const fond = v.type === 'caisson' ? toggle('Avec un fond', 'check_box_outline_blank', () => !!vol()?.fond, val => edit(x => { x.fond = val; }))
        : v.type === 'rideau' ? toggle('Avec une tringle', 'horizontal_rule', () => vol()?.fond !== false, val => edit(x => { x.fond = val; }))
        : v.type === 'portant' ? toggle('Avec une tablette en bas', 'shelves', () => !!vol()?.fond, val => edit(x => { x.fond = val; })) : null;
      const styles = STYLES[v.type];
      const hasHandle = v.type === 'porte' || v.type === 'tiroirs';
      const accentFor = hasHandle ? ((v.poignee ?? 'barre') !== 'aucune' ? 'Couleur des poignées' : '')
        : v.type === 'rideau' ? (v.fond !== false ? 'Couleur de la tringle' : '')
        : v.type === 'pieds' ? (v.style === 'roulette' ? 'Couleur des roues' : '')
        : v.type === 'portant' ? (v.fond ? 'Couleur de la tablette' : '') : '';
      body = [
        h('label', { class: 'tf' }, 'Nom du volume', nameIn),
        ELEMENT_HELP[v.type] ? h('p', { class: 'p-help' }, ELEMENT_HELP[v.type]!) : null,
        styles ? section('Modèle', b(choiceGrid(styles, () => vol()?.style ?? styles[0].value, s => edit(x => { x.style = s; })))) : null,
        section('Dimensions', dims[v.type]()),
        turn ? b(turn) : null,
        fond ? b(fond) : null,
        hasHandle ? section('Poignées', b(choiceGrid(POIGNEES, () => vol()?.poignee ?? 'barre', p => edit(x => { x.poignee = p; })))) : null,
        section('Position (depuis le coin du meuble)', h('div', { class: 'g3' }, nf('X', 'x', -500, 500), nf('Y', 'y', -500, 500), nf('Z (hauteur)', 'z', 0, 500))),
        placeRelative(v),
        section('Rotation et inclinaison (en degrés)',
          h('div', { class: 'rot-row rot-free' },
            h('button', { class: 'sq', type: 'button', title: '−15°', onclick: () => edit(x => { x.rot = norm360(x.rot - 15); }) }, icon('rotate_left')),
            b(numberField({ label: 'Tourner (vue de dessus)', unit: '°', min: -360, max: 360, get: () => vol()?.rot ?? 0, set: a => edit(x => { x.rot = norm360(a); }),
              title: 'N’importe quel angle, par exemple 37' })),
            h('button', { class: 'sq', type: 'button', title: '+15°', onclick: () => edit(x => { x.rot = norm360(x.rot + 15); }) }, icon('rotate_right'))),
          h('div', { class: 'g2' },
            b(numberField({ label: 'Pencher vers l’avant', unit: '°', min: -180, max: 180, get: () => vol()?.tiltX ?? 0, set: a => edit(x => { x.tiltX = a; }) })),
            b(numberField({ label: 'Pencher vers la droite', unit: '°', min: -180, max: 180, get: () => vol()?.tiltY ?? 0, set: a => edit(x => { x.tiltY = a; }) }))),
          h('p', { class: 'p-help' }, 'Un angle négatif penche vers l’arrière ou vers la gauche. Après une inclinaison, « Au sol » ou « Dessus » recalent le volume.'),
          button('Remettre droit', 'restart_alt', 'btn-ghost', () => edit(x => { x.rot = 0; x.tiltX = 0; x.tiltY = 0; }))),
        section(isElement(v.type) ? 'Couleur' : 'Couleur du volume', colorPicker(v)),
        v.type === 'modele' ? null : section('Matière', b(matierePicker(MATIERES, () => vol()?.matiere, m => edit(x => { if (m) x.matiere = m; else delete x.matiere; }), () => vol()?.color || '#C9A97E')),
          h('p', { class: 'p-help' }, 'La couleur teinte la matière : un bois « Noyer », un marbre « Noir », un métal « Laiton »… Verre ou plexiglas : le volume devient transparent.')),
        accentFor ? section(accentFor, h('div', { 'data-testid': 'accent' }, b(swatches(ACCENT_COLORS, () => vol()?.color2 ?? '#2E2D2B', c => edit(x => { x.color2 = c; }), 'sws8')),
          b(matierePicker(ACCENT_MATIERES, () => vol()?.matiere2 ?? 'metal', m => edit(x => { x.matiere2 = m; }), () => vol()?.color2 || '#2E2D2B', true)))) : null,
        section('Dessin, texte et image', canDraw(v)
          ? h('div', { class: 'p-sec' },
            h('div', { class: 'g2' },
              h('button', { class: 'btn btn-secondary', type: 'button', 'data-testid': 'pen-start', onclick: () => startPen() }, icon('draw'), 'Dessiner, écrire'),
              h('button', { class: 'btn btn-secondary', type: 'button', 'data-testid': 'image-start', onclick: () => startPen(undefined, 'image') }, icon('add_photo_alternate'), 'Coller une image')),
            h('p', { class: 'p-help' }, dessinCount(v)
              ? `${dessinCount(v)} trait${dessinCount(v) > 1 ? 's' : ''}, texte${dessinCount(v) > 1 ? 's' : ''} ou image${dessinCount(v) > 1 ? 's' : ''} sur ce volume.`
              : v.type === 'cylindre' || v.type === 'tube' ? 'Crayon, texte ou image (PNG, JPG), sur le dessus, le dessous ou tout autour.' : 'Crayon, feutre, marqueur, craie, pinceau, texte ou image (PNG, JPG), sur la face de ton choix.'))
          : h('p', { class: 'p-help' }, CANT_DRAW)),
        h('div', { class: 'g2' }, button('Dupliquer', 'content_copy', 'btn-secondary', () => duplicate()), button('Supprimer', 'delete', 'btn-danger', () => remove())),
      ];
    } else {
      const nameIn = h('input', { value: st.doc.name, 'aria-label': 'Nom du meuble', maxLength: 40 });
      nameIn.addEventListener('keydown', e => e.stopPropagation());
      nameIn.addEventListener('change', () => st.update(d => { d.name = nameIn.value.trim() || 'Mon meuble'; }));
      binds.push({ el: nameIn, refresh: () => { if (document.activeElement !== nameIn) nameIn.value = st.doc.name; } });
      const printBtn = h('button', { class: 'btn btn-secondary', type: 'button', 'data-testid': 'atelier-print3d', onclick: () => print3d() }, icon('deployed_code'), 'Imprimer en 3D (STL, OBJ)');
      binds.push({ el: printBtn, refresh: () => { printBtn.disabled = !st.doc.volumes.length; } });
      body = [
        h('label', { class: 'tf' }, 'Nom du meuble', nameIn),
        h('p', { class: 'p-help' }, h('b', null, 'Ajoute des volumes'), ' à gauche, puis clique sur un volume pour régler ses dimensions, sa position et sa couleur. Tu peux aussi le ', h('b', null, 'glisser'), ' sur le plateau.'),
        h('p', { class: 'p-help' }, 'Astuce : la position est mesurée depuis le coin du meuble, marqué par les deux traits orange du plateau.'),
        section('Impression 3D', printBtn,
          h('p', { class: 'p-help' }, 'Télécharge le meuble à l’échelle de la maquette, pour l’imprimante 3D.')),
      ];
    }
    const title = v ? v.name : 'Mon meuble';
    panelHost.replaceChildren(h('aside', { class: 'pn', 'data-testid': 'atelier-panel' },
      h('div', { class: 'pn-h' }, h('div', { class: 'pn-ic' }, icon(v ? 'category' : 'handyman')),
        h('div', { class: 'pn-t' }, h('div', { class: 'pn-t1' }, title), h('div', { class: 'pn-t2' }, v ? VOLUME_LABEL[v.type] : 'Atelier de mobilier')),
        v ? h('button', { class: 'btn btn-ghost btn-icon', type: 'button', title: 'Désélectionner', onclick: () => { sel = null; renderAll(); } }, icon('close')) : null),
      h('div', { class: 'pn-b' }, ...body),
      h('div', { class: 'pn-f' }, saveBtn)));
    binds.forEach(x => x.refresh());
  }
  /** Fichier STL / OBJ du meuble en cours (volumes masqués compris : ils ne sont cachés que dans l'atelier). */
  function print3d() {
    const vols = st.doc.volumes;
    openPrint3d(ctx, { name: st.doc.name, object: buildVolumes(vols), names: id => vols.find(v => v.id === id)?.name });
  }
  /** Panneau du crayon : face, outil, épaisseur ou texte, couleur. */
  function penPanel(v: Volume) {
    const b = <T extends Bound>(x: T) => { binds.push(x); return x.el; };
    const FACES = facesOf(v);
    const faceLabel = (f: Face) => { const n = vol()?.dessins?.[f]?.length ?? 0; return FACES.find(x => x.value === f)!.label + (n ? ` · ${n}` : ''); };
    const faces = choiceGrid(FACES, () => pen.face, f => { pen.face = f; pen.imgSel = null; renderAll(); view.lookAtFace(f); });
    // Le nombre de dessins de chaque face suit les traits ajoutés.
    binds.push({ el: faces.el, refresh: () => { faces.refresh(); [...faces.el.children].forEach((c, i) => { c.textContent = faceLabel(FACES[i].value); }); } });
    const tools = choiceGrid<Pen['tool']>([...CRAYONS, { value: 'texte', label: 'Texte' }, { value: 'image', label: 'Image' }], () => pen.tool, t => { pen.tool = t; renderAll(); });
    tools.el.setAttribute('data-testid', 'pen-tools');
    let toolBody: (Node | null)[];
    if (pen.tool === 'texte') {
      const input = h('input', { value: pen.texte, 'aria-label': 'Texte à écrire', maxLength: 40, placeholder: 'Ex. : SOLDES, Café, -20 %' });
      input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); });
      input.addEventListener('input', () => { pen.texte = input.value; });
      const fonts = choiceGrid(POLICES, () => pen.police, p => { pen.police = p; fonts.refresh(); });
      [...fonts.el.children].forEach((c, i) => { (c as HTMLElement).style.fontFamily = POLICES[i].css; });
      toolBody = [
        h('label', { class: 'tf' }, 'Texte', input),
        section('Police', b(fonts)),
        section('Taille des lettres', b(segmented(TAILLES, () => pen.taille, t => { pen.taille = t; renderPanel(); }))),
        b(toggle('Gras', 'format_paint', () => pen.gras, g => { pen.gras = g; renderPanel(); })),
        h('p', { class: 'p-help' }, h('b', null, 'Puis clique sur la face'), ', là où tu veux le centre du texte.'),
      ];
    } else if (pen.tool === 'image') {
      toolBody = imageBody(v, b);
    } else {
      toolBody = [section(pen.tool === 'gomme' ? 'Taille de la gomme' : 'Épaisseur', b(segmented(EPAISSEURS, () => pen.size, s => { pen.size = s; renderPanel(); }))),
        h('p', { class: 'p-help' }, pen.tool === 'gomme' ? 'Frotte sur la face pour effacer.' : h('span', null, h('b', null, 'Glisse sur la face'), ' entourée en orange pour dessiner.'))];
    }
    const body = [
      h('p', { class: 'p-help' }, FACES.length === 1 ? 'Le tour du tube se décore comme une étiquette. Glisse le fond pour tourner autour.'
        : 'Clique sur une face du volume pour la choisir : la vue se place bien en face. Glisse le fond pour tourner autour.'),
      pen.face === 'tour' ? h('p', { class: 'p-help' }, 'Le tour est déroulé comme l’étiquette d’une boîte de conserve : ce qui dépasse d’un côté revient de l’autre, derrière.') : null,
      section('Face', faces.el),
      section('Outil', b(tools)),
      ...toolBody,
      pen.tool === 'gomme' || pen.tool === 'image' ? null : section('Couleur', b(swatches(COLORS, () => pen.color, c => { pen.color = c; renderPanel(); }, 'sws8'))),
      h('div', { class: 'g2' },
        button('Effacer la face', 'ink_eraser', 'btn-danger', () => clearFace()),
        h('button', { class: 'btn btn-primary', type: 'button', 'data-testid': 'pen-stop', onclick: () => stopPen() }, icon('check'), 'Terminer')),
    ];
    panelHost.replaceChildren(h('aside', { class: 'pn', 'data-testid': 'atelier-panel' },
      h('div', { class: 'pn-h' }, h('div', { class: 'pn-ic' }, icon('draw')),
        h('div', { class: 'pn-t' }, h('div', { class: 'pn-t1' }, v.name), h('div', { class: 'pn-t2' }, 'Crayon, texte et image')),
        h('button', { class: 'btn btn-ghost btn-icon', type: 'button', title: 'Terminer le dessin', onclick: () => stopPen() }, icon('close'))),
      h('div', { class: 'pn-b' }, ...body),
      h('div', { class: 'pn-f' }, saveBtn)));
  }
  /** Outil image : choisir ou importer l'image, puis régler celle qui est collée. */
  function imageBody(v: Volume, b: <T extends Bound>(x: T) => HTMLElement): (Node | null)[] {
    const choices = imageChoices();
    const grid = h('div', { class: 'at-imgs', 'data-testid': 'pen-images' },
      ...choices.map(c => h('button', { class: 'at-img' + (sameImage(c.data) ? ' on' : ''), type: 'button', title: c.name, 'aria-label': 'Image ' + c.name,
        style: { backgroundImage: `url(${c.data})` }, onclick: () => void useImage(c.name, c.data) })));
    const out: (Node | null)[] = [
      section('Image à coller', choices.length ? grid : null,
        h('button', { class: 'btn ' + (choices.length ? 'btn-secondary' : 'btn-primary'), type: 'button', 'data-testid': 'pen-import', onclick: () => importImage() }, icon('upload_file'), 'Importer une image'),
        h('p', { class: 'p-help' }, `PNG ou JPG, ${MAX_IMAGE_MB} Mo maximum (par exemple faite sur Canva). Utilise des images faites par toi ou libres de droits.`)),
      h('p', { class: 'p-help' }, pen.img ? h('span', null, h('b', null, 'Clique sur la face'), ' pour coller l’image. Clique sur une image déjà collée pour la régler, glisse-la pour la déplacer.')
        : 'Choisis une image ci-dessus, puis clique sur la face.'),
    ];
    const d = selImage();
    if (d) {
      const s = view.surfaceOf(v, pen.face);
      const ratio = d.h / d.w;
      const tour = s?.kind === 'tour';
      out.push(section(h('span', null, 'Image collée : ', h('b', null, d.name)),
        h('div', { class: 'g2' },
          b(numberField({ label: 'Largeur', unit: 'cm', min: 1, max: 600, get: () => (selImage()?.w ?? 0) * 100,
            set: val => editImage(x => { const k = x.h / x.w; x.w = r3(val / 100); x.h = r3(x.w * k); }) })),
          b(numberField({ label: 'Tourner', unit: '°', min: -360, max: 360, get: () => selImage()?.rot ?? 0,
            set: a => editImage(x => { const n = norm360(a); if (n) x.rot = n; else delete x.rot; }) }))),
        s ? h('div', { class: 'g2' },
          button(tour ? 'Tout le tour' : 'Remplir la face', tour ? '360' : 'fit_screen', 'btn-secondary', () => editImage(x => {
            // Tour : l'image fait juste une fois le tour (étiquette). Face : elle la couvre toute, ce qui dépasse est coupé.
            const w = tour ? (s.lying ? s.h / ratio : s.w) : Math.max(s.w, s.h / ratio); x.x = 0; x.y = 0; x.w = r3(w); x.h = r3(w * ratio); delete x.rot;
          }), tour ? 'L’image fait tout le tour, comme une étiquette' : 'L’image couvre toute la face (ce qui dépasse est coupé)'),
          button('Au centre', 'filter_center_focus', 'btn-secondary', () => editImage(x => { x.x = 0; x.y = 0; }))) : null,
        button('Retirer cette image', 'delete', 'btn-danger', () => { const id = pen.imgSel; pen.imgSel = null; edit(x => { const l = x.dessins?.[pen.face]; if (l) x.dessins![pen.face] = l.filter(q => !(q.k === 'image' && q.id === id)); }); })));
    }
    return out;
  }
  const sameImage = (data: string) => !!pen.img && (pen.img.data === data || pen.img.src === data);
  /** Pastilles de couleur ; un modèle importé peut garder ses couleurs d'origine (couleur vide). */
  function colorPicker(v: Volume): HTMLElement {
    const sw = swatches(COLORS, () => vol()?.color ?? '', c => edit(x => { x.color = c; }), 'sws8');
    binds.push(sw);
    if (v.type === 'modele') {
      const orig = h('button', { type: 'button', class: 'sw orig', title: 'Couleurs d’origine', 'aria-label': 'Couleurs d’origine', onclick: () => edit(x => { x.color = ''; }) });
      sw.el.prepend(orig);
      binds.push({ el: orig, refresh: () => orig.classList.toggle('on', !vol()?.color) });
    }
    return sw.el;
  }

  /* ---------- Modèle importé de Tinkercad ---------- */
  let modelRatio = true;
  function pickObj() {
    const input = h('input', { type: 'file', accept: '.zip,.obj,.mtl', multiple: true, style: { display: 'none' } });
    input.addEventListener('change', async () => {
      const files = [...(input.files ?? [])]; input.remove();
      if (!files.length) return;
      try {
        const r = await importObjFiles(files);
        const [w, hgt, d] = r.mesh.size;
        const v: Volume = { ...newVolume('modele', 1), name: r.name, w, h: hgt, d, mesh: r.mesh };
        if (st.doc.volumes.length) { const s = totalSize(st.doc.volumes); v.x = Math.round((s.w + 0.1) * 100) / 100; }
        st.update(doc => { doc.volumes.push(v); });
        sel = v.id; renderAll(); view.frame();
        const dims = `${cmStr(w)} × ${cmStr(d)} × ${cmStr(hgt)} cm`;
        if (r.warnings.length) toast(r.warnings.join(' '), undefined, 'warning');
        else toast(`« ${r.name} » importé : ${dims}, ${r.mesh.triangles.toLocaleString('fr-FR')} triangles.`);
      } catch (e) {
        toast((e as Error).message, undefined, 'warning');
      }
    });
    document.body.appendChild(input);
    input.click();
  }
  /** Dimensions d'un modèle importé : proportions gardées par défaut, taille d'origine Tinkercad. */
  function modelDims(): HTMLElement {
    const v = vol()!, m = v.mesh!;
    const setDim = (k: 'w' | 'd' | 'h', val: number) => edit(x => {
      const f = val / 100 / x[k];
      if (modelRatio) { x.w = r3(x.w * f); x.d = r3(x.d * f); x.h = r3(x.h * f); }
      x[k] = val / 100;
    });
    const field = (label: string, k: 'w' | 'd' | 'h') => numberField({ label, unit: 'cm', min: 1, max: 600, get: () => (vol()?.[k] ?? 0) * 100, set: val => setDim(k, val) });
    const fw = field('Longueur', 'w'), fd = field('Profondeur', 'd'), fh = field('Hauteur', 'h');
    binds.push(fw, fd, fh);
    const ratio = h('input', { type: 'checkbox', checked: modelRatio, onchange: (e: Event) => { modelRatio = (e.target as HTMLInputElement).checked; } });
    const mm = (x: number) => Math.round(x * 1000);
    return h('div', { class: 'p-sec' },
      h('label', { class: 'chk' }, ratio, 'Garder les proportions'),
      h('div', { class: 'g3' }, fw.el, fd.el, fh.el),
      h('p', { class: 'p-help' }, `Taille dans Tinkercad : ${mm(m.size[0])} × ${mm(m.size[2])} × ${mm(m.size[1])} mm · ${m.triangles.toLocaleString('fr-FR')} triangles`),
      m.triangles > HEAVY_TRIANGLES ? alert('warning', 'Modèle lourd', 'Il peut ralentir les PC du collège. Simplifie-le dans Tinkercad si la 3D devient lente.') : null,
      h('div', { class: 'g2' },
        button('Taille d’origine', 'restart_alt', 'btn-secondary', () => edit(x => { x.w = m.size[0]; x.h = m.size[1]; x.d = m.size[2]; })),
        button('Redresser', 'rotate_right', 'btn-secondary', () => { edit(x => { x.tiltX = ((x.tiltX ?? 0) + 90) % 360; }); align('sol'); })));
  }

  /** « Placer par rapport à » : centrer, poser dessus, coller à côté d'un autre volume. */
  function placeRelative(v: Volume): HTMLElement {
    const others = st.doc.volumes.filter(x => x.id !== v.id);
    if (!others.length) return section('Placer par rapport à…', h('p', { class: 'p-help' }, 'Ajoute un deuxième volume pour le placer par rapport au premier (centrer, poser dessus, coller à côté).'));
    const size = (x: Volume) => { const s = bbox(x).getSize(new THREE.Vector3()); return s.x * s.y * s.z; };
    if (!refId || !others.some(x => x.id === refId)) refId = [...others].sort((a, b) => size(b) - size(a))[0].id;
    const ref = h('select', { class: 'at-select', 'aria-label': 'Volume de référence', onchange: (e: Event) => { refId = (e.target as HTMLSelectElement).value; } },
      ...others.map(x => h('option', { value: x.id, selected: x.id === refId }, x.name)));
    const act = (ic: string, label: string, kind: Align, title: string) =>
      h('button', { class: 'algn', type: 'button', title, 'aria-label': title, onclick: () => align(kind) }, icon(ic), label);
    return section('Placer par rapport à…', ref,
      h('div', { class: 'algn-g' },
        act('filter_center_focus', 'Au centre', 'centre', 'Centrer sur le volume de référence (vu de dessus)'),
        act('align_horizontal_center', 'Centrer ↔', 'centreX', 'Centrer de gauche à droite'),
        act('align_vertical_center', 'Centrer ↕', 'centreY', 'Centrer de l’avant à l’arrière'),
        act('vertical_align_top', 'Dessus', 'dessus', 'Poser sur le dessus du volume de référence'),
        act('vertical_align_bottom', 'Au sol', 'sol', 'Poser au sol (hauteur 0)'),
        act('align_vertical_bottom', 'Même bas', 'bas', 'Mettre à la même hauteur de bas que la référence'),
        act('west', 'À gauche', 'gauche', 'Coller sur le côté gauche de la référence'),
        act('east', 'À droite', 'droite', 'Coller sur le côté droit de la référence'),
        act('south', 'Devant', 'devant', 'Coller devant la référence'),
        act('north', 'Derrière', 'derriere', 'Coller derrière la référence')));
  }
  function align(kind: Align) {
    const v = vol(), r = st.doc.volumes.find(x => x.id === refId);
    if (!v || !r) return;
    const A = bbox(v), B = bbox(r), ca = A.getCenter(new THREE.Vector3()), cb = B.getCenter(new THREE.Vector3());
    let dx = 0, dy = 0, dz = 0; // dy = profondeur (axe z en 3D), dz = hauteur (axe y en 3D)
    switch (kind) {
      case 'centre': dx = cb.x - ca.x; dy = cb.z - ca.z; break;
      case 'centreX': dx = cb.x - ca.x; break;
      case 'centreY': dy = cb.z - ca.z; break;
      case 'dessus': dz = B.max.y - A.min.y; break;
      case 'sol': dz = -A.min.y; break;
      case 'bas': dz = B.min.y - A.min.y; break;
      case 'gauche': dx = B.min.x - A.max.x; break;
      case 'droite': dx = B.max.x - A.min.x; break;
      case 'devant': dy = B.max.z - A.min.z; break;
      case 'derriere': dy = B.min.z - A.max.z; break;
    }
    edit(x => { x.x = r3(x.x + dx); x.y = r3(x.y + dy); x.z = Math.max(0, r3(x.z + dz)); });
  }
  /** Une arche garde une hauteur au moins égale à sa demi-largeur et une épaisseur raisonnable. */
  function fixArch(v: Volume) {
    if (v.type !== 'arche') return;
    v.h = Math.max(v.h, v.w / 2 + 0.02);
    v.t = Math.min(v.t, v.w / 2 - 0.01);
  }
  function duplicate() {
    const v = vol(); if (!v) return;
    const c = { ...structuredClone(v), id: uid(), name: v.name + ' (copie)', x: v.x + 0.1, y: v.y + 0.1 };
    st.update(d => { d.volumes.push(c); }); sel = c.id; renderAll();
  }
  function remove() {
    if (!sel) return;
    const id = sel;
    st.update(d => { d.volumes = d.volumes.filter(v => v.id !== id); }); sel = null; renderAll();
  }

  // ---------- Barre du haut et pastilles ----------
  const total = h('div', { class: 'pill at-total' });
  const nameTop = h('input', { class: 'at-name-in', 'aria-label': 'Nom du meuble', maxLength: 40 });
  nameTop.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') nameTop.blur(); });
  nameTop.addEventListener('change', () => st.update(d => { d.name = nameTop.value.trim() || 'Mon meuble'; }));
  const catTop = h('select', { class: 'at-cat', 'aria-label': 'Catégorie du meuble', onchange: (e: Event) => st.update(d => { d.cat = (e.target as HTMLSelectElement).value; }) },
    ...CATEGORIES.filter(c => c.id !== 'tout').map(c => h('option', { value: c.id }, c.label)));
  const undo = h('button', { class: 'btn btn-ghost', type: 'button', title: 'Annuler (Ctrl+Z)', onclick: () => { st.undo(); } }, icon('undo'), 'Annuler');
  const redo = h('button', { class: 'btn btn-ghost', type: 'button', title: 'Rétablir (Ctrl+Y)', onclick: () => { st.redo(); } }, icon('redo'), 'Rétablir');
  const back = async () => {
    if (st.canUndo || copy) {
      const c = await choose('Quitter l’atelier ?', 'Ton meuble n’est pas encore dans « Mes créations ».', [
        { label: 'Rester', value: 'non', cls: 'btn-ghost' }, { label: 'Quitter sans enregistrer', value: 'oui', cls: 'btn-danger' }, { label: 'Enregistrer', value: 'save', cls: 'btn-primary', icon: 'bookmark_add' }]);
      if (c === 'save') { await save(); return; }
      if (c !== 'oui') return;
    }
    cleanup(); opts.back();
  };
  const hintMove = h('div', { class: 'pill' }, icon('open_with'), 'Glisser un volume : le déplacer (Maj : 1 cm)');
  const hintPen = h('div', { class: 'pill' }, icon('draw'), 'Glisser sur la face orange : dessiner');
  const el = h('div', { class: 'ed at', 'data-testid': 'atelier' },
    h('header', { class: 'tb' },
      h('div', { class: 'tb-l' },
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => void back() }, icon('arrow_back'), 'Retour à la boutique'),
        h('div', { class: 'tb-title' }, h('div', { class: 'tb-name', style: { pointerEvents: 'none' } }, 'Atelier de mobilier'),
          h('div', { class: 'tb-status', style: { color: 'var(--text-3)' } }, editing ? 'Modifier une création' : copy ? `Copie de « ${opts.creation!.name} »` : 'Nouveau meuble'))),
      h('div'),
      h('div', { class: 'tb-r' }, helpButton(), undo, redo)),
    h('div', { class: 'ed-body' }, left,
      h('main', { class: 'vp' }, view.el,
        h('div', { class: 'at-pills' }, h('label', { class: 'pill at-name' }, h('span', null, 'Nom'), nameTop), h('label', { class: 'pill at-name' }, h('span', null, 'Rangé dans'), catTop), total),
        h('label', { class: 'pill at-name at-step', title: 'Les volumes glissés à la souris s’accrochent sur ce pas (Maj : 1 cm)' }, icon('grid_4x4'), h('span', null, 'Pas'),
          h('select', { class: 'at-cat', 'aria-label': 'Pas de l’aimantation', onchange: (e: Event) => { view.step = +(e.target as HTMLSelectElement).value; } },
            h('option', { value: '0.01' }, '1 cm'), h('option', { value: '0.05', selected: true }, '5 cm'), h('option', { value: '0.1' }, '10 cm'))),
        h('div', { class: 'vp-zoom' },
          h('button', { type: 'button', title: 'Zoom arrière', onclick: () => view.zoom(1.2) }, icon('remove')),
          h('button', { type: 'button', title: 'Recentrer', onclick: () => view.frame() }, icon('center_focus_strong')),
          h('button', { type: 'button', title: 'Zoom avant', onclick: () => view.zoom(1 / 1.2) }, icon('add'))),
        h('div', { class: 'vp-hints' }, hintMove, hintPen, h('div', { class: 'pill' }, icon('mouse'), 'Glisser le fond : tourner'))),
      panelHost));

  function renderAll() {
    if (sel && !vol()) sel = null;
    renderList(); renderPanel(); view.sync();
    hintMove.hidden = pen.on; hintPen.hidden = !pen.on;
    hintPen.lastChild!.textContent = pen.tool === 'texte' ? 'Cliquer sur la face orange : écrire' : pen.tool === 'gomme' ? 'Frotter sur la face orange : effacer' : 'Glisser sur la face orange : dessiner';
    const s = totalSize(st.doc.volumes);
    total.textContent = st.doc.volumes.length ? `Total : ${cmStr(s.w)} × ${cmStr(s.d)} × ${cmStr(s.h)} cm` : 'Aucun volume';
    if (document.activeElement !== nameTop) nameTop.value = st.doc.name;
    catTop.value = st.doc.cat;
    undo.disabled = !st.canUndo; redo.disabled = !st.canRedo;
  }
  st.subscribe(() => renderAll());
  // Une image collée finit d'être décodée (création rouverte) : on repeint ses faces.
  const offImg = onDessinImage(() => { if (el.isConnected) view.sync(); });

  async function save() {
    if (!st.doc.volumes.length) return;
    await saveCreation(ctx, { ...st.doc, team: st.doc.team || ctx.store.doc.team.name });
    toast(editing ? `« ${st.doc.name} » mis à jour.` : `« ${st.doc.name} » ajouté à Mes créations.`);
    cleanup(); opts.done(st.doc.id);
  }

  // ---------- Clavier ----------
  const onKey = (e: KeyboardEvent) => {
    if (!el.isConnected) return;
    const t = e.target as HTMLElement;
    if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); st.undo(); }
    else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); st.redo(); }
    else if (pen.on && e.key === 'Escape') stopPen();
    else if (pen.on && (e.key === 'Delete' || e.key === 'Backspace')) e.preventDefault(); // le crayon ne supprime pas le volume
    else if (ctrl && k === 'd') { e.preventDefault(); duplicate(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); }
    else if (e.key === 'Escape') { sel = null; renderAll(); }
    else if (e.key.startsWith('Arrow') && vol()) {
      e.preventDefault();
      const s = e.shiftKey ? 0.1 : 0.01;
      edit(v => { if (e.key === 'ArrowLeft') v.x -= s; if (e.key === 'ArrowRight') v.x += s; if (e.key === 'ArrowUp') v.y -= s; if (e.key === 'ArrowDown') v.y += s; v.x = r3(v.x); v.y = r3(v.y); });
    }
  };
  window.addEventListener('keydown', onKey);
  const cleanup = () => { window.removeEventListener('keydown', onKey); offImg(); view.dispose(); };

  renderAll();
  requestAnimationFrame(() => view.frame());
  offerTour('atelier');
  return el;
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const CANT_DRAW = 'Le crayon et les images marchent sur la boîte, la boîte arrondie, le plan, le cylindre, le tube, la porte, les tiroirs et l’étagère.';
/** « Table » → « Table (copie) », « Table (copie) » → « Table (copie 2) »… (40 caractères maximum). */
function copyName(name: string) {
  const m = /^(.*?) \(copie(?: (\d+))?\)$/.exec(name);
  const base = m ? m[1] : name, n = m ? +(m[2] ?? 1) + 1 : 1;
  const suffix = n === 1 ? ' (copie)' : ` (copie ${n})`;
  return base.slice(0, 40 - suffix.length) + suffix;
}
const norm360 = (a: number) => ((Math.round(a * 10) / 10) % 360 + 360) % 360;
type Align = 'centre' | 'centreX' | 'centreY' | 'dessus' | 'sol' | 'bas' | 'gauche' | 'droite' | 'devant' | 'derriere';
/** Encombrement réel d'un volume (rotation comprise), dans le repère 3D. */
const bbox = (v: Volume) => new THREE.Box3().setFromObject(volumeMesh(v));

/** Vue 3D de l'atelier : plateau quadrillé (25 cm, 1 m marqué), volumes, sélection, glisser au sol. */
class AtelierView {
  readonly el = h('div', { class: 'vp-3d' });
  private renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.02, 100);
  private controls: OrbitControls;
  private group = new THREE.Group();
  private selBox = new THREE.Group();
  private raf = 0;
  private dirty = true;
  private ray = new THREE.Raycaster();
  private ro: ResizeObserver;
  /** Pas d'aimantation pour glisser les volumes (m). */
  step = 0.05;
  /** Crayon actif : glisser sur la face choisie dessine au lieu de déplacer le volume. */
  private penHooks: PenHooks | null = null;
  set pen(p: PenHooks | null) {
    if (!!p === !!this.penHooks) { this.penHooks = p; return; }
    this.penHooks = p;
    // Avec le crayon, on peut passer sous le meuble pour dessiner sur une face du dessous.
    this.controls.maxPolarAngle = p ? Math.PI - 0.01 : Math.PI * 0.495;
    this.controls.update(); this.dirty = true;
  }
  get pen() { return this.penHooks; }
  /** Objet 3D du volume choisi (repère centré sur son encombrement). */
  private selObject() {
    const id = this.selected();
    return this.group.children.find(o => o.userData.volume === id);
  }
  /** Surface décorable d'un volume (repère centré sur son encombrement). */
  surfaceOf(v: Volume, face: Face): Surface { const { bw, bh, bd } = volumeBox(v); return surface(v, face, bw, bh, bd); }
  /** Place la caméra bien en face d'une face du volume choisi (pour le tour : face au devant). */
  lookAtFace(face: Face) {
    const v = this.st.doc.volumes.find(x => x.id === this.selected()), obj = this.selObject();
    if (!v || !obj) return;
    obj.updateMatrixWorld(true);
    const f = this.surfaceOf(v, face);
    const c = obj.localToWorld(f.c.clone()), n = f.n.clone().transformDirection(obj.matrixWorld);
    const fw = f.kind === 'tour' && !f.lying ? 2 * f.r : f.w, fh = f.kind === 'tour' && f.lying ? 2 * f.r : f.h;
    const fit = Math.max(fh, fw / Math.max(this.camera.aspect, 0.3)) * 1.35 / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    const dist = Math.max(fit, 0.5);
    // Une face du dessus ou du dessous : léger décalage vers l'avant, pour que le haut de l'écran soit l'arrière (ou l'avant).
    const nudge = Math.abs(n.y) > 0.99 ? new THREE.Vector3(0, 0, 0.002 * dist) : new THREE.Vector3();
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(n, dist).add(nudge);
    this.controls.update(); this.dirty = true;
  }

  constructor(private st: Store<Creation>, private selected: () => string | null, private select: (id: string | null) => void) {
    const r = this.renderer;
    r.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.el.appendChild(r.domElement);
    this.scene.background = new THREE.Color('#EFEEEA');
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xe6dfd3, 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(3, 6, 4); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    // Plateau
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ color: '#F7F6F3', roughness: 1 }));
    plate.rotation.x = -Math.PI / 2; plate.position.set(1, -0.001, 1); plate.receiveShadow = true;
    const lines = (step: number, color: string) => {
      const pts: THREE.Vector3[] = [];
      for (let i = -2; i <= 4 + 1e-6; i += step) { pts.push(new THREE.Vector3(i, 0, -2), new THREE.Vector3(i, 0, 4), new THREE.Vector3(-2, 0, i), new THREE.Vector3(4, 0, i)); }
      return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color }));
    };
    const axes = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(1, 0.002, 0), new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(0, 0.002, 1)]),
      new THREE.LineBasicMaterial({ color: '#BF4E36' }));
    this.scene.add(plate, lines(0.25, '#E6E4DF'), lines(1, '#D2CFC8'), axes, this.group, this.selBox);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('change', () => { this.dirty = true; });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.el);
    this.bind();
    const loop = () => { this.raf = requestAnimationFrame(loop); if (this.controls.update()) this.dirty = true; if (this.dirty) { this.renderer.render(this.scene, this.camera); this.dirty = false; } };
    this.raf = requestAnimationFrame(loop);
  }
  private resize() {
    const w = this.el.clientWidth, hh = this.el.clientHeight; if (!w || !hh) return;
    this.renderer.setSize(w, hh, false); this.camera.aspect = w / hh; this.camera.updateProjectionMatrix(); this.dirty = true;
  }
  zoom(f: number) {
    const off = this.camera.position.clone().sub(this.controls.target).multiplyScalar(f);
    if (off.length() < 0.1 || off.length() > 30) return;
    this.camera.position.copy(this.controls.target).add(off); this.dirty = true;
  }
  frame() {
    this.resize();
    const s = totalSize(this.st.doc.volumes), r = Math.max(s.w, s.d, s.h, 0.3);
    const c = new THREE.Vector3(s.w / 2, s.h / 3, s.d / 2);
    this.controls.target.copy(c);
    this.camera.position.copy(c).add(new THREE.Vector3(0.9, 0.75, 1.3).normalize().multiplyScalar(r * 2.4));
    this.controls.update(); this.dirty = true;
  }
  sync() {
    this.group.clear();
    const g = buildVolumes(this.st.doc.volumes, true);
    if (g.children.length) this.group.add(...g.children);
    this.selBox.clear();
    const v = this.st.doc.volumes.find(x => x.id === this.selected());
    const obj = this.selObject();
    if (v && obj && this.penHooks) {
      // Crayon : la face choisie est entourée en orange (le tour : ses deux bords).
      const f = this.surfaceOf(v, this.penHooks.pen.face);
      for (const pts of outline(f)) {
        const loop = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#BF4E36', depthTest: false, transparent: true }));
        loop.renderOrder = 10; loop.raycast = () => {};
        obj.add(loop);
      }
      // Image collée choisie : cadre pointillé (sur une face plane ou un bout rond).
      const im = this.penHooks.pen.imgSel ? v.dessins?.[this.penHooks.pen.face]?.find(d => d.k === 'image' && d.id === this.penHooks!.pen.imgSel) : null;
      if (im?.k === 'image') obj.add(imageFrame(f, im));
    } else if (v && !v.hidden) {
      const mesh = this.group.children.find(m => m.userData.volume === v.id) as THREE.Mesh | undefined;
      if (mesh) {
        const { bw, bd, bh } = volumeBox(v);
        const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(bw + 0.01, bh + 0.01, bd + 0.01)), new THREE.LineBasicMaterial({ color: '#BF4E36', depthTest: false, transparent: true }));
        box.position.copy(mesh.position); box.rotation.copy(mesh.rotation); box.renderOrder = 10;
        const foot = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), new THREE.MeshBasicMaterial({ color: '#BF4E36', transparent: true, opacity: 0.12, depthWrite: false }));
        foot.rotation.x = -Math.PI / 2; foot.position.set(mesh.position.x, 0.003, mesh.position.z);
        this.selBox.add(box, foot);
      }
    }
    this.dirty = true;
  }
  private bind() {
    const cv = this.renderer.domElement;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); }); // molette : déplacer, sans défilement automatique
    let drag: { id: string; plane: THREE.Plane; start: THREE.Vector3; x: number; y: number } | null = null;
    let down: { x: number; y: number } | null = null;
    const rayAt = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      this.camera.updateMatrixWorld(); // la vue vient peut-être de se placer face à une face, sans image affichée depuis
      this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      return this.ray;
    };
    // Crayon : trait en cours (volume, face, surface dans le volume).
    let stroke: { id: string; face: Face; f: Surface; obj: THREE.Object3D; last: [number, number]; min: number } | null = null;
    // Image collée qu'on déplace : point de départ et position de départ.
    let imgDrag: { id: string; face: Face; img: string; f: Surface; obj: THREE.Object3D; start: [number, number]; x: number; y: number; moved: boolean } | null = null;
    /** Point de la surface (m, depuis son centre, à plat) sous le pointeur, ou null si le rayon passe à côté ou par derrière. */
    const facePoint = (e: PointerEvent, obj: THREE.Object3D, f: Surface, strict: boolean): [number, number] | null => {
      obj.updateMatrixWorld(true);
      const at = surfacePoint(rayAt(e).ray.clone().applyMatrix4(obj.matrixWorld.clone().invert()), f, strict);
      return at && [r3(at[0]), r3(at[1])];
    };
    /** Clic avec le crayon : dessiner, écrire, ou choisir une face. Renvoie vrai si le clic est pris. */
    const penDown = (e: PointerEvent, P: PenHooks) => {
      const v = this.st.doc.volumes.find(x => x.id === this.selected()), obj = this.selObject();
      if (v && obj) {
        const face = P.pen.face, f = this.surfaceOf(v, face);
        const at = facePoint(e, obj, f, true);
        if (at) {
          if (P.pen.tool === 'texte') { P.placeText(at[0], at[1]); return true; }
          if (P.pen.tool === 'image') {
            // Sur une image déjà collée : la choisir et la déplacer ; ailleurs : coller l'image choisie.
            const hitImg = imageAt(v.dessins?.[face] ?? [], at, f);
            const id = hitImg?.id ?? P.placeImage(at[0], at[1], f);
            if (!id) return true;
            if (hitImg) P.selectImage(id);
            const d = this.st.doc.volumes.find(q => q.id === v.id)?.dessins?.[face]?.find(q => q.k === 'image' && q.id === id);
            if (d?.k === 'image') { this.st.begin(); imgDrag = { id: v.id, face, img: id, f, obj: this.selObject()!, start: at, x: d.x, y: d.y, moved: false }; }
            return true;
          }
          const { tool, color, size } = P.pen;
          this.st.begin();
          this.st.live(doc => { const x = doc.volumes.find(q => q.id === v.id)!; ((x.dessins ??= {})[face] ??= []).push({ k: 'trait', outil: tool, c: color, e: size, p: [...at] }); });
          stroke = { id: v.id, face, f, obj, last: at, min: Math.max(0.002, size * 0.25) };
          return true;
        }
      }
      // Ailleurs sur un volume : choisir la face touchée (sur ce volume ou un autre).
      const hit = rayAt(e).intersectObjects(this.group.children, true).find(h => h.object.userData.volume);
      if (!hit) return false;
      const id = hit.object.userData.volume as string, top = this.group.children.find(o => o.userData.volume === id), hv = this.st.doc.volumes.find(x => x.id === id);
      if (!top || !hv) return false;
      const { bw, bh, bd } = volumeBox(hv);
      P.pick(id, faceAt(hv, top.worldToLocal(hit.point.clone()), bw, bh, bd));
      return true;
    };
    this.el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      down = { x: e.clientX, y: e.clientY };
      if (this.penHooks) {
        if (penDown(e, this.penHooks)) { down = null; this.controls.enabled = false; cv.setPointerCapture(e.pointerId); }
        return;
      }
      const hit = rayAt(e).intersectObjects(this.group.children, true)[0];
      if (!hit) return;
      const id = hit.object.userData.volume as string;
      this.select(id);
      const v = this.st.doc.volumes.find(x => x.id === id)!;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -v.z);
      const p = this.ray.ray.intersectPlane(plane, new THREE.Vector3()); if (!p) return;
      drag = { id, plane, start: p, x: v.x, y: v.y };
      this.controls.enabled = false; this.st.begin(); cv.setPointerCapture(e.pointerId);
    }, { capture: true });
    this.el.addEventListener('pointermove', e => {
      if (imgDrag) {
        const g = imgDrag, at = facePoint(e, g.obj, g.f, false);
        if (!at) return;
        const dx = at[0] - g.start[0], dy = at[1] - g.start[1];
        if (!g.moved && Math.hypot(dx, dy) < 0.004) return;
        g.moved = true;
        this.st.live(doc => { const d = doc.volumes.find(q => q.id === g.id)?.dessins?.[g.face]?.find(q => q.k === 'image' && q.id === g.img); if (d?.k === 'image') { d.x = r3(g.x + dx); d.y = r3(g.y + dy); } });
        return;
      }
      if (stroke) {
        const s = stroke, at = facePoint(e, s.obj, s.f, false);
        if (!at || Math.hypot(at[0] - s.last[0], at[1] - s.last[1]) < s.min) return;
        // Le trait passe la couture du tour (derrière) : on ne relie pas les deux bouts.
        if (s.f.kind === 'tour' && (Math.abs(at[0] - s.last[0]) > s.f.w / 2 || Math.abs(at[1] - s.last[1]) > s.f.h / 2)) return;
        s.last = at;
        this.st.live(doc => { const l = doc.volumes.find(q => q.id === s.id)?.dessins?.[s.face]; const d = l?.[l.length - 1]; if (d?.k === 'trait') d.p.push(...at); });
        return;
      }
      if (!drag) return;
      const p = rayAt(e).ray.intersectPlane(drag.plane, new THREE.Vector3()); if (!p) return;
      const step = e.shiftKey ? 0.01 : this.step, d = drag;
      const nx = Math.round((d.x + p.x - d.start.x) / step) * step, ny = Math.round((d.y + p.z - d.start.z) / step) * step;
      this.st.live(doc => { const v = doc.volumes.find(x => x.id === d.id); if (v) { v.x = r3(nx); v.y = r3(ny); } });
    });
    const up = (e: PointerEvent) => {
      if (stroke) { this.st.end(); stroke = null; }
      else if (imgDrag) { this.st.end(); imgDrag = null; }
      else if (drag) { this.st.end(); drag = null; }
      else if (down && !this.penHooks && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.select(null);
      down = null; this.controls.enabled = true;
    };
    this.el.addEventListener('pointerup', up);
    this.el.addEventListener('pointercancel', up);
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect(); this.controls.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}

/** Image collée sous un point de la surface (la dernière collée est au-dessus). Le tour se referme sur lui-même. */
function imageAt(items: Dessin[], at: [number, number], f: Surface): ImageItem | null {
  const shifts = f.kind === 'tour' ? (f.lying ? [[0, 0], [0, f.h], [0, -f.h]] : [[0, 0], [f.w, 0], [-f.w, 0]]) : [[0, 0]];
  for (let i = items.length - 1; i >= 0; i--) {
    const d = items[i];
    if (d.k !== 'image') continue;
    const a = THREE.MathUtils.degToRad(d.rot ?? 0);
    for (const [sx, sy] of shifts) {
      const px = at[0] + sx - d.x, py = at[1] + sy - d.y;
      // Rotation inverse (l'image est tournée dans le sens horaire).
      const lx = px * Math.cos(a) - py * Math.sin(a), ly = px * Math.sin(a) + py * Math.cos(a);
      if (Math.abs(lx) <= d.w / 2 && Math.abs(ly) <= d.h / 2) return d;
    }
  }
  return null;
}
/** Cadre pointillé autour de l'image collée choisie (sur le tour : suit l'arrondi). */
function imageFrame(f: Surface, d: ImageItem): THREE.Object3D {
  const a = THREE.MathUtils.degToRad(d.rot ?? 0), pts: THREE.Vector3[] = [];
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const toFlat = (cx: number, cy: number): [number, number] => {
    const x = cx * d.w / 2, y = cy * d.h / 2;
    return [d.x + x * Math.cos(a) + y * Math.sin(a), d.y - x * Math.sin(a) + y * Math.cos(a)];
  };
  for (let k = 0; k < 4; k++) {
    const [x0, y0] = corners[k], [x1, y1] = corners[(k + 1) % 4];
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      let [fx, fy] = toFlat(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      // Le cadre s'arrête au bord de la face (une image plus grande est coupée).
      if (f.kind !== 'tour' || f.lying) fx = THREE.MathUtils.clamp(fx, -f.w / 2, f.w / 2);
      if (f.kind !== 'tour' || !f.lying) fy = THREE.MathUtils.clamp(fy, -f.h / 2, f.h / 2);
      if (f.kind === 'tour') {
        const R = f.r * 1.006;
        if (f.lying) { const ang = fy / f.r; pts.push(new THREE.Vector3(fx, R * Math.sin(ang), R * Math.cos(ang))); }
        else { const ang = fx / f.r; pts.push(new THREE.Vector3(R * Math.sin(ang), fy, R * Math.cos(ang))); }
      } else pts.push(f.c.clone().addScaledVector(f.u, fx).addScaledVector(f.v, fy).addScaledVector(f.n, 0.002));
    }
  }
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#2F4FA2', dashSize: 0.015, gapSize: 0.01, depthTest: false, transparent: true }));
  line.computeLineDistances(); line.renderOrder = 11; line.raycast = () => {};
  return line;
}
