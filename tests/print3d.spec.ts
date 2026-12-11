import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { distUrl } from './util';

/* Impression 3D : un meuble de l'atelier ou de la bibliothèque téléchargé en STL / OBJ, en mm, à l'échelle du plan. */

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { delete (window as any).showSaveFilePicker; delete (window as any).showOpenFilePicker; });
  await page.goto(distUrl('index.html'));
  await page.getByTestId('template').click();
  await page.getByRole('button', { name: 'Boutique exemple' }).click();
  await page.locator('[data-tool="mobilier"]').click();
});
test.afterEach(() => expect(errors).toEqual([]));

/** Lit un STL binaire : nombre de triangles et encombrement (mm). */
function readStl(file: string) {
  const b = readFileSync(file), n = b.readUInt32LE(80);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < n; t++) for (let k = 1; k < 4; k++) for (let a = 0; a < 3; a++) {
    const v = b.readFloatLE(84 + t * 50 + k * 12 + a * 4); min[a] = Math.min(min[a], v); max[a] = Math.max(max[a], v);
  }
  return { n, bytes: b.length, min, size: max.map((x, a) => x - min[a]) };
}
async function setField(page: Page, label: string, v: number) {
  const f = page.getByTestId('atelier-panel').getByLabel(label, { exact: true });
  await f.fill(String(v)); await f.press('Enter');
}

test('atelier : un plateau de 60 × 40 cm devient un STL de 18 × 12 mm (1:33), posé sur le plateau', async ({ page }, info) => {
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  await page.getByRole('button', { name: 'Ajouter : Plan' }).click();
  await setField(page, 'Longueur', 60); await setField(page, 'Largeur', 40); await setField(page, 'Épaisseur', 4); await setField(page, 'Z (hauteur)', 46);
  await page.getByTestId('atelier-panel').getByTitle('Désélectionner').click(); // panneau du meuble
  await page.getByTestId('atelier-print3d').click();
  const dlg = page.getByTestId('print3d');
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: /1:33/ }).click();
  await expect(page.getByTestId('print3d-size')).toContainText('18 × 12 × 1,2 mm');
  // 4 cm à 1:100 : 0,4 mm, trop fin
  await dlg.getByRole('button', { name: /1:100/ }).click();
  await expect(dlg).toContainText('Parties trop fines');
  await expect(dlg).toContainText('Plan 1');
  await dlg.getByRole('button', { name: /1:33/ }).click();
  await expect(dlg).not.toContainText('Parties trop fines');
  const dl = page.waitForEvent('download');
  await page.getByTestId('print3d-download').click();
  const d = await dl;
  expect(d.suggestedFilename()).toBe('Mon-meuble_1-33.stl');
  const file = info.outputPath('m.stl'); await d.saveAs(file);
  const s = readStl(file);
  expect(s.bytes).toBe(84 + 50 * s.n);
  expect(s.n).toBe(12);
  expect(s.size[0]).toBeCloseTo(18, 3); expect(s.size[1]).toBeCloseTo(12, 3); expect(s.size[2]).toBeCloseTo(1.2, 3);
  expect(s.min[2]).toBeCloseTo(0, 5); // posé sur le plateau (le vide sous le plan est retiré)
  await expect(dlg).toBeHidden();
});

test('bibliothèque : un meuble du catalogue en OBJ, en millimètres', async ({ page }, info) => {
  await page.locator('.fc').first().click();
  await page.getByTestId('lib-print3d').click();
  const dlg = page.getByTestId('print3d');
  await dlg.getByRole('button', { name: 'OBJ' }).click();
  await dlg.getByRole('button', { name: /1:20/ }).click();
  const dl = page.waitForEvent('download');
  await page.getByTestId('print3d-download').click();
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/_1-20\.obj$/);
  const file = info.outputPath('m.obj'); await d.saveAs(file);
  const txt = readFileSync(file, 'utf8');
  const vs = txt.split('\n').filter(l => l.startsWith('v ')).map(l => l.split(' ').slice(1).map(Number));
  expect(vs.length).toBeGreaterThan(8);
  expect(txt.split('\n').filter(l => l.startsWith('f ')).length).toBeGreaterThan(4);
  const zmin = Math.min(...vs.map(v => v[2])), zmax = Math.max(...vs.map(v => v[2]));
  expect(zmin).toBeCloseTo(0, 3);
  expect(zmax).toBeGreaterThan(5); expect(zmax).toBeLessThan(150); // un meuble réel, en mm à 1:20
});
