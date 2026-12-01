const el = id => document.getElementById(id);
const rows = el('rows');
let cacheKey = 'vit.worksheet.guest';
let sheet = blankSheet(), calculated = false;
function readCache(key) {
  try { return localStorage.getItem(key); }
  catch { el('storage').textContent = 'Storage unavailable. Export your worksheet to keep a copy.'; return null; }
}
function persist() {
  try { localStorage.setItem(cacheKey, JSON.stringify({sheet, calculated})); }
  catch { el('storage').textContent = 'Changes could not be saved. Export your worksheet to keep a copy.'; }
}
function restore() {
  const saved = readCache(cacheKey);
  try {
    const data = saved ? JSON.parse(saved) : null;
    sheet = data ? decodeSheet(data.sheet) : blankSheet();
    calculated = data?.calculated === true;
    if (!saved && cacheKey.endsWith('.guest') && readCache('gpaChoices'))
      sheet = decodeSheet(JSON.parse(readCache('gpaChoices')));
  } catch { sheet = blankSheet(); calculated = false; el('storage').textContent = 'Saved worksheet could not be read. You can import a backup.'; }
  render();
}
function options(select, pairs) {
  for (const [value,label] of pairs) select.add(new Option(label,value));
}
function slotCount() {
  const minimum = innerHeight >= 840 ? 10 : innerHeight >= 760 ? 9 : 8;
  return Math.max(minimum, sheet.subjects.length);
}
function render() {
  rows.replaceChildren();
  Array.from({length:slotCount()}, (_,i) => {
    const subject = sheet.subjects[i] || blankSubject();
    function keepSubject() {
      if (i < sheet.subjects.length) return;
      while (sheet.subjects.length < i) sheet.subjects.push(blankSubject());
      sheet.subjects.push(subject);
    }
    const row = document.createElement('div');
    row.className = 'row subject-row';
    row.innerHTML = '<span hidden></span><input class="subject-name" placeholder="Subject name"><select></select><select></select><button class="delete-btn" type="button">×</button>';
    const [num,name,credits,grades,remove] = row.children;
    num.textContent = String(i+1).padStart(2,'0');
    for (const [control,label] of [[name,'Subject name'],[credits,'Credits'],[grades,'Grade'],[remove,'Remove subject']])
      control.setAttribute('aria-label',label+' '+(i+1));
    options(credits,[['0','Credits'],...creditOptions.map(v=>[v,v])]);
    options(grades,[['-1','Grade'],...gradeOptions]);
    name.value = subject.name; credits.value = subject.credits; grades.value = subject.grades;
    name.oninput = () => { keepSubject(); subject.name = name.value; remove.disabled = false; changed(); };
    for (const [control,key] of [[grades,'grades'],[credits,'credits']]) control.onchange = () => {
      keepSubject(); remove.disabled = false; subject[key] = control.value;
      if (i === rows.children.length-1 && i < 19 && subject.credits !== '0' && subject.grades !== '-1') {
        sheet.subjects.push(blankSubject()); render(); rows.children[i].children[control === grades ? 3 : 2].focus();
      }
      changed();
    };
    remove.disabled = i >= sheet.subjects.length;
    remove.onclick = () => {
      sheet.subjects.splice(i,1);
      if (!sheet.subjects.length) sheet.subjects.push(blankSubject());
      render(); changed(); rows.children[Math.min(i,sheet.subjects.length-1)].children[1].focus();
    };
    rows.append(row);
  });
  el('prev').value = sheet.prevCGPA; el('completed').value = sheet.prevCredits;
  el('count').textContent = slotCount()+' / 20 rows';
  el('add').disabled = sheet.subjects.length >= 20;
  display();
}
function display() {
  let result;
  try { result = calculate(sheet); } catch { calculated = false; }
  for (const key of ['cgpa', 'gpa']) {
    const value = calculated ? result?.[key].toFixed(2) : undefined;
    el(key).textContent = value ?? '—';
    el(key).dataset.gradeBand = value === undefined ? '' :
      +value >= 9 ? 'high' : +value >= 8 ? 'good' : +value >= 6 ? 'low' : 'very-low';
  }
  el('credits').textContent = sheet.subjects.reduce((sum,r)=>sum+(r.grades === '-1' ? 0 : Number(r.credits)),0);
  el('calc').classList.toggle('needs-calculation', Boolean(result) && !calculated);
  projectTarget();
}
function changed() {
  worksheetFeedback('');
  calculated = false; display(); el('message').dataset.state = ''; el('message').textContent = ''; persist();
  window.dispatchEvent(new Event('worksheet-edit'));
}
for (const [id,key] of [['prev','prevCGPA'],['completed','prevCredits']]) el(id).oninput = e => {
  sheet[key] = e.target.value; changed();
};
el('calc').onclick = () => {
  el('message').dataset.state = '';
  try { calculate(sheet); calculated = true; display(); persist(); el('message').textContent = 'Results updated.'; animateFeedback(el('cgpa')); animateFeedback(el('gpa')); }
  catch (error) { el('message').dataset.state = 'error'; el('message').textContent = error.message; }
};
el('add').onclick = () => { const count = slotCount(); while (sheet.subjects.length <= count) sheet.subjects.push(blankSubject()); render(); changed(); rows.lastChild.classList.add("added"); rows.lastChild.children[1].focus(); };
options(el('bulk'),gradeOptions);
el('apply').onclick = () => { sheet.subjects.filter(r=>r.name || r.credits !== '0').forEach(r=>r.grades=el('bulk').value); render(); changed(); };
el('resetGrades').onclick = () => { sheet.subjects.forEach(r=>r.grades='-1'); render(); changed(); };
el('clear').onclick = async () => {
  if (await confirmAction('Clear worksheet?', 'This removes all subjects and previous results from this worksheet.', 'Clear worksheet') !== 'accept') return;
  sheet = blankSheet();
  render();
  changed();
};
el('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(sheet,null,2)],{type:'application/json'}));
  link.download = 'vit-gpa.json'; link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
el('import').onclick = () => el('file').click();
function worksheetFeedback(message, error = false) {
  const status = el('worksheet-feedback');
  status.dataset.state = error ? 'error' : '';
  status.textContent = message;
}
el('file').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try { const candidate = decodeSheet(JSON.parse(await file.text())); sheet = candidate; render(); changed(); worksheetFeedback('Worksheet imported.'); }
  catch (error) { worksheetFeedback('Import failed. '+error.message, true); }
  e.target.value = '';
};
function updateThemeControl() {
  resolveTheme();
  const next = preferredTheme === 'dark' ? 'light' : 'dark';
  const label = 'Switch to ' + next + ' theme';
  el('theme-icon').textContent = preferredTheme === 'dark' ? '☾' : '☼';
  el('theme').title = label;
  el('theme').setAttribute('aria-label', label);
  el('theme').onclick = () => {
    preferredTheme = next;
    try { localStorage.setItem(themeKey, next); } catch {}
    updateThemeControl();
  };
}
updateThemeControl();
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return;
  if (e.key === 'Enter') { e.preventDefault(); el('calc').click(); }
  if (e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); el('clear').click(); }
});
restore();

function projectTarget() {
  const subjectCredits = sheet.subjects.reduce((sum, row) => sum + Number(row.credits), 0);
  const linked = el('use-subject-credits').checked;
  el('subject-credit-total').textContent = '(' + subjectCredits + ')';
  el('planned').disabled = linked;
  if (linked) el('planned').value = subjectCredits || '';
  const target = el('target').value.trim(), planned = el('planned').value.trim();
  const output = el('projection');
  const panel = el('planner-result'), note = el('planner-note');
  output.textContent = '—';
  panel.dataset.state = 'empty';
  if (!target || !planned) {
    note.textContent = !target && !planned ? 'Enter your target and planned credits.' :
      !target ? 'Enter your target CGPA.' : 'Enter the credits you plan to take.';
    return;
  }
  const decimal = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
  const prior = sheet.prevCGPA, completed = sheet.prevCredits;
  if (![target,planned].every(v=>decimal.test(v) && Number.isFinite(Number(v))) || +target > 10 || +planned <= 0 ||
      ((prior || completed) && (![prior,completed].every(v=>decimal.test(v) && Number.isFinite(Number(v))) || +prior > 10 || +completed <= 0))) {
    panel.dataset.state = 'error'; note.textContent = 'Use a target from 0 to 10, positive planned credits and a complete pair of previous results.'; return;
  }
  const needed = +target + (+completed / +planned) * (+target - +prior);
  if (needed > 10) {
    panel.dataset.state = 'error';
    note.textContent = 'Even a 10.00 this semester falls short. Lower the target or increase the planned credits.';
    return;
  }
  panel.dataset.state = 'ready';
  output.textContent = (Math.ceil(Math.max(0,needed)*100-1e-9)/100).toFixed(2);
  note.textContent = 'Across '+planned+' credits to reach '+Number(target).toFixed(2)+' overall.';
}
el('use-subject-credits').addEventListener('change', projectTarget);
for (const id of ['target','planned','prev','completed']) el(id).addEventListener('input',projectTarget);

for (const height of [760, 840]) {
  matchMedia('(min-height: '+height+'px)').addEventListener('change', () => {
    if (rows.children.length === slotCount()) return;
    const active = document.activeElement;
    const label = rows.contains(active) && active.getAttribute('aria-label');
    render();
    if (label) rows.querySelector('[aria-label="'+label+'"]')?.focus();
  });
}

function confirmAction(title, message, action, alternate = 'Cancel') {
  const dialog = document.createElement('dialog');
  dialog.className = 'cloud-dialog';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = '<form method="dialog"><h2></h2><p></p><div class="dialog-actions"><button class="btn btn-secondary" value="alternate" autofocus></button><button class="cloud-submit" value="accept"></button></div></form>';
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = message;
  const [cancel, accept] = dialog.querySelectorAll('button');
  cancel.textContent = alternate;
  accept.textContent = action;
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue);
    }, {once:true});
    dialog.showModal();
    animateFeedback(dialog);
  });
}

const toastTimers = {};
function showToast(message, kind = 'success') {
  const toast = el(kind === 'error' ? 'auth-error-toast' : 'auth-toast');
  clearTimeout(toastTimers[kind]);
  toast.textContent = message;
  animateFeedback(toast);
  toastTimers[kind] = setTimeout(() => { toast.textContent = ''; }, kind === 'error' ? 15000 : 5000);
}

function animateFeedback(element) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  window.Motion?.animate(element, {opacity:[0.7,1], transform:['translateY(4px)','translateY(0px)']}, {duration:0.18, ease:'easeOut'});
}

el('planner').addEventListener('toggle', event => {
  if (event.currentTarget.open) animateFeedback(el('planner-result'));
});
