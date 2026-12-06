{
const cfg = window.LGS_CONFIG || {};
const app = document.getElementById('app');
const who = document.getElementById('who');
const toastEl = document.getElementById('toast');
const SUBJECTS = { ingilizce: 'İngilizce', turkce: 'Türkçe' };
const L = ['A', 'B', 'C', 'D'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (msg) => { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), 2600); };
const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
  app.innerHTML = `<div class="card"><h2>Kurulum eksik</h2><p>config.js dosyasına Supabase adresini ve anon anahtarını yazın.</p></div>`;
  throw new Error('config missing');
}
const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

const S = { user: null, profile: null, questions: [], quiz: null, adminTab: 'ekle' };

// status of a question for the current user
const status = q => q.last_chosen == null ? 'new' : q.answer == null ? 'w' : q.last_chosen === q.answer ? 'o' : 'x';

async function loadQuestions() {
  const { data, error } = await sb.rpc('get_questions');
  if (error) { toast('Sorular yüklenemedi: ' + error.message); S.questions = []; return; }
  S.questions = data || [];
}

/* ---------- auth ---------- */
function renderAuth(mode = 'giris') {
  who.innerHTML = '';
  app.innerHTML = `
  <div class="auth card">
    <h1>${mode === 'giris' ? 'Giriş yap' : 'Hesap oluştur'}</h1>
    <p class="muted">İngilizce ve Türkçe dil bilgisi soruları, günlük olarak.</p>
    <form id="authForm">
      ${mode === 'kayit' ? '<label for="aName">Adın</label><input id="aName" autocomplete="name" required>' : ''}
      <label for="aMail">E-posta</label><input id="aMail" type="email" autocomplete="email" required>
      <label for="aPass">Şifre</label><input id="aPass" type="password" minlength="6" autocomplete="${mode === 'giris' ? 'current-password' : 'new-password'}" required>
      <div class="btns"><button class="btn" type="submit">${mode === 'giris' ? 'Giriş yap' : 'Kaydol'}</button>
      <button class="btn ghost" type="button" id="swap">${mode === 'giris' ? 'Hesabım yok' : 'Zaten hesabım var'}</button></div>
    </form>
  </div>`;
  document.getElementById('swap').onclick = () => renderAuth(mode === 'giris' ? 'kayit' : 'giris');
  document.getElementById('authForm').onsubmit = async e => {
    e.preventDefault();
    const email = document.getElementById('aMail').value.trim();
    const password = document.getElementById('aPass').value;
    let res;
    if (mode === 'giris') res = await sb.auth.signInWithPassword({ email, password });
    else res = await sb.auth.signUp({ email, password, options: { data: { display_name: document.getElementById('aName').value.trim() } } });
    if (res.error) return toast(res.error.message);
    if (mode === 'kayit' && !res.data.session) toast('E-postana gelen bağlantıyla hesabını onayla, sonra giriş yap.');
  };
}

async function afterLogin(user) {
  S.user = user;
  const { data } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  S.profile = data || { display_name: user.email, role: 'student' };
  who.innerHTML = `<span>${esc(S.profile.display_name)}</span>
    ${S.profile.role === 'admin' ? '<button class="btn small ghost" id="goAdmin">Yönetim</button>' : ''}
    <button class="btn small ghost" id="logout">Çıkış</button>`;
  document.getElementById('logout').onclick = () => sb.auth.signOut();
  const ga = document.getElementById('goAdmin'); if (ga) ga.onclick = renderAdmin;
  await loadQuestions();
  renderHome();
}

/* ---------- home ---------- */
function bar(list) {
  const n = list.length || 1, c = { o: 0, x: 0, w: 0 };
  list.forEach(q => { const s = status(q); if (c[s] != null) c[s]++; });
  return { c, html: `<div class="bar"><i class="o" style="width:${c.o / n * 100}%"></i><i class="x" style="width:${c.x / n * 100}%"></i><i class="w" style="width:${c.w / n * 100}%"></i></div>` };
}

function renderHome() {
  S.quiz = null;
  const qs = S.questions;
  if (!qs.length) {
    app.innerHTML = `<div class="card empty"><h2>Henüz soru yok</h2><p class="muted">Bugünün soruları eklenince burada görünecek.</p></div>`;
    return;
  }
  const lastDay = qs.reduce((m, q) => q.day > m ? q.day : m, qs[0].day);
  const dayQs = qs.filter(q => q.day === lastDay);
  const dayLeft = dayQs.filter(q => status(q) === 'new').length;
  const wrong = qs.filter(q => status(q) === 'x');
  const pending = qs.filter(q => status(q) === 'w').length;

  const panels = Object.entries(SUBJECTS).map(([key, name]) => {
    const sq = qs.filter(q => q.subject === key);
    const topics = [...new Set(sq.map(q => q.topic))];
    const b = bar(sq);
    return `<section class="card subj"><h2>${name}<span>${b.c.o} doğru · ${sq.length} soru</span></h2>
      ${topics.length ? topics.map(t => {
        const tq = sq.filter(q => q.topic === t), tb = bar(tq);
        const done = tq.filter(q => status(q) !== 'new').length;
        return `<button class="row" data-subj="${key}" data-topic="${esc(t)}"><div class="rtop"><span class="rname">${esc(t)}</span><span class="n">${done}/${tq.length}</span></div>${tb.html}</button>`;
      }).join('') : '<p class="muted">Bu derste henüz soru yok.</p>'}
    </section>`;
  }).join('');

  app.innerHTML = `
  <div class="stack">
    <section class="today">
      <div><h2>${fmtDay(lastDay)}</h2>
      <p>${dayQs.length} soru · ${dayLeft ? dayLeft + ' tanesi çözülmedi' : 'hepsi çözüldü'}</p></div>
      <button class="btn" id="startDay">${dayLeft ? 'Başla' : 'Tekrar çöz'}</button>
    </section>
    <div class="grid2">${panels}</div>
    <div class="legend"><span><b style="background:var(--ok)"></b>Doğru</span><span><b style="background:var(--bad)"></b>Yanlış</span><span><b style="background:var(--wait)"></b>Cevap anahtarı bekleniyor</span></div>
    <div class="btns">
      <button class="btn ghost" id="startWrong" ${wrong.length ? '' : 'disabled'}>Yanlışlarımı tekrar çöz (${wrong.length})</button>
    </div>
    ${pending ? `<p class="muted small">${pending} sorunun cevap anahtarı henüz eklenmedi. Eklenince sonuçlar kendiliğinden güncellenir.</p>` : ''}
  </div>`;
  document.getElementById('startDay').onclick = () => startQuiz(fmtDay(lastDay), dayLeft ? dayQs.filter(q => status(q) === 'new') : dayQs);
  document.getElementById('startWrong').onclick = () => startQuiz('Yanlışlarım', wrong);
  app.querySelectorAll('.row').forEach(r => r.onclick = () => {
    const tq = qs.filter(q => q.subject === r.dataset.subj && q.topic === r.dataset.topic);
    const fresh = tq.filter(q => status(q) === 'new');
    startQuiz(`${SUBJECTS[r.dataset.subj]} · ${r.dataset.topic}`, fresh.length ? fresh : tq);
  });
}

/* ---------- quiz ---------- */
function startQuiz(title, list) {
  if (!list.length) return toast('Burada çözülecek soru yok.');
  S.quiz = { title, list: list.map(q => q.id), i: 0, sel: null, res: {} };
  renderQuestion();
}

function renderQuestion() {
  const z = S.quiz, q = S.questions.find(x => x.id === z.list[z.i]);
  const r = z.res[q.id];
  const track = z.list.map((id, k) => {
    const rr = z.res[id];
    const cls = rr ? (rr.correct == null ? 'w' : rr.correct ? 'o' : 'x') : '';
    return `<span class="${cls} ${k === z.i ? 'cur' : ''}"></span>`;
  }).join('');
  const opts = q.options.map((o, k) => {
    let cls = '';
    if (r) { if (r.answer === k) cls = 'right'; else if (r.chosen === k && r.answer != null) cls = 'wrong'; else if (r.chosen === k) cls = 'sel'; }
    else if (z.sel === k) cls = 'sel';
    return `<button class="opt ${cls}" data-k="${k}" ${r ? 'disabled' : ''}><span class="bub">${L[k]}</span><span>${esc(o)}</span></button>`;
  }).join('');
  let verdict = '';
  if (r) {
    if (r.correct == null) verdict = `<div class="verdict wait"><b>İşaretlendi.</b><p>Cevap anahtarı eklenince doğru mu yanlış mı burada göreceksin.</p></div>`;
    else verdict = `<div class="verdict ${r.correct ? 'ok' : 'bad'}"><b>${r.correct ? 'Doğru!' : `Yanlış. Doğru cevap ${L[r.answer]}.`}</b>${r.explanation ? `<p>${esc(r.explanation)}</p>` : ''}</div>`;
  }
  const last = z.i === z.list.length - 1;
  app.innerHTML = `
  <article class="sheet">
    <div class="sheet-head"><span>${esc(SUBJECTS[q.subject])} · ${esc(q.topic)}</span><span>${z.i + 1}/${z.list.length}</span></div>
    <div class="track" aria-hidden="true">${track}</div>
    <div class="q">${esc(q.prompt)}${q.image_url ? `<img src="${esc(q.image_url)}" alt="Soru görseli">` : ''}</div>
    <div class="opts">${opts}</div>
    ${verdict}
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${r ? `<button class="btn" id="next">${last ? 'Sonucu gör' : 'Sonraki soru'}</button>`
          : `<button class="btn" id="submit" ${z.sel == null ? 'disabled' : ''}>İşaretle</button>`}
    </div>
  </article>`;
  app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => { z.sel = +b.dataset.k; renderQuestion(); });
  document.getElementById('quit').onclick = () => renderHome();
  const sub = document.getElementById('submit');
  if (sub) sub.onclick = async () => {
    sub.disabled = true;
    const { data, error } = await sb.rpc('submit_answer', { q_id: q.id, choice: z.sel });
    if (error) { sub.disabled = false; return toast('Kaydedilemedi: ' + error.message); }
    z.res[q.id] = { chosen: z.sel, answer: data.answer, correct: data.correct, explanation: data.explanation };
    q.last_chosen = z.sel; q.answer = data.answer; q.explanation = data.explanation;
    renderQuestion();
  };
  const nx = document.getElementById('next');
  if (nx) nx.onclick = () => { if (last) renderSummary(); else { z.i++; z.sel = null; renderQuestion(); } };
  window.scrollTo({ top: 0 });
}

function renderSummary() {
  const z = S.quiz, rs = Object.values(z.res);
  const o = rs.filter(r => r.correct === true).length, x = rs.filter(r => r.correct === false).length, w = rs.filter(r => r.correct == null).length;
  app.innerHTML = `
  <div class="card">
    <h1>${esc(z.title)}</h1>
    <p class="muted">${rs.length} soru çözüldü.</p>
    <div class="score"><div class="o"><b>${o}</b>doğru</div><div class="x"><b>${x}</b>yanlış</div><div class="w"><b>${w}</b>bekliyor</div></div>
    ${x ? '<p>Yanlışlarını ana sayfadaki "Yanlışlarımı tekrar çöz" ile yeniden deneyebilirsin.</p>' : ''}
    <div class="btns"><button class="btn" id="home">Ana sayfa</button></div>
  </div>`;
  document.getElementById('home').onclick = renderHome;
}

/* ---------- admin ---------- */
function parseTSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === '\t') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
const norm = s => String(s || '').trim().toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ü/g, 'u').replace(/ç/g, 'c').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ğ/g, 'g');
const subjOf = s => { const n = norm(s); return n.startsWith('ing') ? 'ingilizce' : n.startsWith('tur') ? 'turkce' : null; };
const letterOf = s => { const i = L.indexOf(String(s || '').trim().toUpperCase()); return i < 0 ? null : i; };

function rowsToQuestions(rows, day) {
  if (rows.length && norm(rows[0][0]) === 'ders') rows = rows.slice(1);
  return rows.map(r => {
    const [ders, konu, soru, a, b, c, d, cevap, aciklama, resim] = r.map(x => (x || '').trim());
    const errs = [];
    const subject = subjOf(ders); if (!subject) errs.push('ders İngilizce ya da Türkçe olmalı');
    if (!konu) errs.push('konu boş');
    if (!soru) errs.push('soru boş');
    if (![a, b, c, d].every(Boolean)) errs.push('4 şık gerekli');
    const answer = cevap ? letterOf(cevap) : null;
    if (cevap && answer == null) errs.push('cevap A, B, C ya da D olmalı');
    return { q: { day, subject, topic: konu, prompt: soru, options: [a, b, c, d], answer, explanation: aciklama || null, image_url: resim || null }, errs };
  });
}

async function renderAdmin() {
  const t = S.adminTab;
  app.innerHTML = `
  <div class="stack">
    <div class="btns" style="margin:0"><button class="btn ghost small" id="back">← Ana sayfa</button></div>
    <h1>Yönetim</h1>
    <div class="tabs" role="group">
      <button data-t="ekle" aria-pressed="${t === 'ekle'}">Soru ekle</button>
      <button data-t="cevap" aria-pressed="${t === 'cevap'}">Cevap anahtarı</button>
      <button data-t="ilerleme" aria-pressed="${t === 'ilerleme'}">İlerleme</button>
    </div>
    <div id="pane"><p class="muted">Yükleniyor…</p></div>
  </div>`;
  document.getElementById('back').onclick = async () => { await loadQuestions(); renderHome(); };
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { S.adminTab = b.dataset.t; renderAdmin(); });
  const pane = document.getElementById('pane');
  if (t === 'ekle') adminAdd(pane); else if (t === 'cevap') adminKey(pane); else adminProgress(pane);
}

function adminAdd(pane) {
  pane.innerHTML = `
  <div class="card">
    <p>Excel ya da Google Sheets'te soruları seçip kopyala, aşağıya yapıştır. Sütun sırası:<br>
    <b>ders · konu · soru · A · B · C · D · cevap · açıklama · resim adresi</b><br>
    <span class="muted small">Cevap ve açıklama boş kalabilir, sonra "Cevap anahtarı" sekmesinden eklenir. Resim adresi isteğe bağlı.</span></p>
    <label for="day">Hangi günün soruları</label><input id="day" type="date" value="${todayStr()}">
    <label for="paste">Sorular</label><textarea id="paste" placeholder="Türkçe&#9;Fiilimsiler&#9;Hangisinde isim-fiil vardır?&#9;…"></textarea>
    <div class="btns"><button class="btn ghost" id="preview">Önizle</button><button class="btn" id="save" disabled>Kaydet</button></div>
    <div id="pv"></div>
  </div>`;
  let parsed = [];
  const save = document.getElementById('save');
  document.getElementById('preview').onclick = () => {
    parsed = rowsToQuestions(parseTSV(document.getElementById('paste').value), document.getElementById('day').value || todayStr());
    const bad = parsed.filter(p => p.errs.length).length;
    document.getElementById('pv').innerHTML = parsed.length ? `
      <p>${parsed.length} soru okundu${bad ? `, <b style="color:var(--bad)">${bad} tanesinde hata var</b>` : ''}.</p>
      <div class="scroll"><table><thead><tr><th>#</th><th>Ders</th><th>Konu</th><th>Soru</th><th>Cevap</th><th>Durum</th></tr></thead><tbody>
      ${parsed.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(SUBJECTS[p.q.subject] || '?')}</td><td>${esc(p.q.topic)}</td><td>${esc(p.q.prompt.slice(0, 80))}</td><td>${p.q.answer == null ? '–' : L[p.q.answer]}</td><td class="${p.errs.length ? 'err' : ''}">${p.errs.length ? esc(p.errs.join(', ')) : 'Tamam'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Yapıştırılan metinde soru bulunamadı.</p>';
    save.disabled = !parsed.length || bad > 0;
  };
  save.onclick = async () => {
    save.disabled = true;
    const { error } = await sb.from('questions').insert(parsed.map(p => p.q));
    if (error) { save.disabled = false; return toast('Kaydedilemedi: ' + error.message); }
    toast(`${parsed.length} soru eklendi.`);
    document.getElementById('paste').value = ''; document.getElementById('pv').innerHTML = '';
  };
}

async function adminKey(pane) {
  const { data, error } = await sb.from('questions').select('id,day,subject,topic,prompt,options,answer,explanation').order('day', { ascending: false }).order('id').limit(300);
  if (error) { pane.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  const showAll = pane.dataset.all === '1';
  const list = showAll ? data : data.filter(q => q.answer == null);
  pane.innerHTML = `
  <div class="card">
    <p>${data.filter(q => q.answer == null).length} sorunun cevabı eksik. Harfe dokun, istersen açıklama yaz, sonra kaydet.</p>
    <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="all" style="width:auto" ${showAll ? 'checked' : ''}> Cevabı girilmiş soruları da göster</label>
    ${list.length ? list.map(q => `
      <div class="keyrow" data-id="${q.id}">
        <div class="small muted">${esc(fmtDay(q.day))} · ${esc(SUBJECTS[q.subject])} · ${esc(q.topic)}</div>
        <div>${esc(q.prompt.slice(0, 160))}</div>
        <div class="letters">${L.map((l, k) => `<button data-k="${k}" aria-pressed="${q.answer === k}" title="${esc(q.options[k])}">${l}</button>`).join('')}</div>
        <label for="ex${q.id}" class="small">Açıklama</label><input id="ex${q.id}" value="${esc(q.explanation || '')}">
        <div class="btns" style="margin-top:8px"><button class="btn small" data-save>Kaydet</button></div>
      </div>`).join('') : '<p class="muted">Eksik cevap yok.</p>'}
  </div>`;
  document.getElementById('all').onchange = e => { pane.dataset.all = e.target.checked ? '1' : ''; adminKey(pane); };
  pane.querySelectorAll('.keyrow').forEach(row => {
    let pick = data.find(q => q.id === +row.dataset.id).answer;
    row.querySelectorAll('.letters button').forEach(b => b.onclick = () => {
      pick = +b.dataset.k;
      row.querySelectorAll('.letters button').forEach(x => x.setAttribute('aria-pressed', x === b));
    });
    row.querySelector('[data-save]').onclick = async () => {
      if (pick == null) return toast('Önce bir harf seç.');
      const { error } = await sb.from('questions').update({ answer: pick, explanation: row.querySelector('input').value.trim() || null }).eq('id', +row.dataset.id);
      if (error) return toast('Kaydedilemedi: ' + error.message);
      toast('Kaydedildi.');
    };
  });
}

async function adminProgress(pane) {
  const [p, a, q] = await Promise.all([
    sb.from('profiles').select('id,display_name,role'),
    sb.from('attempts').select('user_id,question_id,chosen,created_at').order('created_at', { ascending: false }).limit(5000),
    sb.from('questions').select('id,subject,answer')
  ]);
  if (p.error || a.error || q.error) { pane.innerHTML = `<p>Veriler okunamadı.</p>`; return; }
  const qm = new Map(q.data.map(x => [x.id, x]));
  const students = p.data.filter(x => x.role === 'student');
  pane.innerHTML = students.length ? students.map(s => {
    const latest = new Map();
    a.data.filter(x => x.user_id === s.id).forEach(x => { if (!latest.has(x.question_id)) latest.set(x.question_id, x); });
    const rows = Object.entries(SUBJECTS).map(([k, name]) => {
      const mine = [...latest.values()].filter(x => qm.get(x.question_id)?.subject === k);
      const total = q.data.filter(x => x.subject === k).length;
      const o = mine.filter(x => qm.get(x.question_id).answer === x.chosen).length;
      const w = mine.filter(x => qm.get(x.question_id).answer == null).length;
      return `<tr><td>${name}</td><td>${mine.length}/${total}</td><td>${o}</td><td>${mine.length - o - w}</td><td>${w}</td></tr>`;
    }).join('');
    const lastAt = a.data.find(x => x.user_id === s.id)?.created_at;
    return `<div class="card" style="margin-bottom:16px"><h2>${esc(s.display_name)}</h2>
      <p class="muted small">Son çalışma: ${lastAt ? new Date(lastAt).toLocaleString('tr-TR') : 'henüz yok'}</p>
      <div class="scroll"><table><thead><tr><th>Ders</th><th>Çözülen</th><th>Doğru</th><th>Yanlış</th><th>Bekleyen</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }).join('') : '<div class="card"><p class="muted">Henüz öğrenci hesabı yok. Kardeşin uygulamada "Hesabım yok" ile kaydolunca burada görünür.</p></div>';
}

/* ---------- boot ---------- */
sb.auth.onAuthStateChange((event, session) => {
  if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
    if (session?.user) { if (S.user?.id !== session.user.id) { S.user = session.user; setTimeout(() => afterLogin(session.user), 0); } }
    else { S.user = null; renderAuth(); }
  }
});
}
