import { test, expect } from '@playwright/test';

for (const mobile of [false,true]) {
  test('planner and sign-in feedback on '+(mobile?'mobile':'desktop'), async ({page})=>{
    await page.setViewportSize(mobile ? {width:360,height:780} : {width:1280,height:900});
    await page.emulateMedia({colorScheme:mobile?'light':'dark',reducedMotion:mobile?'reduce':'no-preference'});
    await page.route('**/.env.js',route=>route.fulfill({contentType:'application/javascript',body:"window.SUPABASE_CONFIG={url:'https://example.invalid',anonKey:'test'}"}));
    await page.route('**/supabase.js',route=>route.fulfill({contentType:'application/javascript',body:`
      window.supabase={createClient:()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:()=>({data:{data:{version:1,subjects:[{name:'',credits:'0',grades:'-1'}],prevCGPA:'',prevCredits:''}}})})})}),auth:{
        onAuthStateChange(callback){window.authEvent=callback},
        resetPasswordForEmail(email,{redirectTo}){window.resetRequest={email,redirectTo};return {error:null}},
        updateUser({password}){window.updatedPassword=password;return {error:null}},
        signOut(options){window.signOutScope=options?.scope;window.authEvent('SIGNED_OUT',null);return {error:null}},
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
    await page.getByRole('button',{name:'Sign in'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Email').fill('missing-at');
    await dialog.getByRole('button',{name:'Sign in'}).click();
    await expect(dialog.locator('#auth-email-error')).toContainText('with an @');
    await expect(dialog.getByLabel('Email')).toBeFocused();
    await expect(dialog.getByLabel('Email')).toHaveAttribute('aria-invalid','true');
    await expect(dialog.locator('#auth-password-error')).toHaveText('Enter your password.');
    expect(await page.evaluate(()=>Boolean(window.finishAuth))).toBe(false);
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
    await dialog.getByLabel('Password').fill('short');
    await dialog.getByRole('button',{name:'Create account'}).click();
    await expect(dialog.locator('#auth-password-error')).toHaveText('Use at least 6 characters.');
    await page.keyboard.press('Escape');
    await expect(page.locator('#account')).toBeFocused();
    await page.getByRole('button',{name:'Sign in'}).click();
    await dialog.getByRole('button',{name:'Forgot password?'}).click();
    await dialog.getByRole('button',{name:'Send reset link'}).click();
    await expect(dialog.locator('#auth-email-error')).toHaveText('Enter your email address.');
    await dialog.getByLabel('Email').fill('student@example.invalid');
    await dialog.getByRole('button',{name:'Send reset link'}).click();
    await expect(dialog.getByRole('status')).toContainText('If an account exists');
    expect(await page.evaluate(()=>window.resetRequest)).toEqual({email:'student@example.invalid',redirectTo:page.url()});
    await page.keyboard.press('Escape');
    await page.evaluate(()=>window.authEvent('PASSWORD_RECOVERY',{user:{id:'recovery-test'}}));
    await expect(dialog.getByLabel('New password')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(()=>page.evaluate(()=>window.signOutScope)).toBe('local');
    await expect(page.locator('#account')).toHaveText('Sign in');
    await expect(page.getByLabel('Credits 1',{exact:true})).toHaveValue('4');
    await page.evaluate(()=>window.authEvent('PASSWORD_RECOVERY',{user:{id:'recovery-test'}}));
    await dialog.getByLabel('New password').fill('new-test-password');
    await dialog.getByRole('button',{name:'Save new password'}).click();
    const account = page.locator('#account');
    await page.getByRole('button',{name:'Cancel'}).click();
    await expect(account).toHaveText('Sign out');
    expect(await page.evaluate(()=>window.updatedPassword)).toBe('new-test-password');
    await account.click();
    await dialog.getByRole('button',{name:'Cancel'}).click();
    await expect(account).toHaveText('Sign out');
    await page.getByLabel('Grade 1',{exact:true}).selectOption('9');
    await account.click();
    await dialog.screenshot({path:test.info().outputPath('sign-out.png')});
    await dialog.getByRole('button',{name:'Sign out',exact:true}).click();
    await expect(account).toHaveText('Sign in');
    await expect(page.locator('#auth-toast')).toContainText('Signed out');
    await expect(page.getByLabel('Grade 1',{exact:true})).toHaveValue('9');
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

test('expired email callback is announced and removed from the address bar', async ({page}) => {
  await page.goto('/#error=access_denied&error_code=otp_expired');
  await expect(page.getByRole('alert')).toContainText('expired or has already been used');
  await expect(page).toHaveURL(/\/$/);
});
