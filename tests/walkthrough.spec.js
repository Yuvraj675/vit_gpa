import { test, expect } from '@playwright/test';

for (const mobile of [false,true]) {
  test('planner and sign-in feedback on '+(mobile?'mobile':'desktop'), async ({page})=>{
    await page.setViewportSize(mobile ? {width:360,height:780} : {width:1280,height:900});
    await page.emulateMedia({colorScheme:mobile?'light':'dark',reducedMotion:mobile?'reduce':'no-preference'});
    await page.route('**/.env.js',route=>route.fulfill({contentType:'application/javascript',body:"window.SUPABASE_CONFIG={url:'https://example.invalid',anonKey:'test'}"}));
    await page.route('**/supabase.js',route=>route.fulfill({contentType:'application/javascript',body:`
      window.supabase={createClient:()=>({auth:{
        onAuthStateChange(){},
        signInWithPassword(){return new Promise(resolve=>window.finishAuth=()=>resolve({error:{code:'invalid_credentials'}}))}
      }})};`}));
    await page.goto('/');
    await page.getByLabel('Previous CGPA').fill('9.59');
    await page.getByLabel('Completed credits').fill('85');
    await page.getByText('Plan a target CGPA').click();
    await page.locator('#target').fill('9.6');
    await expect(page.locator('#planner-note')).toContainText('credits you plan');
    await page.getByLabel('Credits 1',{exact:true}).selectOption('3');
    const link = page.getByRole('checkbox',{name:/Use subject credits/});
    await link.check();
    await expect(page.locator('#planned')).toHaveValue('3');
    await expect(page.locator('#planned')).toBeDisabled();
    await page.getByLabel('Credits 1',{exact:true}).selectOption('4');
    await expect(page.locator('#planned')).toHaveValue('4');
    await link.uncheck();
    await expect(page.locator("#planned")).toBeEnabled();
    await page.locator('#planned').fill('24.5');
    await expect(page.locator('#projection')).toHaveText('9.64');
    await page.locator('#planner').screenshot({path:test.info().outputPath('planner.png')});
    await page.locator('#target').fill('10');
    await expect(page.locator('#planner-note')).toContainText('falls short');
    await page.getByRole('button',{name:'Cloud sync'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Email').fill('student@example.invalid');
    await dialog.getByLabel('Password').fill('test-password');
    await dialog.getByRole('button',{name:'Sign in'}).click();
    await expect(dialog.getByRole('button',{name:'Signing in…'})).toBeDisabled();
    await page.evaluate(()=>window.finishAuth());
    await expect(dialog.getByRole('status')).toContainText('Incorrect email or password');
    await dialog.screenshot({path:test.info().outputPath('auth.png')});
    await dialog.getByLabel('Password').fill('new-password');
    await expect(dialog.locator('.auth-feedback')).toBeHidden();
    await dialog.getByRole('button',{name:'Create account'}).click();
    await expect(dialog.getByRole('heading')).toHaveText('Create an account');
    await page.keyboard.press('Escape');
    await expect(page.locator('#account')).toBeFocused();
  });
}

test('bulk grading, keyboard calculation and export round-trip', async ({page})=>{
  await page.goto('/');
  await page.getByLabel('Subject name 1',{exact:true}).fill('Physics');
  await page.getByLabel('Credits 1',{exact:true}).selectOption('3');
  await page.getByLabel('Bulk grade').selectOption('8');
  await page.getByRole('button',{name:'Apply grade',exact:true}).click();
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('#gpa')).toHaveText('8.00');
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export JSON'}).click();
  const file = await (await download).path();
  await page.getByRole('button',{name:'Clear Grades'}).click();
  await expect(page.locator('#gpa')).toHaveText('—');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Import JSON'}).click();
  await (await chooser).setFiles(file);
  await expect(page.getByLabel('Grade 1',{exact:true})).toHaveValue('8');
});
