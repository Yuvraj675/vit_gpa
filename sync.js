// Cloud access is optional. All worksheet operations work before the SDK loads.
(async function () {
  const callback = new URLSearchParams(location.hash.slice(1));
  const errorCode = callback.get('error_code');
  if (errorCode) {
    const reason = errorCode === 'otp_expired' ?
      'This email link expired or has already been used.' : 'This email link could not be verified.';
    showToast(reason + ' Open Sign in → Forgot password? to request a fresh reset link.', 'error');
    history.replaceState(null, '', location.pathname + location.search);
  }
  function script(src) {
    return new Promise((resolve,reject) => {
      const tag = document.createElement('script');
      tag.src = src; tag.onload = resolve; tag.onerror = reject; document.head.append(tag);
    });
  }
  const status = el('sync-status'), account = el('account');
  let setupMessage = 'Connecting to cloud sync…';
  account.onclick = () => { status.textContent = setupMessage; };
  try { await script('.env.js'); } catch {}

  const cfg = window.SUPABASE_CONFIG;
  if (!cfg?.url || !cfg.anonKey || cfg.url.includes('YOUR_')) {
    setupMessage = 'Cloud sync is not configured for this site.';
    return;
  }
  let client;
  try {
    await script('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js');
    client = window.supabase.createClient(cfg.url,cfg.anonKey);
  } catch { setupMessage = 'Could not connect. Check your connection and reload.'; status.textContent = setupMessage; return; }
  let user = null, generation = 0, timer, queue = Promise.resolve();
  function schedule(delay = 750) {
    if (!user) return;
    status.textContent = 'Changes pending';
    clearTimeout(timer);
    const token = generation;
    timer = setTimeout(() => {
      queue = queue.then(() => reconcile(token)).catch(() => {
        if (token === generation) status.textContent = 'Sync paused · retry';
      });
    },delay);
  }
  async function reconcile(token) {
    if (token !== generation || !user) return;
    const id = user, key = cacheKey+'.base';
    const before = JSON.stringify(sheet);
    const {data:remote,error} = await client.from('user_gpa_data').select('data,updated_at').eq('user_id',id).maybeSingle();
    if (token !== generation) return;
    if (error) throw error;
    if (before !== JSON.stringify(sheet)) { schedule(); return; }
    const cloud = remote && decodeSheet(remote.data);
    const cloudText = JSON.stringify(cloud);
    const base = readCache(key);
    let takeCloud = false;
    if (remote && cloudText !== before && cloudText !== base) {
      takeCloud = before === base || before === JSON.stringify(blankSheet()) && !base;
      if (!takeCloud) {
        const choice = await confirmAction('Choose a worksheet', 'Your device and cloud worksheets differ. Choose which version to keep on both.', 'Use cloud copy', 'Keep device copy');
        if (token !== generation || before !== JSON.stringify(sheet)) return;
        if (!choice) { status.textContent = 'Sync paused · retry'; return; }
        takeCloud = choice === 'accept';
      }
    }
    if (takeCloud) {
      sheet = cloud; calculated = false; render(); persist();
    } else if (before !== cloudText) {
      const table = client.from('user_gpa_data');
      const request = remote ? table.update({data:sheet}).eq('user_id',id).eq('updated_at',remote.updated_at) :
        table.insert({user_id:id,data:sheet});
      const result = await request.select('updated_at').single();
      if (token !== generation) return;
      if (result.error) throw result.error;
    }
    localStorage.setItem(key,takeCloud ? cloudText : before);
    if (!takeCloud && before !== JSON.stringify(sheet)) schedule();
    else status.textContent = 'Synced';
  }
  const retry = document.createElement('button');
  retry.textContent = 'Retry sync'; retry.hidden = true;
  status.after(retry);
  new MutationObserver(()=>retry.hidden = !status.textContent.includes('retry')).observe(status,{childList:true});
  retry.onclick = () => schedule(0);
  async function session(next) {
    const id = next?.user?.id || null;
    if (id === user) return;
    clearTimeout(timer); generation++;
    const guestDraft = !user ? sheet : null;
    const signedOutSheet = user && !id;
    user = id; cacheKey = user ? 'vit.worksheet.'+user : 'vit.worksheet.guest';
    const first = !readCache(cacheKey);
    if (signedOutSheet) persist();
    else restore();
    if (user && first && guestDraft && JSON.stringify(guestDraft) !== JSON.stringify(blankSheet())) {
      const token = generation;
      const choice = await confirmAction('Copy your guest worksheet?', 'You can bring your guest subjects and previous results into this account.', 'Copy worksheet');
      if (token !== generation) return;
      if (choice === 'accept') { sheet = guestDraft; calculated = false; render(); persist(); }
    }
    account.textContent = user ? 'Sign out' : 'Sign in';
    el('guest-note').hidden = Boolean(user);
    status.textContent = user ? 'Checking cloud' : '';
    if (user) schedule(0);
  }
  const recoveryKey = 'vit.passwordRecovery';
  let recovering = readCache(recoveryKey) === 'pending';
  function setRecovering(value) {
    recovering = value;
    try {
      if (value) localStorage.setItem(recoveryKey, 'pending');
      else localStorage.removeItem(recoveryKey);
    } catch {}
  }
  async function cancelRecovery() {
    try {
      const {error} = await client.auth.signOut({scope:'local'});
      if (error) throw error;
      await session(null);
      setRecovering(false);
    } catch {
      showToast('Could not end the reset session. Reload to try again.', 'error');
    }
  }
  client.auth.onAuthStateChange((event,next) => {
    if (event === 'PASSWORD_RECOVERY') {
      setRecovering(true);
      setTimeout(() => showAuth('update', next), 0);
    } else if (recovering) {
      if (event === 'INITIAL_SESSION' && callback.get('type') !== 'recovery')
        setTimeout(cancelRecovery, 0);
    } else {
      setTimeout(() => { if (!recovering) session(next); }, 0);
    }
  });
  window.addEventListener('worksheet-edit',()=>schedule());
  window.addEventListener('online',()=>schedule(0));
  account.onclick = async () => {
    if (recovering) return;
    if (user) {
      if (await confirmAction('Sign out?', 'Your account worksheet stays saved on this device.', 'Sign out') !== 'accept') return;
      account.disabled = true;
      try {
        const {error} = await client.auth.signOut();
        if (error) throw error;
        await session(null);
        showToast('Signed out. Your grades are saved on this device.');
      } catch {
        status.textContent = 'Could not sign out. Try again.';
      } finally {
        account.disabled = false;
        account.focus();
      }
      return;
    }
    showAuth('signin');
  };
  function showAuth(initialMode, recoverySession) {
    const dialog = document.createElement('dialog');
    if (initialMode === 'update') dialog.dataset.recovery = '';
    dialog.setAttribute('aria-labelledby','auth-title');
    dialog.className = 'cloud-dialog';
    dialog.innerHTML = `
      <h2 id="auth-title">Sync your worksheet</h2>
      <button class="cloud-close" type="button" aria-label="Close dialog">×</button>
      <form novalidate>
        <div class="auth-field">
          <label for="auth-email">Email</label>
          <input id="auth-email" type="email" autocomplete="email" aria-describedby="auth-email-error" required autofocus>
          <p id="auth-email-error" class="auth-field-error" aria-live="polite"></p>
        </div>
        <div class="auth-field">
          <label for="auth-password">Password</label>
          <input id="auth-password" type="password" autocomplete="current-password" aria-describedby="auth-password-error" required>
          <p id="auth-password-error" class="auth-field-error" aria-live="polite"></p>
        </div>
        <p role="status" class="auth-feedback"></p>
        <button class="cloud-submit">Sign in</button>
        <button class="cloud-forgot" type="button">Forgot password?</button>
      </form>
      <div class="cloud-footer"><span>New here?</span> <button type="button">Create account</button></div>`;
    document.body.append(dialog); dialog.showModal();
    animateFeedback(dialog);
    let passwordUpdated = false;
    dialog.onclose = async () => {
      dialog.remove();
      if (initialMode === 'update') {
        if (passwordUpdated) {
          setRecovering(false);
          await session(recoverySession);
        } else await cancelRecovery();
      }
      account.focus();
    };
    const close = dialog.querySelector('.cloud-close');
    close.onclick = () => dialog.close();
    dialog.oncancel = event => { if (initialMode === 'update' && submit.disabled) event.preventDefault(); };
    const toggle = dialog.querySelector('.cloud-footer button');
    const submit = dialog.querySelector('.cloud-submit');
    const feedback = dialog.querySelector('.auth-feedback');
    const form = dialog.querySelector('form');
    form.oninput = event => {
      if (event.target.matches('input')) fieldError(event.target, '');
      if (feedback.dataset.state === 'error') feedback.textContent = '';
    };
    const forgot = dialog.querySelector('.cloud-forgot');
    const [email,password] = form.querySelectorAll('input');
    function fieldError(input, message) {
      el(input.id + '-error').textContent = message;
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
    let mode = initialMode;
    const labels = {signin:'Sign in', signup:'Create account', reset:'Send reset link', update:'Save new password'};
    function setMode(next) {
      mode = next;
      const updating = mode === 'update', resetting = mode === 'reset';
      dialog.querySelector('h2').textContent = updating ? 'Set a new password' :
        resetting ? 'Reset your password' : mode === 'signup' ? 'Create an account' : 'Sync your worksheet';
      submit.textContent = labels[mode];
      email.parentElement.hidden = updating;
      email.required = !updating;
      password.parentElement.hidden = resetting;
      password.required = !resetting;
      password.autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
      password.minLength = mode === 'signin' ? 0 : 6;
      password.labels[0].textContent = updating ? 'New password' : 'Password';
      forgot.hidden = mode !== 'signin';
      toggle.parentElement.hidden = updating;
      toggle.previousElementSibling.textContent = mode === 'signin' ? 'New here?' : mode === 'signup' ? 'Already registered?' : '';
      toggle.textContent = mode === 'signin' ? 'Create account' : 'Back to sign in';
      feedback.textContent = '';
      for (const field of [email,password]) fieldError(field, '');
      (updating ? password : email).focus();
    }
    toggle.onclick = () => setMode(mode === 'signin' ? 'signup' : 'signin');
    forgot.onclick = () => setMode('reset');
    setMode(initialMode);
    dialog.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      if (submit.disabled) return;
      feedback.textContent = '';
      const emailError = !email.required ? '' : email.validity.valueMissing ?
        'Enter your email address.' : email.validity.typeMismatch ?
        'Enter an email address with an @, such as name@example.com.' : '';
      const passwordError = !password.required ? '' : !password.value ?
        'Enter your password.' : password.value.length < password.minLength ?
        'Use at least 6 characters.' : '';
      fieldError(email, emailError);
      fieldError(password, passwordError);
      if (emailError || passwordError) {
        (emailError ? email : password).focus();
        return;
      }
      submit.disabled = toggle.disabled = forgot.disabled = true;
      if (mode === 'update') close.disabled = true;
      submit.setAttribute('aria-busy','true');
      submit.textContent = mode === 'signin' ? 'Signing in…' : 'Working…';
      feedback.textContent = '';
      feedback.dataset.state = '';
      try {
        if (mode === 'reset') {
          const redirectTo = location.origin + location.pathname;
          const {error} = await client.auth.resetPasswordForEmail(email.value.trim(), {redirectTo});
          if (error) throw error;
          feedback.textContent = 'If an account exists for that address, you’ll receive a reset link.';
          return;
        }
        if (mode === 'update') {
          const {error} = await client.auth.updateUser({password:password.value});
          if (error) throw error;
          passwordUpdated = true;
          dialog.close();
          showToast('Password updated.');
          return;
        }
        const method = mode === 'signup' ? 'signUp' : 'signInWithPassword';
        const {data,error} = await client.auth[method]({email:email.value.trim(),password:password.value});
        if (error) throw error;
        if (data.session) dialog.close();
        else dialog.querySelector('p').textContent = 'Check your email to confirm your account.';
      } catch (error) {
        feedback.dataset.state = 'error';
        feedback.textContent = error.code === 'invalid_credentials' ? 'Incorrect email or password. Check both and try again.' : error.message || 'Could not complete the request. Try again.';
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          form.animate([0,-4,4,-2,2,0].map(x=>({transform:'translateX('+x+'px)'})), {duration:280});
        }
      } finally {
        submit.disabled = toggle.disabled = forgot.disabled = close.disabled = false;
        submit.removeAttribute('aria-busy');
        submit.textContent = labels[mode];
      }
    };
  }
})();
