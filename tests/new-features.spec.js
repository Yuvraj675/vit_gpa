import { test, expect } from '@playwright/test';

test('imports legacy work and rejects damaged backups atomically', async ({page}) => {
  await page.goto('/');
  const row = {name:'Physics',credits:'1.5',grades:0,prevCGPA:'8',prevCredits:'10'};
  const upload = data => page.locator('#file').setInputFiles({name:'grades.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await upload([row]);
  await expect(page.getByLabel('Subject name 1',{exact:true})).toHaveValue('Physics');
  await upload([row,null]);
  await expect(page.locator('#worksheet-feedback')).toContainText('Import failed');
  await page.reload();
  await expect(page.locator('.row')).toHaveCount(8);
  await expect(page.getByLabel('Grade 1',{exact:true})).toHaveValue('0');
});

test('mobile planner, theme and row controls work', async ({page}) => {
  await page.setViewportSize({width:320,height:720});
  await page.emulateMedia({colorScheme:'dark'});
  await page.goto('/');
  await page.getByText('Add subject',{exact:false}).click();
  await page.reload();
  await expect(page.locator('.row')).toHaveCount(9);
  await page.getByLabel('Remove subject 2').click();
  await page.getByText('Plan a target CGPA').click();
  await page.getByLabel('Target CGPA',{exact:true}).fill('9');
  await page.getByLabel('Planned credits').fill('20');
  await expect(page.locator('#projection')).toContainText('9.00');
  await page.getByRole('button',{name:'Switch to light theme'}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Switch to dark theme'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
