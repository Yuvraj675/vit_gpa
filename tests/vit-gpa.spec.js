import { test, expect } from '@playwright/test';

test.beforeEach(async ({page}) => { await page.goto('/'); });

test('calculates mixed grades, saves edits and clears stale results', async ({page}) => {
  await page.getByLabel('Credits 1',{exact:true}).selectOption('3');
  await page.getByLabel('Grade 1',{exact:true}).selectOption('9');
  await page.getByLabel('Credits 2',{exact:true}).selectOption('1.5');
  await page.getByLabel('Grade 2',{exact:true}).selectOption('0');
  await page.getByLabel('Previous CGPA').fill('8');
  await page.getByLabel('Completed credits').fill('10');
  await page.getByRole('button',{name:'Calculate GPA'}).click();
  await expect(page.locator('#cgpa')).toHaveText('7.38');
  await expect(page.locator('#gpa')).toHaveText('6.00');
  await page.reload();
  await expect(page.locator('#cgpa')).toHaveText('7.38');
  await page.getByLabel('Grade 2',{exact:true}).selectOption('9');
  await page.reload();
  await expect(page.locator('#gpa')).toHaveText('—');
  await expect(page.getByLabel('Grade 2',{exact:true})).toHaveValue('9');
  await page.getByText('Worksheet tools').click();
  page.once('dialog',d=>d.accept());
  await page.getByText('Clear worksheet').click();
  await page.reload();
  await expect(page.locator('.row')).toHaveCount(1);
  await expect(page.locator('#credits')).toHaveText('0');
});

test('distinguishes incomplete subjects, F and invalid prior results', async ({page}) => {
  await page.locator('#rows select').first().selectOption('3');
  await page.locator('#calc').click();
  await expect(page.locator('#message')).toContainText('subject 1');
  await page.getByLabel('Grade 1',{exact:true}).selectOption('0');
  await page.locator('#calc').click();
  await expect(page.locator('#gpa')).toHaveText('0.00');
  await page.locator('#prev').fill('9.2.1');
  await page.locator('#calc').click();
  await expect(page.locator('#message')).toContainText('previous CGPA');
});
