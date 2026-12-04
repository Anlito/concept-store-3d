import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { distUrl, nouveauProjet } from './util';

/* Étape 6 : atelier de création, « Mes créations », réutilisation — en file://. */

const doc = (page: Page) => page.evaluate(() => (window as any).cs3d.store.doc);

async function openSample(page: Page) {
  await page.getByTestId('template').click();
  await page.getByRole('button', { name: 'Boutique exemple' }).click();
  await page.locator('[data-tool="mobilier"]').click();
}
async function setField(page: Page, label: string, v: number) {
  const f = page.getByTestId('atelier-panel').getByLabel(label, { exact: true });
  await f.fill(String(v)); await f.press('Enter');
}
/** Construit une table de 140 × 70 × 76 cm : un plateau et quatre pieds. */
async function buildTable(page: Page, name = 'Table de dégustation') {
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  await expect(page.getByTestId('atelier')).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter : Plan' }).click();
  await setField(page, 'Longueur', 140); await setField(page, 'Largeur', 70); await setField(page, 'Épaisseur', 4); await setField(page, 'Z (hauteur)', 72);
  await page.getByTestId('atelier-panel').getByRole('button', { name: 'Chêne' }).click();
  for (const [x, y] of [[5, 5], [130, 5], [5, 60], [130, 60]]) {
    await page.getByRole('button', { name: 'Ajouter : Cylindre' }).click();
    await setField(page, 'Diamètre', 5); await setField(page, 'Hauteur', 72);
    await setField(page, 'X', x); await setField(page, 'Y', y); await setField(page, 'Z (hauteur)', 0);
    await page.getByTestId('atelier-panel').getByRole('button', { name: 'Noir' }).click();
  }
  await page.locator('.at-name-in').fill(name); await page.locator('.at-name-in').press('Enter');
  await page.getByLabel('Catégorie du meuble').selectOption('tables');
  await expect(page.locator('.at-total')).toHaveText('Total : 140 × 70 × 76 cm');
}

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(distUrl('index.html'));
});
test.afterEach(() => expect(errors).toEqual([]));

test('créer un meuble par assemblage, l’ajouter à Mes créations et le placer', async ({ page }) => {
  await openSample(page);
  await buildTable(page);
  // Annuler / rétablir dans l'atelier
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ajouter : Boîte', exact: true }).click();
  await expect(page.getByTestId('volumes')).toContainText('Boîte 1');
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('volumes')).not.toContainText('Boîte 1');
  // Déplacer un volume au clavier (1 cm par appui)
  await page.locator('.at-row', { hasText: 'Cylindre 1' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('atelier-panel').getByLabel('X', { exact: true })).toHaveValue('6');
  await page.keyboard.press('Control+z');

  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  // Retour à la boutique, bibliothèque ouverte sur « Mes créations »
  const lib = page.getByTestId('library');
  await expect(lib.locator('.lib-tab.on')).toContainText('Mes créations');
  const card = lib.locator('.fc', { hasText: 'Table de dégustation' });
  await expect(card.locator('.fc-d')).toHaveText('140 × 70 × 76 cm');
  await expect(card.locator('img')).toHaveAttribute('src', /^data:image\/png/, { timeout: 15_000 });
  await card.dblclick();
  const d = await doc(page);
  expect(d.creations).toHaveLength(1);
  expect(d.creations[0]).toMatchObject({ name: 'Table de dégustation', cat: 'tables' });
  expect(d.creations[0].volumes).toHaveLength(5);
  expect(d.objects).toHaveLength(1);
  expect(d.objects[0].model).toBe(d.creations[0].id);
  expect(d.objects[0].size.w).toBeCloseTo(1.4, 3);
  expect(d.objects[0].size.h).toBeCloseTo(0.76, 3);
  await expect(page.getByTestId('panel')).toContainText('Tables · Mes créations');
});

test('modifier une création met à jour les meubles déjà posés', async ({ page }) => {
  await openSample(page);
  await buildTable(page);
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  await page.locator('.fc', { hasText: 'Table de dégustation' }).dblclick();
  // Rouvrir dans l'atelier depuis la carte
  await page.locator('[data-tool="mobilier"]').click();
  const card = page.locator('.fc', { hasText: 'Table de dégustation' });
  await card.hover();
  await card.getByTitle('Modifier dans l’atelier').click();
  await page.locator('.at-row', { hasText: 'Plan 1' }).click();
  await setField(page, 'Longueur', 180);
  await page.getByRole('button', { name: 'Enregistrer le meuble' }).click();
  await expect(page.getByText('mis à jour')).toBeVisible();
  const d = await doc(page);
  expect(d.creations).toHaveLength(1);
  expect(d.objects[0].size.w).toBeCloseTo(1.8, 3);
});

test('dupliquer une création : copie à recolorer, l’original ne change pas', async ({ page }) => {
  await openSample(page);
  await buildTable(page);
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  const card = page.locator('.fc', { hasText: 'Table de dégustation' });
  await card.hover();
  await card.getByTitle('Dupliquer (repartir de ce meuble)').click();
  await expect(page.getByTestId('atelier')).toContainText('Copie de « Table de dégustation »');
  await expect(page.locator('.at-name-in')).toHaveValue('Table de dégustation (copie)');
  await expect(page.locator('.at-total')).toHaveText('Total : 140 × 70 × 76 cm');
  await page.locator('.at-row', { hasText: 'Plan 1' }).click();
  await page.getByTestId('atelier-panel').getByRole('button', { name: 'Noir' }).click();
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  await expect(page.getByText('ajouté à Mes créations')).toBeVisible();
  const d = await doc(page);
  expect(d.creations.map((c: any) => c.name)).toEqual(['Table de dégustation', 'Table de dégustation (copie)']);
  expect(d.creations[0].id).not.toBe(d.creations[1].id);
  expect(d.creations[1].volumes).toHaveLength(5);
  expect(d.creations[1].volumes[0].color).not.toBe(d.creations[0].volumes[0].color);
  // Copie d'une copie : numérotée
  const copie = page.locator('.fc', { hasText: 'Table de dégustation (copie)' });
  await copie.hover();
  await copie.getByTitle('Dupliquer (repartir de ce meuble)').click();
  await expect(page.locator('.at-name-in')).toHaveValue('Table de dégustation (copie 2)');
});

test('une création est réutilisable dans un autre projet du même poste, et enregistrée dans le fichier', async ({ page }, info) => {
  await page.addInitScript(() => { delete (window as any).showSaveFilePicker; delete (window as any).showOpenFilePicker; });
  await page.goto(distUrl('index.html'));
  await openSample(page);
  await buildTable(page, 'Présentoir');
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  await expect(page.locator('.fc', { hasText: 'Présentoir' })).toBeVisible();
  await page.waitForTimeout(300);
  // Nouveau projet : la création du poste est proposée
  await page.locator('.tb-logo').click();
  await page.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.getByRole('button', { name: 'Créer ce rectangle' }).click();
  await page.locator('[data-tool="mobilier"]').click();
  await page.locator('.lib-tab', { hasText: 'Mes créations' }).click();
  const card = page.locator('.fc', { hasText: 'Présentoir' });
  await expect(card.locator('.fc-badge')).toHaveText('Poste');
  await card.dblclick();
  const d = await doc(page);
  expect(d.creations.map((c: any) => c.name)).toEqual(['Présentoir']);
  // Le fichier enregistré contient la création
  const dl = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const file = info.outputPath('p.json'); await (await dl).saveAs(file);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  expect(json.creations).toHaveLength(1);
  expect(json.creations[0].volumes).toHaveLength(5);
});

test('supprimer une création retire aussi les meubles posés (avec confirmation)', async ({ page }) => {
  await openSample(page);
  await buildTable(page, 'À jeter');
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  await page.locator('.fc', { hasText: 'À jeter' }).dblclick();
  await page.locator('[data-tool="mobilier"]').click();
  const card = page.locator('.fc', { hasText: 'À jeter' });
  await card.hover();
  await card.getByTitle('Supprimer').click();
  await expect(page.getByRole('dialog')).toContainText('posé 1 fois');
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  const d = await doc(page);
  expect(d.creations).toHaveLength(0);
  expect(d.objects).toHaveLength(0);
});

test('placer un volume par rapport à un autre, et les nouvelles formes', async ({ page }) => {
  await openSample(page);
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  const panel = page.getByTestId('atelier-panel');
  // Un socle de 80 × 80 × 10 cm, puis une colonne (tube) de Ø40 × 70 cm
  await page.getByRole('button', { name: 'Ajouter : Boîte', exact: true }).click();
  await setField(page, 'Longueur', 80); await setField(page, 'Profondeur', 80); await setField(page, 'Hauteur', 10);
  await page.getByRole('button', { name: 'Ajouter : Tube' }).click();
  await setField(page, 'Diamètre', 40); await setField(page, 'Hauteur', 70);
  // La référence par défaut est le volume choisi juste avant : le socle
  const ref = panel.getByLabel('Volume de référence', { exact: true });
  expect(await ref.evaluate((s: HTMLSelectElement) => s.selectedOptions[0].textContent)).toBe('Boîte 1');
  await panel.getByRole('button', { name: 'Centrer sur le volume de référence (vu de dessus)' }).click();
  await panel.getByRole('button', { name: 'Poser sur le dessus du volume de référence' }).click();
  await expect(panel.getByLabel('X', { exact: true })).toHaveValue('20');
  await expect(panel.getByLabel('Y', { exact: true })).toHaveValue('20');
  await expect(panel.getByLabel('Z (hauteur)', { exact: true })).toHaveValue('10');
  // Coller à droite du socle, puis remettre au sol
  await panel.getByRole('button', { name: 'Coller sur le côté droit de la référence' }).click();
  await expect(panel.getByLabel('X', { exact: true })).toHaveValue('80');
  await panel.getByRole('button', { name: 'Poser au sol (hauteur 0)' }).click();
  await expect(panel.getByLabel('Z (hauteur)', { exact: true })).toHaveValue('0');
  await expect(page.locator('.at-total')).toHaveText('Total : 120 × 80 × 70 cm');
  // Les nouvelles formes
  for (const s of ['Boule', 'Cône', 'Demi-rond', 'Demi-boule', 'Boîte arrondie', 'Pyramide', 'Prisme']) await page.getByRole('button', { name: 'Ajouter : ' + s, exact: true }).click();
  await setField(page, 'Hauteur', 50); // prisme sélectionné
  await panel.getByRole('button', { name: 'En coin (triangle droit)' }).click();
  const types = await page.evaluate(() => {
    const vols = Array.from(document.querySelectorAll('.at-row .at-name')).map(e => e.textContent);
    return vols;
  });
  expect(types).toEqual(['Boîte 1', 'Tube 1', 'Boule 1', 'Cône 1', 'Demi-rond 1', 'Demi-boule 1', 'Boîte arrondie 1', 'Pyramide 1', 'Prisme 1']);
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  const d = await doc(page);
  expect(d.creations[0].volumes.map((v: any) => v.type)).toEqual(['boite', 'tube', 'boule', 'cone', 'demirond', 'demiboule', 'arrondie', 'pyramide', 'prisme']);
  expect(d.creations[0].volumes[8].turned).toBe(true);
});

test('tourner et pencher un volume à n’importe quel angle ; angle exact d’un meuble', async ({ page }) => {
  await openSample(page);
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  const panel = page.getByTestId('atelier-panel');
  await page.getByRole('button', { name: 'Ajouter : Cylindre' }).click();
  await setField(page, 'Diamètre', 10); await setField(page, 'Hauteur', 100);
  await expect(page.locator('.at-total')).toHaveText('Total : 10 × 10 × 100 cm');
  // Pencher de 30° vers l'avant : la hauteur devient environ 100 × cos 30° + 10 × sin 30° ≈ 92 cm
  await setField(page, 'Pencher vers l’avant', 30);
  await expect(page.locator('.at-total')).toHaveText('Total : 10 × 59 × 92 cm');
  await setField(page, 'Tourner (vue de dessus)', 37);
  await expect(panel.getByLabel('Tourner (vue de dessus)', { exact: true })).toHaveValue('37');
  await panel.getByRole('button', { name: 'Remettre droit' }).click();
  await expect(page.locator('.at-total')).toHaveText('Total : 10 × 10 × 100 cm');
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  // Dans la boutique : angle exact au clavier
  await page.locator('.fc', { hasText: 'Mon meuble' }).dblclick();
  const angle = page.getByTestId('panel').getByLabel('Angle exact (vue de dessus)', { exact: true });
  await angle.fill('37'); await angle.press('Enter');
  const d = await doc(page);
  expect(d.objects[0].rot).toBe(37);
});

/** Nombre de boîtes grises « modèle introuvable » dans la vue 3D. */
const fantomes = (page: Page) => page.evaluate(() => {
  let n = 0;
  (window as any).cs3d.editor.view3d.scene.getObjectByName('objets').traverse((c: any) => { if (c.isMesh && c.material?.transparent && c.material.opacity === 0.7) n++; });
  return n;
});

for (const autrePoste of [false, true]) test('un meuble de l’atelier posé dans la boutique est toujours là à la réouverture' + (autrePoste ? ' (autre poste)' : ''), async ({ page, browser }, info) => {
  await page.evaluate(() => { delete (window as any).showSaveFilePicker; delete (window as any).showOpenFilePicker; });
  await openSample(page);
  await buildTable(page, 'Présentoir');
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  await page.locator('.fc', { hasText: 'Présentoir' }).dblclick();
  await expect.poll(async () => (await doc(page)).objects.filter((o: any) => o.model.startsWith('c-')).length).toBe(1);
  const dl = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const file = info.outputPath('p.json'); await (await dl).saveAs(file);
  // Réouverture plus tard : nouvelle page (même poste) ou autre navigateur (autre poste)
  const p2 = autrePoste ? await (await browser.newContext()).newPage() : await page.context().newPage();
  await p2.addInitScript(() => { delete (window as any).showSaveFilePicker; delete (window as any).showOpenFilePicker; });
  await p2.goto(distUrl('index.html'));
  const chooser = p2.waitForEvent('filechooser');
  await p2.getByTestId('open-project').click();
  await (await chooser).setFiles(file);
  p2.on('pageerror', e => errors.push(e.message));
  await expect(p2.locator('.tb-name')).toBeVisible({ timeout: 20_000 }); // nouveau navigateur : premier chargement plus long
  await p2.waitForTimeout(1500);
  expect(await fantomes(p2)).toBe(0);
  const o = (await doc(p2)).objects.find((x: any) => x.model.startsWith('c-'));
  expect(o).toBeTruthy();
});

test('matière d’un volume : verre ou plexiglas transparents, gardés dans la création', async ({ page }) => {
  await openSample(page);
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  const panel = page.getByTestId('atelier-panel');
  await page.getByRole('button', { name: 'Ajouter : Boîte', exact: true }).click();
  await panel.getByRole('button', { name: 'Opaque' }).waitFor();
  await expect(panel.getByRole('button', { name: 'Opaque' })).toHaveClass(/on/);
  await panel.getByRole('button', { name: 'Verre' }).click();
  await expect(panel.getByRole('button', { name: 'Verre' })).toHaveClass(/on/);
  await page.getByRole('button', { name: 'Ajouter : Cylindre', exact: true }).click();
  await panel.getByRole('button', { name: 'Plexiglas' }).click();
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  const d = await doc(page);
  expect(d.creations.at(-1).volumes.map((v: any) => v.matiere)).toEqual(['verre', 'plexi']);
  // Posé dans la boutique : les volumes sont transparents en 3D
  await page.locator('.fc', { hasText: 'Mon meuble' }).first().dblclick();
  await page.getByRole('button', { name: 'Vue 3D' }).click();
  await expect.poll(() => page.evaluate(() => {
    const out: number[] = [];
    (window as any).cs3d.editor.view3d.scene.getObjectByName('objets').traverse((c: any) => { if (c.isMesh && c.material?.transparent && c.material.opacity < 0.6) out.push(Math.round(c.material.opacity * 100)); });
    return out.sort();
  })).toEqual([22, 50]);
});

test('éléments de meuble (pieds, étagère, porte, tiroirs, rideau…) et matières, gardés dans la boutique', async ({ page }) => {
  await openSample(page);
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  const panel = page.getByTestId('atelier-panel');
  // Un plateau en hauteur, puis des pieds : ils se placent dessous, à sa taille
  await page.getByRole('button', { name: 'Ajouter : Plan' }).click();
  await setField(page, 'Longueur', 120); await setField(page, 'Largeur', 60); await setField(page, 'Z (hauteur)', 45);
  await panel.getByRole('button', { name: 'Marbre' }).click();
  await page.getByTestId('at-tiles').locator('..').getByRole('button', { name: 'Éléments' }).click();
  await page.getByRole('button', { name: 'Ajouter : Pieds' }).click();
  await panel.getByRole('button', { name: 'Compas' }).click();
  await expect(panel.getByLabel('Longueur', { exact: true })).toHaveValue('120');
  await expect(panel.getByLabel('Hauteur', { exact: true })).toHaveValue('45');
  // Une étagère, une porte devant elle, des tiroirs, un rideau, un claustra, un portant, un coussin, une poignée
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ajouter : Étagère' }).click();
  await page.getByRole('button', { name: 'Ajouter : Porte' }).click();
  await expect(panel.getByLabel('Hauteur', { exact: true })).toHaveValue('120');
  await panel.getByRole('button', { name: 'Vitrée' }).click();
  await panel.getByRole('button', { name: 'Bouton' }).click();
  await panel.getByTestId('accent').getByRole('button', { name: 'Laiton' }).click();
  for (const t of ['Tiroirs', 'Rideau', 'Claustra', 'Portant', 'Coussin', 'Poignée']) await page.getByRole('button', { name: 'Ajouter : ' + t, exact: true }).click();
  await panel.getByRole('button', { name: 'Bois', exact: true }).click();
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  const d = await doc(page);
  const vols = d.creations.at(-1).volumes;
  expect(vols.map((x: any) => x.type)).toEqual(['plan', 'pieds', 'caisson', 'porte', 'tiroirs', 'rideau', 'claustra', 'portant', 'coussin', 'poignee']);
  expect(vols[0].matiere).toBe('marbre');
  expect(vols[1]).toMatchObject({ style: 'compas', w: 1.2, d: 0.6, h: 0.45, z: 0 });
  expect(vols[3]).toMatchObject({ style: 'vitree', poignee: 'bouton', color2: '#C9A54B', h: 1.2 });
  expect(vols.at(-1).matiere).toBe('bois');
  // Posé dans la boutique : textures et brillance gardées
  await page.locator('.fc', { hasText: 'Mon meuble' }).first().dblclick();
  await page.getByRole('button', { name: 'Vue 3D' }).click();
  await expect.poll(() => page.evaluate(() => {
    let tex = 0, metal = 0;
    (window as any).cs3d.editor.view3d.scene.getObjectByName('objets').traverse((c: any) => { if (c.isMesh && c.material?.userData?.atelier) { if (c.material.map) tex++; if (c.material.metalness > 0.5) metal++; } });
    return tex > 0 && metal > 0;
  })).toBe(true);
});

test('crayon : dessiner et écrire sur les faces d’un volume, gardé dans la boutique', async ({ page }) => {
  await openSample(page);
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  await page.getByRole('button', { name: 'Ajouter : Boîte', exact: true }).click();
  const panel = page.getByTestId('atelier-panel');
  await setField(page, 'Longueur', 100); await setField(page, 'Hauteur', 80);
  await page.getByTestId('pen-start').click();
  await expect(panel).toContainText('Crayon, texte et image');
  // La vue est face au devant : un trait au feutre rouge glissé au milieu de l'écran
  const box = (await page.locator('.vp-3d canvas').boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await panel.getByRole('button', { name: 'Rouge', exact: true }).click();
  await page.mouse.move(cx - 80, cy); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(cx - 80 + i * 20, cy + (i % 2) * 15);
  await page.mouse.up();
  await expect(panel.getByRole('button', { name: 'Devant · 1' })).toBeVisible();
  // Un texte sur la même face, puis la gomme
  await page.getByTestId('pen-tools').getByRole('button', { name: 'Texte' }).click();
  await panel.getByLabel('Texte à écrire').fill('SOLDES');
  await panel.getByRole('button', { name: 'Affiche' }).click();
  await page.mouse.click(cx, cy - 60);
  await expect(panel.getByRole('button', { name: 'Devant · 2' })).toBeVisible();
  await page.getByTestId('pen-tools').getByRole('button', { name: 'Gomme' }).click();
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 30, cy); await page.mouse.up();
  await expect(panel.getByRole('button', { name: 'Devant · 3' })).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(panel.getByRole('button', { name: 'Devant · 2' })).toBeVisible();
  // Une autre face, choisie par le bouton : la vue tourne, on dessine au crayon
  await panel.getByRole('button', { name: 'Dessus', exact: true }).click();
  await page.getByTestId('pen-tools').getByRole('button', { name: 'Pinceau' }).click();
  await page.mouse.move(cx - 40, cy - 20); await page.mouse.down(); await page.mouse.move(cx + 40, cy + 20, { steps: 6 }); await page.mouse.up();
  await expect(panel.getByRole('button', { name: 'Dessus · 1' })).toBeVisible();
  await page.getByTestId('pen-stop').click();
  await expect(panel).toContainText('3 traits, textes ou images sur ce volume');
  await expect(page.locator('.at-total')).toHaveText('Total : 100 × 40 × 80 cm'); // le dessin ne change pas la taille du meuble
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  const v = (await doc(page)).creations.at(-1).volumes[0];
  expect(v.dessins.devant.map((d: any) => d.k)).toEqual(['trait', 'texte']);
  expect(v.dessins.devant[0]).toMatchObject({ outil: 'feutre', c: '#B3262E', e: 0.01 });
  expect(v.dessins.devant[0].p.length).toBeGreaterThan(6);
  expect(v.dessins.devant[1]).toMatchObject({ t: 'SOLDES', police: 'affiche' });
  expect(v.dessins.dessus[0].outil).toBe('pinceau');
  // Posé dans la boutique : les calques de dessin sont là, sans ombre
  await page.locator('.fc', { hasText: 'Mon meuble' }).first().dblclick();
  await page.getByRole('button', { name: 'Vue 3D' }).click();
  await expect.poll(() => page.evaluate(() => {
    let n = 0;
    (window as any).cs3d.editor.view3d.scene.getObjectByName('objets').traverse((c: any) => { if (c.isMesh && c.userData.dessin && !c.castShadow && c.material.map) n++; });
    return n;
  })).toBe(2);
});

test('image : coller une photo sur le tour et le dessus d’un cylindre, et sur une boîte, gardée dans la boutique', async ({ page }) => {
  await openSample(page);
  await page.getByTestId('library').getByRole('button', { name: 'Créer un meuble' }).click();
  await page.getByRole('button', { name: 'Ajouter : Cylindre', exact: true }).click();
  const panel = page.getByTestId('atelier-panel');
  await setField(page, 'Diamètre', 60); await setField(page, 'Hauteur', 90);
  await page.getByTestId('image-start').click();
  await expect(panel).toContainText('Crayon, texte et image');
  // Un cylindre se décore sur le tour, le dessus et le dessous
  for (const f of ['Tour', 'Dessus', 'Dessous']) await expect(panel.getByRole('button', { name: f, exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Devant', exact: true })).toHaveCount(0);
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('pen-import').click();
  await (await chooser).setFiles('tests/fixtures/soldes.png');
  await expect(page.getByTestId('pen-images').locator('.at-img.on')).toHaveCount(1);
  // La vue est face au devant du tour : un clic au milieu colle l'image
  const box = (await page.locator('.vp-3d canvas').boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.click(cx, cy);
  await expect(panel.getByRole('button', { name: 'Tour · 1' })).toBeVisible();
  await expect(panel).toContainText('Image collée : soldes.png');
  // Glisser l'image la déplace (une seule étape d'annulation)
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 60, cy, { steps: 5 }); await page.mouse.up();
  // Tout le tour, comme une étiquette
  await panel.getByRole('button', { name: 'Tout le tour' }).click();
  // Le dessus : la même image, plus petite
  await panel.getByRole('button', { name: 'Dessus', exact: true }).click();
  await page.mouse.click(cx, cy);
  await expect(panel.getByRole('button', { name: 'Dessus · 1' })).toBeVisible();
  await setField(page, 'Largeur', 30);
  await setField(page, 'Tourner', 90);
  await page.getByTestId('pen-stop').click();
  await expect(page.locator('.at-total')).toHaveText('Total : 60 × 60 × 90 cm'); // l'image ne change pas la taille du meuble
  // Une boîte à côté : l'image déjà importée est proposée
  await page.getByRole('button', { name: 'Ajouter : Boîte', exact: true }).click();
  await page.getByTestId('image-start').click();
  await page.getByTestId('pen-images').getByRole('button', { name: 'Image soldes.png' }).click();
  await expect(page.getByTestId('pen-images').locator('.at-img.on')).toHaveCount(1);
  await page.mouse.click(cx, cy);
  await expect(panel.getByRole('button', { name: 'Devant · 1' })).toBeVisible();
  await panel.getByRole('button', { name: 'Retirer cette image' }).click();
  await expect(panel.getByRole('button', { name: 'Devant', exact: true })).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(panel.getByRole('button', { name: 'Devant · 1' })).toBeVisible();
  await page.getByTestId('pen-stop').click();
  await page.getByRole('button', { name: 'Ajouter à Mes créations' }).click();
  const [cyl, boite] = (await doc(page)).creations.at(-1).volumes;
  const tour = cyl.dessins.tour[0], dessus = cyl.dessins.dessus[0];
  expect(tour).toMatchObject({ k: 'image', name: 'soldes.png', x: 0, y: 0 });
  expect(tour.w).toBeCloseTo(Math.PI * 0.6, 2); // tout le tour
  expect(tour.h / tour.w).toBeCloseTo(400 / 1200, 2);
  expect(tour.data).toMatch(/^data:image\/png;base64,/); // transparence gardée
  expect(dessus).toMatchObject({ w: 0.3, rot: 90 });
  expect(boite.dessins.devant[0].k).toBe('image');
  // Posé dans la boutique : trois calques peints (tour, dessus, devant de la boîte)
  await page.locator('.fc', { hasText: 'Mon meuble' }).first().dblclick();
  await page.getByRole('button', { name: 'Vue 3D' }).click();
  await expect.poll(() => page.evaluate(() => {
    let n = 0;
    (window as any).cs3d.editor.view3d.scene.getObjectByName('objets').traverse((c: any) => { if (c.isMesh && c.userData.dessin && c.material.map) n++; });
    return n;
  })).toBe(3);
});
