import * as THREE from 'three';

/* Impression 3D : un meuble (objet 3D de l'outil, en mètres, y vers le haut) devient un fichier STL ou OBJ
   en millimètres, z vers le haut, posé sur le plateau (z = 0) et centré en x/y, à l'échelle choisie.
   Les calques de dessin (crayon, texte, images collées) sont laissés de côté : ils n'ont pas d'épaisseur.
   Les volumes qui se touchent ou se chevauchent sont gardés tels quels : le trancheur (Cura, PrusaSlicer,
   Bambu Studio…) les fusionne à l'impression. */

/** Échelles proposées : millimètres imprimés pour 1 m réel. 30, 20, 10 : celles du plan A3. */
export const PRINT_SCALES = [
  { k: 50, label: '1 m = 5 cm', ratio: '1:20' },
  { k: 30, label: '1 m = 3 cm', ratio: '1:33' },
  { k: 20, label: '1 m = 2 cm', ratio: '1:50' },
  { k: 10, label: '1 m = 1 cm', ratio: '1:100' },
] as const;
export type PrintScale = (typeof PRINT_SCALES)[number]['k'];

/** En dessous, une paroi s'imprime mal (buse de 0,4 mm : deux passages). */
export const MIN_MM = 0.8;
/** Au-delà, le meuble dépasse le plateau de la plupart des imprimantes du collège. */
export const MAX_MM = 220;

export interface PrintMesh {
  /** Triangles à plat : x, y, z (mm) de 3 sommets par triangle. */
  tri: Float32Array;
  /** Partie trop fine : nom à afficher (volume de l'atelier) ou null (modèle du catalogue). */
  thinName?: string | null;
}
export interface PrintModel { size: { x: number; y: number; z: number }; triangles: number; thin: string[]; thinCount: number; parts: Float32Array[] }

/** Repère de l'outil (m, y vers le haut, face avant vers +z) → impression (mm, z vers le haut, face avant vers -y). */
const toPrint = (mmPerM: number) => new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(mmPerM, mmPerM, mmPerM));

/** Prépare le modèle à imprimer. `names` : nom d'une partie de l'atelier d'après userData.volume. */
export function printModel(obj: THREE.Object3D, mmPerM: number, names?: (volumeId: string) => string | undefined): PrintModel {
  obj.updateMatrixWorld(true);
  const T = toPrint(mmPerM), parts: Float32Array[] = [], thin = new Set<string>();
  let thinCount = 0;
  const box = new THREE.Box3(), v = new THREE.Vector3(), wsc = new THREE.Vector3();
  obj.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.dessin || !visibleUp(m)) return;
    const g = m.geometry, pos = g.getAttribute('position');
    if (!pos) return;
    const M = new THREE.Matrix4().multiplyMatrices(T, m.matrixWorld), flip = M.determinant() < 0;
    const idx = g.index, n = idx ? idx.count : pos.count, out = new Float32Array(Math.floor(n / 3) * 9);
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) {
        const kk = flip ? [0, 2, 1][k] : k, j = idx ? idx.getX(i + kk) : i + kk;
        v.fromBufferAttribute(pos, j).applyMatrix4(M);
        out.set([v.x, v.y, v.z], (i / 3) * 9 + k * 3);
        box.expandByPoint(v);
      }
    }
    parts.push(out);
    // Épaisseur de la partie, dans son propre repère (une planche penchée reste une planche)
    g.computeBoundingBox();
    const s = g.boundingBox!.getSize(new THREE.Vector3()).multiply(m.getWorldScale(wsc)).multiplyScalar(mmPerM);
    if (Math.min(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)) < MIN_MM) {
      thinCount++;
      const name = m.userData.volume && names?.(m.userData.volume);
      if (name) thin.add(name);
    }
  });
  if (box.isEmpty()) return { size: { x: 0, y: 0, z: 0 }, triangles: 0, thin: [], thinCount: 0, parts: [] };
  // Posé sur le plateau, centré
  const c = box.getCenter(new THREE.Vector3()), dx = -c.x, dy = -c.y, dz = -box.min.z;
  for (const p of parts) for (let i = 0; i < p.length; i += 3) { p[i] += dx; p[i + 1] += dy; p[i + 2] += dz; }
  const s = box.getSize(new THREE.Vector3());
  return { size: { x: s.x, y: s.y, z: s.z }, triangles: parts.reduce((a, p) => a + p.length / 9, 0), thin: [...thin], thinCount, parts };
}
function visibleUp(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** STL binaire (le format attendu par tous les trancheurs). */
export function toStl(m: PrintModel, name: string): Blob {
  const n = m.triangles, buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf);
  const head = ('Concept Store 3D - ' + name).replace(/[^\x20-\x7e]/g, '_').slice(0, 80);
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
  dv.setUint32(80, n, true);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let o = 84;
  for (const p of m.parts) for (let i = 0; i < p.length; i += 9) {
    a.fromArray(p, i); b.fromArray(p, i + 3); c.fromArray(p, i + 6);
    const nrm = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    for (const x of [nrm, a, b, c]) { dv.setFloat32(o, x.x, true); dv.setFloat32(o + 4, x.y, true); dv.setFloat32(o + 8, x.z, true); o += 12; }
    o += 2; // attribut : 0
  }
  return new Blob([buf], { type: 'model/stl' });
}

/** OBJ texte : un objet par partie, sommets partagés dans chaque partie. Unité : millimètre. */
export function toObj(m: PrintModel, name: string): Blob {
  const out: string[] = [`# Concept Store 3D - ${name.replace(/[\r\n]/g, ' ')}`, '# Unité : millimètre, z vers le haut'];
  const f = (x: number) => (Math.round(x * 1000) / 1000).toString();
  let base = 1;
  m.parts.forEach((p, k) => {
    out.push(`o partie_${k + 1}`);
    const ids = new Map<string, number>(), face: number[] = [];
    for (let i = 0; i < p.length; i += 3) {
      const key = f(p[i]) + ' ' + f(p[i + 1]) + ' ' + f(p[i + 2]);
      let id = ids.get(key);
      if (id === undefined) { id = base + ids.size; ids.set(key, id); out.push('v ' + key); }
      face.push(id);
    }
    for (let i = 0; i + 2 < face.length; i += 3) if (face[i] !== face[i + 1] && face[i + 1] !== face[i + 2] && face[i] !== face[i + 2]) out.push(`f ${face[i]} ${face[i + 1]} ${face[i + 2]}`);
    base += ids.size;
  });
  return new Blob([out.join('\n') + '\n'], { type: 'text/plain' });
}
