import type * as THREE from 'three';
import type { Ctx } from './state';
import { h, icon } from '../ui/dom';
import { alert, button, segmented, toast } from '../ui/components';
import { MAX_MM, MIN_MM, PRINT_SCALES, type PrintModel, type PrintScale, printModel, toObj, toStl } from '../export/print3d';
import { bestScale } from '../export/sheet';
import { niveaux } from '../model/levels';
import { saveBlob } from './files';

/* Fenêtre « Imprimer en 3D » (atelier et bibliothèque) : échelle, format, taille imprimée, alertes, téléchargement.
   Par défaut, l'échelle du plan A3 : le meuble imprimé va dans la maquette carton. */

export interface Print3dSource {
  name: string;
  /** Objet 3D du meuble, en mètres (non modifié). */
  object: THREE.Object3D;
  /** Nom d'un volume de l'atelier (alerte « trop fin »). */
  names?: (volumeId: string) => string | undefined;
}

let lastScale: PrintScale | null = null, lastFormat: 'stl' | 'obj' = 'stl';
const mm = (x: number) => (x < 10 ? x.toFixed(1) : String(Math.round(x))).replace('.', ',');
const fileBase = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meuble';

/** Échelle du plan A3 de la boutique (celle qui fait tenir le plan sur la feuille). */
function planScale(ctx: Ctx): PrintScale {
  const rdc = niveaux(ctx.store.doc).rdc;
  return rdc?.floor ? bestScale(rdc, true) : 30;
}

export function openPrint3d(ctx: Ctx, src: Print3dSource) {
  const plan = planScale(ctx);
  let scale: PrintScale = lastScale ?? plan, format = lastFormat;
  let model: PrintModel = printModel(src.object, scale, src.names);
  const info = h('div', { class: 'p3-info', 'data-testid': 'print3d-size' }), alerts = h('div', { class: 'p3-alerts' });
  const scaleSeg = segmented(PRINT_SCALES.map(s => ({ value: s.k as PrintScale, label: `${s.ratio}${s.k === plan ? ' · plan A3' : ''}` })), () => scale, s => { scale = s; render(); });
  const formatSeg = segmented([{ value: 'stl' as const, label: 'STL' }, { value: 'obj' as const, label: 'OBJ' }], () => format, f => { format = f; render(); });
  const dl = h('button', { class: 'btn btn-primary', type: 'button', 'data-testid': 'print3d-download', onclick: () => void download() }, icon('download'), 'Télécharger');

  function render() {
    model = printModel(src.object, scale, src.names);
    scaleSeg.refresh(); formatSeg.refresh();
    const s = model.size, r = PRINT_SCALES.find(x => x.k === scale)!;
    info.replaceChildren(h('div', null, 'Taille imprimée : ', h('b', null, `${mm(s.x)} × ${mm(s.y)} × ${mm(s.z)} mm`), ' (longueur × profondeur × hauteur)'),
      h('div', { class: 'p-help' }, `${r.label} (${r.ratio})${scale === plan ? ' : même échelle que le plan A3, le meuble va dans la maquette carton.' : '.'}`));
    const list: HTMLElement[] = [];
    if (!model.triangles) list.push(alert('warning', 'Rien à imprimer', 'Ce meuble ne contient aucune forme.'));
    if (model.thinCount) list.push(alert('warning', 'Parties trop fines', (model.thin.length ? `${model.thin.join(', ')} : ` : '')
      + `moins de ${mm(MIN_MM)} mm d’épaisseur à cette échelle, elles risquent de ne pas s’imprimer. Choisis une plus grande échelle, ou épaissis-les dans l’atelier.`));
    if (Math.max(s.x, s.y, s.z) > MAX_MM) list.push(alert('warning', 'Meuble très grand', `Plus de ${MAX_MM / 10} cm : il risque de ne pas tenir sur le plateau de l’imprimante. Choisis une plus petite échelle.`));
    alerts.replaceChildren(...list);
    dl.disabled = !model.triangles;
  }

  async function download() {
    const r = PRINT_SCALES.find(x => x.k === scale)!;
    const name = `${fileBase(src.name)}_${r.ratio.replace(':', '-')}.${format}`;
    const blob = format === 'stl' ? toStl(model, src.name) : toObj(model, src.name);
    const type: { description: string; accept: Record<string, string[]> } = format === 'stl' ? { description: 'Fichier STL (impression 3D)', accept: { 'model/stl': ['.stl'] } } : { description: 'Fichier OBJ', accept: { 'text/plain': ['.obj'] } };
    try {
      const saved = await saveBlob(name, blob, type);
      if (!saved) return;
      lastScale = scale; lastFormat = format;
      close();
      toast(`« ${saved} » enregistré : ouvre-le dans le logiciel de ton imprimante 3D.`);
    } catch (e) { toast('Enregistrement impossible : ' + (e as Error).message, undefined, 'warning'); }
  }

  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const close = () => { veil.remove(); document.removeEventListener('keydown', onKey, true); };
  const veil = h('div', { class: 'modal-veil', onclick: (e: MouseEvent) => { if (e.target === veil) close(); } },
    h('div', { class: 'modal p3', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Imprimer en 3D', 'data-testid': 'print3d' },
      h('h2', null, `Imprimer en 3D « ${src.name} »`),
      h('div', { class: 'p-sec' }, h('div', { class: 'p-sec-t' }, 'Échelle'), scaleSeg.el),
      h('div', { class: 'p-sec' }, h('div', { class: 'p-sec-t' }, 'Format du fichier'), formatSeg.el,
        h('p', { class: 'p-help' }, 'STL : le format de la plupart des imprimantes (Cura, PrusaSlicer, Bambu Studio…). OBJ : pour Tinkercad ou un autre logiciel 3D.')),
      info, alerts,
      h('p', { class: 'p-help' }, 'Le fichier ne garde que la forme, en millimètres : ni couleur, ni matière, ni dessin, ni image collée.'),
      h('div', { class: 'modal-btns' }, button('Annuler', null, 'btn-ghost', close), dl)));
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(veil);
  render();
  dl.focus();
}
