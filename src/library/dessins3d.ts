import * as THREE from 'three';
import type { Crayon, Dessin, Face, Police, Volume, VolumeType } from '../model/types';

/* Dessins et textes de l'élève sur les faces des volumes de l'atelier. Chaque face dessinée reçoit un calque
   (un plan collé sur la face) dont la texture est peinte par le programme à partir des traits enregistrés :
   le fichier projet ne garde que des tracés, jamais d'image. Les coordonnées sont en mètres depuis le centre
   de la face, x vers la droite et y vers le haut quand on la regarde de face : si la pièce change de taille,
   le dessin garde sa taille et ce qui dépasse de la face est coupé. */

/** Volumes à faces planes, sur lesquels on peut dessiner. */
export const DESSIN_TYPES: VolumeType[] = ['boite', 'arrondie', 'plan', 'porte', 'tiroirs', 'caisson'];
export const canDraw = (v: Volume) => DESSIN_TYPES.includes(v.type);

export const FACES: { value: Face; label: string }[] = [
  { value: 'devant', label: 'Devant' }, { value: 'derriere', label: 'Derrière' }, { value: 'gauche', label: 'Gauche' },
  { value: 'droite', label: 'Droite' }, { value: 'dessus', label: 'Dessus' }, { value: 'dessous', label: 'Dessous' },
];
export const CRAYONS: { value: Crayon; label: string }[] = [
  { value: 'crayon', label: 'Crayon' }, { value: 'feutre', label: 'Feutre' }, { value: 'marqueur', label: 'Marqueur' },
  { value: 'craie', label: 'Craie' }, { value: 'pinceau', label: 'Pinceau' }, { value: 'gomme', label: 'Gomme' },
];
export const POLICES: { value: Police; label: string; css: string }[] = [
  { value: 'arrondie', label: 'Arrondie', css: 'Nunito, "Segoe UI", Arial, sans-serif' },
  { value: 'classique', label: 'Classique', css: 'Georgia, "Times New Roman", serif' },
  { value: 'manuscrite', label: 'Manuscrite', css: '"Segoe Print", "Comic Sans MS", "Bradley Hand", cursive' },
  { value: 'affiche', label: 'Affiche', css: 'Impact, "Arial Black", "Haettenschweiler", sans-serif' },
  { value: 'machine', label: 'Machine à écrire', css: '"Courier New", Courier, monospace' },
];
export const policeCss = (p: Police) => (POLICES.find(x => x.value === p) ?? POLICES[0]).css;

/** Repère d'une face dans le repère du volume (centré sur son encombrement ; en 3D : x largeur, y hauteur, z vers l'avant).
    u = droite, v = haut, n = normale sortante (u × v = n). */
export function faceFrame(face: Face, bw: number, bh: number, bd: number) {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  switch (face) {
    case 'devant': return { c: V(0, 0, bd / 2), n: V(0, 0, 1), u: V(1, 0, 0), v: V(0, 1, 0), w: bw, h: bh };
    case 'derriere': return { c: V(0, 0, -bd / 2), n: V(0, 0, -1), u: V(-1, 0, 0), v: V(0, 1, 0), w: bw, h: bh };
    case 'droite': return { c: V(bw / 2, 0, 0), n: V(1, 0, 0), u: V(0, 0, -1), v: V(0, 1, 0), w: bd, h: bh };
    case 'gauche': return { c: V(-bw / 2, 0, 0), n: V(-1, 0, 0), u: V(0, 0, 1), v: V(0, 1, 0), w: bd, h: bh };
    case 'dessus': return { c: V(0, bh / 2, 0), n: V(0, 1, 0), u: V(1, 0, 0), v: V(0, 0, -1), w: bw, h: bd };
    case 'dessous': return { c: V(0, -bh / 2, 0), n: V(0, -1, 0), u: V(1, 0, 0), v: V(0, 0, 1), w: bw, h: bd };
  }
}
export type FaceFrame = ReturnType<typeof faceFrame>;

/** Face la plus proche d'un point du volume (repère du volume). */
export function nearestFace(p: THREE.Vector3, bw: number, bh: number, bd: number): Face {
  const c: [Face, number][] = [
    [p.x >= 0 ? 'droite' : 'gauche', bw / 2 - Math.abs(p.x)],
    [p.y >= 0 ? 'dessus' : 'dessous', bh / 2 - Math.abs(p.y)],
    [p.z >= 0 ? 'devant' : 'derriere', bd / 2 - Math.abs(p.z)],
  ];
  return c.sort((a, b) => a[1] - b[1])[0][0];
}

/** Nombre de traits et de textes sur un volume. */
export const dessinCount = (v: Volume) => Object.values(v.dessins ?? {}).reduce((s, l) => s + (l?.length ?? 0), 0);

/* ---------- Peinture d'une face ---------- */

/** Hasard reproductible (le grain de la craie ne change pas à chaque affichage). */
function rand(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Chemin lissé (courbes par les milieux des segments). */
function path(g: CanvasRenderingContext2D, p: number[]) {
  g.beginPath(); g.moveTo(p[0], p[1]);
  if (p.length === 4) { g.lineTo(p[2], p[3]); return; }
  for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  g.lineTo(p[p.length - 2], p[p.length - 1]);
}

function drawTrait(g: CanvasRenderingContext2D, d: Extract<Dessin, { k: 'trait' }>) {
  const p = d.p, e = d.e;
  if (p.length < 2) return;
  g.save();
  g.strokeStyle = g.fillStyle = d.c;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const dot = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  switch (d.outil) {
    case 'gomme':
      g.globalCompositeOperation = 'destination-out';
      g.lineWidth = e * 1.5;
      if (p.length === 2) dot(p[0], p[1], e * 0.75); else { path(g, p); g.stroke(); }
      break;
    case 'crayon': // trait fin de mine, un peu transparent
      g.globalAlpha = 0.85; g.lineWidth = e * 0.5;
      if (p.length === 2) dot(p[0], p[1], e * 0.25); else { path(g, p); g.stroke(); }
      break;
    case 'feutre':
      g.lineWidth = e;
      if (p.length === 2) dot(p[0], p[1], e / 2); else { path(g, p); g.stroke(); }
      break;
    case 'marqueur': // large et translucide, bout biseauté
      g.globalAlpha = 0.6; g.lineCap = 'square'; g.lineWidth = e * 1.8;
      if (p.length === 2) { g.fillRect(p[0] - e * 0.9, p[1] - e * 0.9, e * 1.8, e * 1.8); break; }
      path(g, p); g.stroke();
      break;
    case 'craie': { // trait poudreux : un voile et des grains autour du tracé
      const r = rand(p.length + Math.round((p[0] + p[1]) * 1000));
      g.globalAlpha = 0.35; g.lineWidth = e * 0.9;
      if (p.length > 2) { path(g, p); g.stroke(); }
      g.globalAlpha = 0.8;
      const grain = Math.max(e * 0.09, 0.0006);
      for (let i = 0; i < Math.max(p.length - 2, 1); i += 2) {
        const x0 = p[i], y0 = p[i + 1], x1 = p[i + 2] ?? x0, y1 = p[i + 3] ?? y0;
        const n = Math.max(4, Math.round((Math.hypot(x1 - x0, y1 - y0) / e + 1) * 22));
        for (let k = 0; k < n; k++) {
          const t = r(), a = r() * Math.PI * 2, rr = Math.sqrt(r()) * e * 0.55;
          g.fillRect(x0 + (x1 - x0) * t + Math.cos(a) * rr, y0 + (y1 - y0) * t + Math.sin(a) * rr, grain, grain);
        }
      }
      break;
    }
    case 'pinceau': { // trait plein qui s'affine aux deux bouts
      if (p.length === 2) { dot(p[0], p[1], e * 0.6); break; }
      let total = 0;
      for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      const ramp = Math.min(total / 2, e * 4);
      let run = 0;
      for (let i = 2; i < p.length; i += 2) {
        run += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
        const taper = Math.min(1, run / ramp, (total - run) / ramp + 0.15);
        g.lineWidth = e * (0.25 + 1.05 * Math.max(taper, 0));
        g.beginPath(); g.moveTo(p[i - 2], p[i - 1]); g.lineTo(p[i], p[i + 1]); g.stroke();
      }
      break;
    }
  }
  g.restore();
}

function drawTexte(g: CanvasRenderingContext2D, d: Extract<Dessin, { k: 'texte' }>) {
  g.save();
  g.translate(d.x, d.y); g.scale(1, -1); // le canevas a y vers le haut : on remet le texte à l'endroit
  g.fillStyle = d.c; g.textAlign = 'center'; g.textBaseline = 'middle';
  // La police est réglée à 100 px puis réduite : les navigateurs arrondissent les très petites tailles.
  const k = d.e / 100;
  g.scale(k, k);
  g.font = `${d.gras ? 800 : 600} 100px ${policeCss(d.police)}`;
  g.fillText(d.t, 0, 0);
  g.restore();
}

/** Peint les dessins d'une face (w × h m) sur un canevas. */
export function paintFace(items: Dessin[], w: number, h: number): HTMLCanvasElement {
  const k = Math.min(2048, 1024 / Math.max(w, h, 0.01)); // pixels par mètre (1024 px au plus de côté)
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w * k)); c.height = Math.max(2, Math.round(h * k));
  const g = c.getContext('2d')!;
  g.setTransform(k, 0, 0, -k, c.width / 2, c.height / 2);
  for (const d of items) if (d.k === 'trait') drawTrait(g, d); else drawTexte(g, d);
  return c;
}

/* ---------- Calques en 3D ---------- */

/** Matériaux des calques déjà peints (un trait de plus ne repeint que la face concernée). */
const cache = new Map<string, THREE.MeshStandardMaterial>();
const CACHE_MAX = 60;
function faceMaterial(items: Dessin[], w: number, h: number) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${JSON.stringify(items)}`;
  let m = cache.get(key);
  if (m) { cache.delete(key); cache.set(key, m); return m; }
  const tex = new THREE.CanvasTexture(paintFace(items, w, h));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.8,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.userData.atelier = true; // la bibliothèque garde ce matériau tel quel
  cache.set(key, m);
  while (cache.size > CACHE_MAX) {
    const [k0, old] = cache.entries().next().value!;
    cache.delete(k0); old.map?.dispose(); old.dispose(); // la texture est renvoyée à la carte graphique si elle resert
  }
  return m;
}

/** Ajoute au volume (repère centré sur son encombrement) un calque par face dessinée. */
export function addDessins(obj: THREE.Object3D, v: Volume, bw: number, bh: number, bd: number) {
  if (!v.dessins || !canDraw(v)) return;
  for (const { value: face } of FACES) {
    const items = v.dessins[face];
    if (!items?.length) continue;
    const f = faceFrame(face, bw, bh, bd);
    if (f.w < 0.005 || f.h < 0.005) continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), faceMaterial(items, f.w, f.h));
    // Position et rotation (pas de matrice figée : les calculs d'encombrement les relisent avec celles du volume).
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.u, f.v, f.n));
    mesh.position.copy(f.c);
    mesh.renderOrder = 3; // après le verre et le plexiglas
    mesh.userData.volume = v.id; mesh.userData.dessin = true;
    obj.add(mesh);
  }
}
