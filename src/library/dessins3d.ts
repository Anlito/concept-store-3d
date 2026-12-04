import * as THREE from 'three';
import type { Crayon, Dessin, Face, Police, Volume, VolumeType } from '../model/types';

/* Dessins, textes et images de l'élève sur les faces des volumes de l'atelier. Chaque face décorée reçoit un calque
   (un plan, un disque ou une bande collé sur la face) dont la texture est peinte par le programme à partir des traits
   enregistrés. Les coordonnées sont en mètres depuis le centre de la face, x vers la droite et y vers le haut quand
   on la regarde de face : si la pièce change de taille, le dessin garde sa taille et ce qui dépasse est coupé.
   Le tour d'un cylindre (ou d'un tube) est déroulé comme une étiquette : son milieu est devant ; debout, x fait le
   tour (vers la droite) et y monte ; couché, x suit la longueur et y fait le tour (vers le haut). */

/** Volumes sur lesquels on peut dessiner : faces planes, cylindre (dessus, dessous et tour) et tube (tour). */
export const DESSIN_TYPES: VolumeType[] = ['boite', 'arrondie', 'plan', 'porte', 'tiroirs', 'caisson', 'cylindre', 'tube'];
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
const TOUR = { value: 'tour' as Face, label: 'Tour' };
const label = (f: Face) => f === 'tour' ? TOUR : FACES.find(x => x.value === f)!;
/** Faces décorables d'un volume. Cylindre couché : ses bouts ronds sont à gauche et à droite. */
export function facesOf(v: Volume): { value: Face; label: string }[] {
  if (v.type === 'cylindre') return (v.turned ? ['tour', 'gauche', 'droite'] : ['tour', 'dessus', 'dessous']).map(f => label(f as Face));
  if (v.type === 'tube') return [TOUR];
  return FACES;
}
/** Le cylindre se couche ou se relève : ses bouts ronds changent de nom (le dessus devient la gauche). */
export function turnDessins(v: Volume) {
  if (v.type !== 'cylindre' || !v.dessins) return;
  const d = v.dessins, m: [Face, Face][] = [['dessus', 'gauche'], ['dessous', 'droite']];
  for (const [a, b] of m) { const x = d[a], y = d[b]; delete d[a]; delete d[b]; if (y) d[a] = y; if (x) d[b] = x; }
}

/** Nombre de côtés des cylindres, toujours pair : le tour déroulé a alors un sommet juste derrière (sa couture). */
export const seg = (diam: number) => 2 * Math.max(8, Math.min(24, Math.round(diam * 60)));
/** Côtés du tour d'un tube (son profil est un arc découpé deux fois plus fin). */
const segOf = (v: Volume) => v.type === 'tube' ? 2 * seg(v.w) : seg(v.w);

/** Repère d'une face plane dans le repère du volume (centré sur son encombrement ; en 3D : x largeur, y hauteur, z vers l'avant).
    u = droite, v = haut, n = normale sortante (u × v = n). */
export function faceFrame(face: Face, bw: number, bh: number, bd: number) {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  switch (face) {
    case 'devant': case 'tour': return { c: V(0, 0, bd / 2), n: V(0, 0, 1), u: V(1, 0, 0), v: V(0, 1, 0), w: bw, h: bh };
    case 'derriere': return { c: V(0, 0, -bd / 2), n: V(0, 0, -1), u: V(-1, 0, 0), v: V(0, 1, 0), w: bw, h: bh };
    case 'droite': return { c: V(bw / 2, 0, 0), n: V(1, 0, 0), u: V(0, 0, -1), v: V(0, 1, 0), w: bd, h: bh };
    case 'gauche': return { c: V(-bw / 2, 0, 0), n: V(-1, 0, 0), u: V(0, 0, 1), v: V(0, 1, 0), w: bd, h: bh };
    case 'dessus': return { c: V(0, bh / 2, 0), n: V(0, 1, 0), u: V(1, 0, 0), v: V(0, 0, -1), w: bw, h: bd };
    case 'dessous': return { c: V(0, -bh / 2, 0), n: V(0, -1, 0), u: V(1, 0, 0), v: V(0, 0, 1), w: bw, h: bd };
  }
}

/** Surface décorée : face plane, bout rond (disque) ou tour déroulé. c, n, u, v : centre et axes vus de face
    (pour le tour : le point du devant). w × h : taille de la surface à plat (m). */
export interface Surface {
  kind: 'plan' | 'disque' | 'tour';
  c: THREE.Vector3; n: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; w: number; h: number;
  /** Tour : rayon, longueur, couché, nombre de côtés. */
  r: number; len: number; lying: boolean; n0: number;
}
export function surface(v: Volume, face: Face, bw: number, bh: number, bd: number): Surface {
  const round = v.type === 'cylindre' || v.type === 'tube';
  const f = faceFrame(face, bw, bh, bd), r = v.w / 2, base = { r, len: v.h, lying: !!v.turned, n0: segOf(v) };
  if (!round) return { kind: 'plan', ...f, ...base };
  if (face !== 'tour') return { kind: 'disque', ...f, ...base, w: v.w, h: v.w };
  const C = Math.PI * v.w;
  return { kind: 'tour', ...f, ...base, c: new THREE.Vector3(0, 0, r), w: v.turned ? v.h : C, h: v.turned ? C : v.h };
}

/** Face la plus proche d'un point du volume (repère du volume). */
export function nearestFace(p: THREE.Vector3, bw: number, bh: number, bd: number): Face {
  const c: [Face, number][] = [
    [p.x >= 0 ? 'droite' : 'gauche', bw / 2 - Math.abs(p.x)],
    [p.y >= 0 ? 'dessus' : 'dessous', bh / 2 - Math.abs(p.y)],
    [p.z >= 0 ? 'devant' : 'derriere', bd / 2 - Math.abs(p.z)],
  ];
  return c.sort((a, b) => a[1] - b[1])[0][0];
}
/** Face touchée en un point du volume : pour un cylindre, un bout rond ou le tour. */
export function faceAt(v: Volume, p: THREE.Vector3, bw: number, bh: number, bd: number): Face {
  if (v.type === 'tube') return 'tour';
  if (v.type !== 'cylindre') return nearestFace(p, bw, bh, bd);
  if (v.turned) return Math.abs(p.x) >= bw / 2 - 0.004 ? (p.x > 0 ? 'droite' : 'gauche') : 'tour';
  return Math.abs(p.y) >= bh / 2 - 0.004 ? (p.y > 0 ? 'dessus' : 'dessous') : 'tour';
}

/** Point de la surface (m, depuis son centre, à plat) touché par un rayon (repère du volume), ou null.
    `strict` : seulement de face et dans la surface ; sinon (trait en cours) le plan ou le cylindre prolongés. */
export function surfacePoint(ray: THREE.Ray, s: Surface, strict: boolean): [number, number] | null {
  if (s.kind !== 'tour') {
    if (strict && ray.direction.dot(s.n) >= 0) return null;
    const p = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(s.n, s.c), new THREE.Vector3());
    if (!p) return null;
    p.sub(s.c);
    const x = p.dot(s.u), y = p.dot(s.v);
    if (strict && (s.kind === 'disque' ? Math.hypot(x, y) > s.w / 2 + 0.005 : Math.abs(x) > s.w / 2 + 0.005 || Math.abs(y) > s.h / 2 + 0.005)) return null;
    return [x, y];
  }
  // Cylindre d'axe y (debout) ou x (couché) : a = coordonnée « de côté » du tour, z vers l'avant.
  const o = ray.origin, d = ray.direction;
  const [oa, da, ox, dx] = s.lying ? [o.y, d.y, o.x, d.x] : [o.x, d.x, o.y, d.y];
  const A = da * da + d.z * d.z, B = 2 * (oa * da + o.z * d.z), C = oa * oa + o.z * o.z - s.r * s.r;
  const disc = B * B - 4 * A * C;
  if (A < 1e-9 || disc < 0 || (strict && C <= 0)) return null;
  const t = C > 0 ? (-B - Math.sqrt(disc)) / (2 * A) : (-B + Math.sqrt(disc)) / (2 * A);
  if (t < 0) return null;
  const along = ox + t * dx;
  if (strict && Math.abs(along) > s.len / 2 + 0.005) return null;
  const round = Math.atan2(oa + t * da, o.z + t * d.z) * s.r;
  return s.lying ? [along, round] : [round, along];
}

/** Contour orange de la surface choisie (une ou deux boucles, repère du volume). */
export function outline(s: Surface): THREE.Vector3[][] {
  const N = 64;
  if (s.kind === 'plan') {
    const corner = (a: number, b: number) => s.c.clone().addScaledVector(s.u, a * s.w / 2).addScaledVector(s.v, b * s.h / 2);
    return [[corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]];
  }
  if (s.kind === 'disque') return [Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; return s.c.clone().addScaledVector(s.u, Math.cos(a) * s.w / 2).addScaledVector(s.v, Math.sin(a) * s.w / 2); })];
  return [-1, 1].map(e => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, R = s.r * 1.004, L = e * s.len / 2;
    return s.lying ? new THREE.Vector3(L, R * Math.sin(a), R * Math.cos(a)) : new THREE.Vector3(R * Math.sin(a), L, R * Math.cos(a));
  }));
}

/** Bande collée sur le tour (mêmes côtés que le cylindre, à peine au-dessus) ; uv = surface déroulée. */
function bandGeometry(s: Surface) {
  const N = s.n0, R = s.r * 1.0015 + 0.0003, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = -Math.PI + (i / N) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a);
    for (let j = 0; j <= 1; j++) {
      const L = (j - 0.5) * s.len;
      if (s.lying) { pos.push(L, R * sa, R * ca); nor.push(0, sa, ca); uv.push(j, i / N); }
      else { pos.push(R * sa, L, R * ca); nor.push(sa, 0, ca); uv.push(i / N, j); }
    }
  }
  for (let i = 0; i < N; i++) {
    const a0 = i * 2, a1 = a0 + 1, b0 = a0 + 2, b1 = a0 + 3; // (i, bas), (i, haut), (i+1, bas), (i+1, haut)
    if (s.lying) idx.push(a0, a1, b1, a0, b1, b0); else idx.push(a0, b0, b1, a0, b1, a1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
/** Disque inscrit dans le bout du cylindre (il ne dépasse jamais des côtés) ; uv = carré de la face. */
function discGeometry(s: Surface) {
  const g = new THREE.CircleGeometry(s.r * Math.cos(Math.PI / s.n0), Math.max(s.n0, 32));
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s.w + 0.5, p.getY(i) / s.h + 0.5);
  return g;
}

/** Nombre de traits, de textes et d'images sur un volume. */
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

/* ---------- Images collées ---------- */

/** Images décodées, par identifiant d'image collée (le même identifiant a toujours la même image). */
const imgs = new Map<string, HTMLImageElement>();
const onLoaded = new Set<() => void>();
/** Prévient quand une image vient d'être décodée (la vue de l'atelier repeint alors la face). */
export const onDessinImage = (f: () => void) => { onLoaded.add(f); return () => { onLoaded.delete(f); }; };
type ImageItem = Extract<Dessin, { k: 'image' }>;
function imageOf(d: ImageItem): HTMLImageElement | null {
  let im = imgs.get(d.id);
  if (!im) { im = new Image(); im.onload = () => onLoaded.forEach(f => f()); im.src = d.data; imgs.set(d.id, im); }
  return im.complete && im.naturalWidth ? im : null;
}
/** Image déjà décodée (juste importée) : prête tout de suite. */
export function rememberImage(id: string, im: HTMLImageElement) { imgs.set(id, im); }
/** Attend que toutes les images collées sur ces volumes soient décodées (avant de construire le meuble dans la boutique). */
export async function loadDessinImages(vols: Volume[]) {
  const waits: Promise<unknown>[] = [];
  for (const v of vols) for (const l of Object.values(v.dessins ?? {})) for (const d of l ?? []) {
    if (d.k !== 'image' || imageOf(d)) continue;
    waits.push(imgs.get(d.id)!.decode().catch(() => {}));
  }
  await Promise.all(waits);
}
function drawImage(g: CanvasRenderingContext2D, d: ImageItem) {
  const im = imageOf(d); if (!im) return;
  g.save();
  g.translate(d.x, d.y); g.rotate(-THREE.MathUtils.degToRad(d.rot ?? 0)); g.scale(1, -1);
  g.drawImage(im, -d.w / 2, -d.h / 2, d.w, d.h);
  g.restore();
}

/** Peint les dessins d'une face (w × h m) sur un canevas. `wrap` : le tour d'un cylindre se referme sur lui-même
    (ce qui dépasse d'un côté de la couture revient de l'autre). */
export function paintFace(items: Dessin[], w: number, h: number, wrap: 'x' | 'y' | null = null): HTMLCanvasElement {
  const k = Math.min(2048, 1024 / Math.max(w, h, 0.01)); // pixels par mètre (1024 px au plus de côté)
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w * k)); c.height = Math.max(2, Math.round(h * k));
  const g = c.getContext('2d')!;
  for (const off of wrap ? [-1, 0, 1] : [0]) {
    g.setTransform(k, 0, 0, -k, c.width / 2 + (wrap === 'x' ? off * c.width : 0), c.height / 2 - (wrap === 'y' ? off * c.height : 0));
    for (const d of items) if (d.k === 'trait') drawTrait(g, d); else if (d.k === 'texte') drawTexte(g, d); else drawImage(g, d);
  }
  return c;
}

/* ---------- Calques en 3D ---------- */

/** Matériaux des calques déjà peints (un trait de plus ne repeint que la face concernée). */
const cache = new Map<string, THREE.MeshStandardMaterial>();
const CACHE_MAX = 60;
function faceMaterial(items: Dessin[], w: number, h: number, wrap: 'x' | 'y' | null) {
  // Les images comptent par leur identifiant (pas leurs données) et par leur état : une image décodée plus tard repeint la face.
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${wrap}|${JSON.stringify(items, (k, val) => k === 'data' ? undefined : val)}|${items.map(d => d.k === 'image' ? (imageOf(d) ? 1 : 0) : '').join('')}`;
  let m = cache.get(key);
  if (m) { cache.delete(key); cache.set(key, m); return m; }
  const tex = new THREE.CanvasTexture(paintFace(items, w, h, wrap));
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

/** Ajoute au volume (repère centré sur son encombrement) un calque par face décorée. */
export function addDessins(obj: THREE.Object3D, v: Volume, bw: number, bh: number, bd: number) {
  if (!v.dessins || !canDraw(v)) return;
  for (const { value: face } of facesOf(v)) {
    const items = v.dessins[face];
    if (!items?.length) continue;
    const s = surface(v, face, bw, bh, bd);
    if (s.w < 0.005 || s.h < 0.005) continue;
    const wrap = s.kind === 'tour' ? (s.lying ? 'y' : 'x') : null;
    const geo = s.kind === 'plan' ? new THREE.PlaneGeometry(s.w, s.h) : s.kind === 'disque' ? discGeometry(s) : bandGeometry(s);
    const mesh = new THREE.Mesh(geo, faceMaterial(items, s.w, s.h, wrap));
    if (s.kind !== 'tour') {
      // Position et rotation (pas de matrice figée : les calculs d'encombrement les relisent avec celles du volume).
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.u, s.v, s.n));
      mesh.position.copy(s.c);
    }
    mesh.renderOrder = 3; // après le verre et le plexiglas
    mesh.userData.volume = v.id; mesh.userData.dessin = true;
    obj.add(mesh);
  }
}
