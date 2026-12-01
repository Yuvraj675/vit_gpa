// Cloud access is optional. All worksheet operations work before the SDK loads.
(async function () {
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
      takeCloud = before === base || before === JSON.stringify(blankSheet()) && !base ||
        confirm('Your device and cloud worksheets differ. Use the cloud worksheet? Choose Cancel to keep and upload this device’s worksheet.');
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
  function session(next) {
    const id = next?.user?.id || null;
    if (id === user) return;
    clearTimeout(timer); generation++;
    const guestDraft = !user ? sheet : null;
    user = id; cacheKey = user ? 'vit.worksheet.'+user : 'vit.worksheet.guest';
    const first = !readCache(cacheKey);
    restore();
    if (user && first && guestDraft && JSON.stringify(guestDraft) !== JSON.stringify(blankSheet()) &&
        confirm('Copy the guest worksheet into this account?')) { sheet = guestDraft; calculated = false; render(); persist(); }
    account.textContent = user ? 'Sign out' : 'Cloud sync';
    status.textContent = user ? 'Checking cloud' : '';
    if (user) schedule(0);
  }
  status.textContent = '';
  client.auth.onAuthStateChange((event,next) => setTimeout(()=>session(next),0));
  window.addEventListener('worksheet-edit',()=>schedule());
  window.addEventListener('online',()=>schedule(0));
  account.onclick = async () => {
    if (user) {
      if (!confirm('Sign out? Your account worksheet stays saved on this device.')) return;
      const {error} = await client.auth.signOut();
      if (error) status.textContent = 'Sign-out failed';
      return;
    }
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby','auth-title');
    dialog.className = 'cloud-dialog';
    dialog.innerHTML = `
      <h2 id="auth-title">Sync your worksheet</h2>
      <button class="cloud-close" type="button" aria-label="Close dialog">×</button>
      <form>
        <label>Email<input type="email" autocomplete="email" required autofocus></label>
        <label>Password<input type="password" autocomplete="current-password" required></label>
        <p role="status" class="auth-feedback"></p>
        <button class="cloud-submit">Sign in</button>
      </form>
      <div class="cloud-footer"><span>New here?</span> <button type="button">Create account</button></div>`;
    document.body.append(dialog); dialog.showModal();
    dialog.onclose = () => { dialog.remove(); account.focus(); };
    dialog.querySelector('.cloud-close').onclick = () => dialog.close();
    const toggle = dialog.querySelector('.cloud-footer button');
    const submit = dialog.querySelector('.cloud-submit');
    const feedback = dialog.querySelector('.auth-feedback');
    const form = dialog.querySelector('form');
    form.oninput = () => {
      if (feedback.dataset.state === 'error') feedback.textContent = '';
    };
    let signup = false;
    toggle.onclick = () => {
      signup = !signup;
      dialog.querySelector('h2').textContent = signup ? 'Create an account' : 'Sync your worksheet';
      dialog.querySelector('.cloud-submit').textContent = signup ? 'Create account' : 'Sign in';
      dialog.querySelector('.cloud-footer span').textContent = signup ? 'Already registered?' : 'New here?';
      toggle.textContent = signup ? 'Sign in' : 'Create account';
      dialog.querySelector('[type=password]').autocomplete = signup ? 'new-password' : 'current-password';
      dialog.querySelector('[role=status]').textContent = '';
    };
    dialog.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      if (submit.disabled) return;
      submit.disabled = toggle.disabled = true;
      submit.setAttribute('aria-busy','true');
      submit.textContent = signup ? 'Creating account…' : 'Signing in…';
      feedback.textContent = '';
      feedback.dataset.state = '';
      const [email,password] = dialog.querySelectorAll('input');
      try {
        const method = signup ? 'signUp' : 'signInWithPassword';
        const {data,error} = await client.auth[method]({email:email.value.trim(),password:password.value});
        if (error) throw error;
        if (data.session) dialog.close();
        else dialog.querySelector('p').textContent = 'Check your email to confirm your account.';
      } catch (error) {
        feedback.dataset.state = 'error';
        feedback.textContent = error.code === 'invalid_credentials' ? 'Incorrect email or password. Check both and try again.' : error.message;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          form.animate([0,-4,4,-2,2,0].map(x=>({transform:'translateX('+x+'px)'})), {duration:280});
        }
      } finally {
        submit.disabled = toggle.disabled = false;
        submit.removeAttribute('aria-busy');
        submit.textContent = signup ? 'Create account' : 'Sign in';
      }
    };
  };
})();
