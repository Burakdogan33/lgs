{
const cfg = window.LGS_CONFIG || {};
const app = document.getElementById('app');
const who = document.getElementById('who');
const toastEl = document.getElementById('toast');
const SUBJECTS = { ingilizce: 'İngilizce', turkce: 'Türkçe', paragraf: 'Paragraf' };
// Turkish-language subjects: step-by-step help instead of dialogue help
// Subjects whose tests burak opens per day in Yönetim > Bugün açık testler (all of them since 2026-12-07)
const GATED = ['ingilizce', 'turkce', 'paragraf'];
const PUB_TARGET = { ingilizce: 2, turkce: null, paragraf: null };
const trLike = q => q.subject === 'turkce' || q.subject === 'paragraf';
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

const S = { user: null, profile: null, questions: [], quiz: null, adminTab: 'yayin' };

// status of a question for the current user
const status = q => q.last_chosen == null ? 'new' : q.answer == null ? (q.has_answer ? 'x' : 'w') : q.last_chosen === q.answer ? 'o' : 'x';

async function loadQuestions() {
  const { data, error } = await sb.rpc('get_questions');
  if (error) { toast('Sorular yüklenemedi: ' + error.message); S.questions = []; return; }
  S.allQuestions = data || [];
  // burak: tests of every subject in GATED are opened per day from Yönetim > Bugün açık testler.
  // Admin sees everything. Old wrong answers stay reachable through the wrong-notebook (built from allQuestions).
  const pub = await sb.from('published_tests').select('subject,topic').eq('day', todayStr());
  S.published = pub.error ? null : new Set((pub.data || []).map(r => r.subject + '|' + r.topic));
  const admin = S.profile?.role === 'admin' && !asStudent();
  S.questions = admin || !S.published ? S.allQuestions
    : S.allQuestions.filter(q => !GATED.includes(q.subject) || S.published.has(q.subject + '|' + q.topic));
  await Promise.all([loadVocabStats(), loadGoal(), loadMetro(), loadUnits()]);
}
// Units (burak 2026-12-07: "ünite ünite gideceğim"): table test_units(subject, topic, unit) groups tests on home and in Yönetim
async function loadUnits() {
  const { data, error } = await sb.from('test_units').select('subject,topic,unit');
  S.units = new Map(error ? [] : (data || []).map(r => [r.subject + '|' + r.topic, r.unit]));
}
const cmpTr = (a, b) => a.localeCompare(b, 'tr', { numeric: true });
// [[unit|null, topics[]], ...] in unit order; tests without a unit come last
function byUnit(subject, topics) {
  const g = new Map();
  topics.forEach(t => { const u = S.units?.get(subject + '|' + t) || null; if (!g.has(u)) g.set(u, []); g.get(u).push(t); });
  return [...g.entries()].sort((a, b) => a[0] == null ? 1 : b[0] == null ? -1 : cmpTr(a[0], b[0]));
}
// Topics stay unique app-wide, so later units store "Ünite N - <folder test name>"; under a unit header the prefix is hidden
const tName = t => t.replace(/^Ünite \d+ - /, '');
const unitHead = (u, groups) => groups.length > 1 || u ? `<h3 class="unit">${esc(u || 'Diğer testler')}</h3>` : '';

/* ---------- daily goal ---------- */
// Daily goals per subject (null = no goal yet). burak: 20 is for English.
const GOALS = { ingilizce: 20, turkce: null, paragraf: null };
const subjOfQ = id => (S.allQuestions || S.questions).find(q => q.id === id)?.subject;
const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
async function loadGoal() {
  const since = new Date(Date.now() - 90 * DAY).toISOString();
  const { data } = await sb.from('attempts').select('question_id,created_at').eq('user_id', S.user.id).gte('created_at', since).limit(10000);
  S.daySolved = {};
  (data || []).forEach(a => (S.daySolved[dayKey(a.created_at)] ||= new Set()).add(a.question_id));
}
const solvedOn = (k, subj) => [...(S.daySolved?.[k] || [])].filter(id => subjOfQ(id) === subj).length;
function goalInfo(subj) {
  const goal = GOALS[subj], today = solvedOn(dayKey(Date.now()), subj);
  let streak = 0, d = new Date();
  if (today < goal) d = new Date(d.getTime() - DAY); // today still counts once the goal is reached
  while (solvedOn(dayKey(d), subj) >= goal) { streak++; d = new Date(d.getTime() - DAY); }
  return { goal, today, streak };
}
function markSolved(qid) {
  const subj = subjOfQ(qid), goal = GOALS[subj], k = dayKey(Date.now());
  const before = solvedOn(k, subj);
  ((S.daySolved ||= {})[k] ||= new Set()).add(qid);
  if (goal && before < goal && solvedOn(k, subj) >= goal) toast(`${SUBJECTS[subj]} günlük hedefi tamam! Bugün ${goal} soru çözdün.`);
}

/* ---------- word history (spaced review) ---------- */
async function loadVocabStats() {
  const [v, a] = await Promise.all([
    sb.from('vocab').select('id,question_id,word,meaning').limit(5000),
    sb.from('vocab_attempts').select('vocab_id,correct,created_at').eq('user_id', S.user.id).order('created_at').limit(20000)
  ]);
  S.vocabAll = v.data || [];
  S.vhist = {};
  (a.data || []).forEach(x => (S.vhist[x.vocab_id] ||= []).push(x));
}
const GAPS = [0, 1, 3, 7, 14, 30]; // days to wait after N correct answers in a row
const DAY = 86400000;
// Words the student has missed at least once and that are due again, grouped by spelling
function dueWords() {
  const groups = new Map();
  (S.vocabAll || []).forEach(w => {
    const k = w.word.trim().toLocaleLowerCase('en');
    const g = groups.get(k) || { w, hist: [] };
    g.hist.push(...(S.vhist?.[w.id] || []));
    groups.set(k, g);
  });
  const now = Date.now(), due = [];
  let tracked = 0;
  groups.forEach(g => {
    const h = g.hist.sort((a, b) => a.created_at < b.created_at ? -1 : 1);
    const misses = h.filter(x => !x.correct).length;
    if (!misses) return;
    tracked++;
    let streak = 0; for (let i = h.length - 1; i >= 0 && h[i].correct; i--) streak++;
    const last = new Date(h[h.length - 1].created_at).getTime();
    if (streak === 0 || now - last >= GAPS[Math.min(streak, GAPS.length - 1)] * DAY) due.push({ ...g.w, misses, streak });
  });
  due.sort((a, b) => a.streak - b.streak || b.misses - a.misses);
  return { due, tracked };
}
function logWord(w, ok) {
  (S.vhist[w.id] ||= []).push({ vocab_id: w.id, correct: ok, created_at: new Date().toISOString() });
  sb.from('vocab_attempts').insert({ vocab_id: w.id, correct: ok }).then(() => {});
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
  await renderWho();
}
// Admin can preview the app as the student sees it (burak 2026-12-07: "Efe'nin gözünden"); own progress, student's open tests
const asStudent = () => S.profile?.role === 'admin' && !!localStorage.getItem('lgs-as-student');
async function renderWho() {
  const admin = S.profile.role === 'admin', st = asStudent();
  who.innerHTML = `<span>${esc(S.profile.display_name)}</span>
    ${admin ? `<button class="btn small ghost" id="asStudent">${st ? 'Yönetici görünümü' : 'Efe gibi gör'}</button>` : ''}
    ${admin && !st ? '<button class="btn small ghost" id="goAdmin">Yönetim</button>' : ''}
    <button class="btn small ghost" id="logout">Çıkış</button>`;
  document.getElementById('logout').onclick = () => sb.auth.signOut();
  const ga = document.getElementById('goAdmin'); if (ga) ga.onclick = renderAdmin;
  const as = document.getElementById('asStudent');
  if (as) as.onclick = () => { st ? localStorage.removeItem('lgs-as-student') : localStorage.setItem('lgs-as-student', '1'); renderWho(); };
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
  const wrong = (S.allQuestions || qs).filter(q => status(q) === 'x');
  const wrongTests = [...new Set(wrong.map(q => q.subject + '|' + q.topic))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
  const { due, tracked } = dueWords();
  const pending = qs.filter(q => status(q) === 'w').length;

  const panels = Object.entries(SUBJECTS).map(([key, name]) => {
    const sq = qs.filter(q => q.subject === key);
    const topics = [...new Set(sq.map(q => q.topic))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
    const b = bar(sq);
    return `<section class="card subj"><h2>${name}<span>${topics.length} test · ${sq.length} soru</span></h2>
      ${topics.length ? byUnit(key, topics).map(([u, ts], _, groups) => unitHead(u, groups) + ts.map(t => {
        const tq = sq.filter(q => q.topic === t), tb = bar(tq);
        const done = tq.filter(q => status(q) !== 'new').length;
        const label = done === tq.length ? `${tb.c.o}/${tq.length} doğru` : done ? `${done}/${tq.length} çözüldü` : `${tq.length} soru`;
        return `<button class="row" data-subj="${key}" data-topic="${esc(t)}"><div class="rtop"><span class="rname">${esc(tName(t))}</span><span class="n">${label}</span></div>${tb.html}</button>`;
      }).join('')).join('') : `<p class="muted">${(S.allQuestions || []).some(q => q.subject === key) ? 'Bugün bu derste açık test yok.' : 'Bu derste henüz soru yok.'}</p>`}
    </section>`;
  }).join('');

  const goalRows = Object.keys(GOALS).filter(k => GOALS[k]).map(k => {
    const g = goalInfo(k);
    return `<div class="goalrow"><div class="rtop"><span class="rname">${SUBJECTS[k]}</span><span class="n">${Math.min(g.today, g.goal)}/${g.goal} soru${g.today >= g.goal ? ' · tamam!' : ''}</span></div>
      <div class="bar"><i class="o" style="width:${Math.min(g.today / g.goal, 1) * 100}%"></i></div>
      <p class="small muted" style="margin:6px 0 0">${g.streak ? `<b class="streak">${g.streak} gün</b> üst üste hedefi tutturdun.` : 'Hedefi her gün tutturursan serin büyür.'}${g.today < g.goal ? ` Bugün ${g.goal - g.today} soru kaldı.` : ''}</p></div>`;
  }).join('');
  app.innerHTML = `
  <div class="stack">
    ${asStudent() ? '<p class="small" style="margin:0;color:var(--wait)">Efe\'nin gözünden bakıyorsun: sadece bugün açık testler görünüyor. Sonuçlar senin hesabına yazılır.</p>' : ''}
    <div class="grid2">${panels}</div>
    <div class="legend"><span><b style="background:var(--ok)"></b>Doğru</span><span><b style="background:var(--bad)"></b>Yanlış</span><span><b style="background:var(--wait)"></b>Cevap anahtarı bekleniyor</span></div>
    ${pending ? `<p class="muted small">${pending} sorunun cevap anahtarı henüz eklenmedi. Eklenince sonuçlar kendiliğinden güncellenir.</p>` : ''}
    ${goalRows ? `<section class="card goal"><h2 style="margin:0 0 8px">Günlük hedef</h2>${goalRows}<p class="small muted" style="margin:8px 0 0">Yanlış defterindeki sorular da sayılır.</p></section>` : ''}
    <section class="today">
      <div><h2>${fmtDay(lastDay)}</h2>
      <p>${dayQs.length} soru · ${dayLeft ? dayLeft + ' tanesi çözülmedi' : 'hepsi çözüldü'}</p></div>
      <button class="btn" id="startDay">${dayLeft ? 'Başla' : 'Tekrar çöz'}</button>
    </section>
    ${metroCard()}
      <section class="card subj"><h2>Kelime ve kural tekrarı<span>${tracked} tanesi takipte</span></h2>
        <p class="small muted">Bilemediğin kelimeler yeniden sorulur. Doğru bildikçe 1, 3, 7 ve 14 gün sonra tekrar gelir; yanlış yaparsan baştan başlar.</p>
        ${due.length ? `<div class="chips">${due.slice(0, 12).map(w => `<span>${esc(w.word)}</span>`).join('')}${due.length > 12 ? `<span>+${due.length - 12}</span>` : ''}</div>
          <div class="btns"><button class="btn" id="startWords">Kelimeleri tekrar et (${Math.min(due.length, 15)})</button></div>`
        : `<p class="muted">${tracked ? 'Bugün tekrar edilecek kelime yok.' : 'Isınmada bilemediğin kelimeler burada birikecek.'}</p>`}
      </section>
    <details class="card subj fold" id="wrongBox"${localStorage.getItem('lgs-wrong-open') ? ' open' : ''}>
      <summary><h2>Yanlış defterim<span>${wrong.length} soru ▾</span></h2></summary>
        ${wrong.length ? `<p class="small muted">Doğru çözdüğün soru defterden çıkar.</p>
          ${wrongTests.map(k => { const [s, t] = k.split('|'); const n = wrong.filter(q => q.subject + '|' + q.topic === k).length;
            return `<button class="row" data-wrong="${esc(k)}"><div class="rtop"><span class="rname">${esc(SUBJECTS[s])} · ${esc(tName(t))}</span><span class="n x">${n} yanlış</span></div></button>`; }).join('')}
          <div class="btns"><button class="btn" id="startWrong">Hepsini tekrar çöz (${wrong.length})</button></div>`
        : '<p class="muted">Defterin boş. Yanlış yaptığın sorular burada toplanır, doğru çözünce çıkar.</p>'}
    </details>
  </div>`;
  const wb = document.getElementById('wrongBox'); wb.ontoggle = () => wb.open ? localStorage.setItem('lgs-wrong-open', '1') : localStorage.removeItem('lgs-wrong-open');
  document.getElementById('startDay').onclick = () => startQuiz(fmtDay(lastDay), dayLeft ? dayQs.filter(q => status(q) === 'new') : dayQs);
  const sw = document.getElementById('startWrong'); if (sw) sw.onclick = () => startQuiz('Yanlış defteri', wrong);
  const sv = document.getElementById('startWords'); if (sv) sv.onclick = () => startReview(due.slice(0, 15));
  app.querySelectorAll('[data-metro]').forEach(b => b.onclick = () => { const [d, sl] = b.dataset.metro.split('|'); startMetro(+d, sl); });
  const mr = document.getElementById('metroRev'); if (mr) mr.onclick = () => startMetro(0, 'tekrar');
  app.querySelectorAll('[data-wrong]').forEach(r => r.onclick = () => {
    const [s, t] = r.dataset.wrong.split('|');
    startQuiz(`Yanlış defteri · ${t}`, wrong.filter(q => q.subject === s && q.topic === t));
  });
  app.querySelectorAll('[data-topic]').forEach(r => r.onclick = () => {
    const tq = qs.filter(q => q.subject === r.dataset.subj && q.topic === r.dataset.topic);
    const fresh = tq.filter(q => status(q) === 'new');
    startQuiz(`${SUBJECTS[r.dataset.subj]} · ${r.dataset.topic}`, fresh.length ? fresh : tq, { pre: true });
  });
}

/* ---------- Metro Sabah / Metro Akşam (daily LGS words) ---------- */
const METRO_START = '2026-12-07', METRO_N = 12;
const SLOTS = { sabah: 'Metro Sabah', aksam: 'Metro Akşam' };
const metroDay = () => Math.floor((new Date(dayKey(new Date()) + 'T00:00') - new Date(METRO_START + 'T00:00')) / DAY) + 1;
async function loadMetro() {
  const today = metroDay();
  const [w, a] = await Promise.all([
    sb.from('metro_words').select('*').lte('day', Math.max(today, 0)).order('day').order('position').limit(5000),
    S.user ? sb.from('metro_attempts').select('word_id,correct,created_at').eq('user_id', S.user.id).order('created_at').limit(20000) : { data: [] }
  ]);
  S.metro = w.data || [];
  S.mlast = {}; S.mseen = new Set();
  (a.data || []).forEach(x => { S.mlast[x.word_id] = x.correct; S.mseen.add(x.word_id); });
}
const metroSession = (d, sl) => (S.metro || []).filter(w => w.day === d && w.slot === sl);
const metroMissed = () => (S.metro || []).filter(w => S.mlast?.[w.id] === false);
function metroCard() {
  const today = metroDay();
  if (!(S.metro || []).length || today < 1) return '';
  const row = (d, sl) => {
    const ws = metroSession(d, sl); if (!ws.length) return '';
    const seen = ws.filter(w => S.mseen.has(w.id)).length, done = seen === ws.length;
    return `<button class="row" data-metro="${d}|${sl}"><div class="rtop"><span class="rname">${SLOTS[sl]}${d === today ? '' : ` · ${fmtDay(dayKey(new Date(METRO_START + 'T12:00').getTime() + (d - 1) * DAY))}`}</span>
      <span class="n ${done ? '' : 'x'}">${done ? 'tamamlandı' : `${ws.length} yeni kelime`}</span></div>
      <span class="small muted">${esc(ws[0].unit || '')}</span></button>`;
  };
  const late = [];
  for (let d = Math.max(1, today - 6); d < today; d++) ['sabah', 'aksam'].forEach(sl => { const ws = metroSession(d, sl); if (ws.length && ws.some(w => !S.mseen.has(w.id))) late.push([d, sl]); });
  const miss = metroMissed().length, todayRows = row(today, 'sabah') + row(today, 'aksam');
  return `<section class="card subj"><h2>Metro kelimeleri<span>Gün ${today}</span></h2>
    <p class="small muted">Her gün sabah ${METRO_N}, akşam ${METRO_N} yeni LGS kelimesi. Önce kartlara bak (🔊 ile dinle), sonra iki kısa test. Yaklaşık 20–30 dakika.</p>
    ${todayRows || '<p class="muted">Bugünün kelimeleri henüz eklenmedi.</p>'}
    ${late.length ? `<p class="small muted" style="margin:10px 0 0">Kaçırdıkların:</p>${late.map(([d, sl]) => row(d, sl)).join('')}` : ''}
    ${miss ? `<div class="btns"><button class="btn ghost" id="metroRev">Bilemediğim metro kelimeleri (${miss})</button></div>` : ''}
  </section>`;
}
// Text-to-speech: pick an English voice (voices load late in Chrome); if the browser stays silent, play an online voice instead
let EN_VOICE = null;
const pickVoice = () => {
  const v = (window.speechSynthesis?.getVoices() || []).filter(x => /^en[-_]/i.test(x.lang));
  EN_VOICE = v.find(x => /en[-_]US/i.test(x.lang) && x.localService) || v.find(x => /en[-_]US/i.test(x.lang)) || v.find(x => x.localService) || v[0] || null;
};
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function sayOnline(text) {
  const a = new Audio('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=' + encodeURIComponent(text.slice(0, 190)));
  a.play().catch(() => toast('Ses çalınamadı. Cihazın sesini ve sessiz modu kontrol et.'));
}
function say(text) {
  // must run synchronously inside the tap: phones block speech/audio started later
  const ss = window.speechSynthesis;
  if (ss && !EN_VOICE) pickVoice();
  if (!ss || !EN_VOICE) return sayOnline(text);
  let started = false;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = EN_VOICE; u.lang = EN_VOICE.lang; u.rate = 0.9;
  u.onstart = () => { started = true; };
  u.onerror = e => { if (!started && e.error !== 'interrupted' && e.error !== 'canceled') { started = true; toast('Ses çalınamadı. Cihazın sesini ve sessiz modu kontrol et.'); } };
  if (ss.speaking || ss.pending) ss.cancel();
  ss.resume();
  ss.speak(u);
}
const head1 = m => String(m).toLocaleLowerCase('tr').split(/[\s,(/]+/)[0];
function metroChoices(w, dir, pool) {
  const key = dir === 'en' ? 'meaning' : 'word', right = w[key];
  const others = shuffle(pool.filter(x => x.id !== w.id && x[key] !== right && head1(x[key]) !== head1(right) && x.word !== w.word));
  const uniq = []; for (const x of others) { if (!uniq.includes(x[key])) uniq.push(x[key]); if (uniq.length === 3) break; }
  return shuffle([right, ...uniq]);
}
function startMetro(d, sl) {
  const fresh = sl === 'tekrar' ? [] : metroSession(d, sl);
  const review = shuffle(metroMissed().filter(w => !fresh.includes(w))).slice(0, sl === 'tekrar' ? 20 : 8);
  const steps = [
    ...fresh.map(w => ({ kind: 'learn', w })),
    ...shuffle(fresh).map(w => ({ kind: 'quiz', dir: 'en', w, phase: 'Anlamı hangisi?' })),
    ...shuffle(fresh).map(w => ({ kind: 'quiz', dir: 'tr', w, phase: 'İngilizcesi hangisi?' })),
    ...review.map(w => ({ kind: 'quiz', dir: 'en', w, phase: 'Tekrar: anlamı hangisi?', rev: true }))
  ];
  if (!steps.length) return toast('Burada kelime yok.');
  S.quiz = null;
  S.mq = { title: sl === 'tekrar' ? 'Metro tekrarı' : SLOTS[sl], steps, i: 0, pick: null, choices: null, res: {}, pool: S.metro };
  renderMetro();
}
function renderMetro() {
  const z = S.mq, st = z.steps[z.i], n = z.steps.length, last = z.i === n - 1;
  const quizSteps = z.steps.filter(x => x.kind === 'quiz');
  const bar = `<div class="sheet-head"><span>${esc(z.title)}</span><span>${z.i + 1}/${n}</span></div>
    <div class="bar" style="margin:0"><i class="o" style="width:${(z.i / n) * 100}%"></i></div>`;
  if (!st) return renderMetroEnd();
  const w = st.w;
  if (st.kind === 'learn') {
    app.innerHTML = `<article class="sheet warm">${bar}
      <div class="kbody"><p class="small muted" style="margin:14px 0 0">Yeni kelime · ${esc(w.unit || '')}</p>
      <h2 class="kalip">${esc(w.word)} <button class="btn ghost sm" id="say" aria-label="Dinle">🔊</button></h2>
      <p class="kmean">${esc(w.meaning)}</p>
      <blockquote class="quote">${esc(w.example_en || '')} <button class="btn ghost sm" id="sayEx" aria-label="Cümleyi dinle">🔊</button><br><span class="muted">${esc(w.example_tr || '')}</span></blockquote></div>
      <div class="sheet-foot"><button class="btn ghost" id="quit">Ana sayfa</button><button class="btn" id="mnext">${z.steps[z.i + 1]?.kind === 'learn' ? 'Sonraki kelime' : 'Teste geç'}</button></div>
    </article>`;
    document.getElementById('say').onclick = () => say(w.word);
    document.getElementById('sayEx').onclick = () => say(w.example_en || w.word);
  } else {
    z.choices ||= metroChoices(w, st.dir, z.pool);
    const right = st.dir === 'en' ? w.meaning : w.word, done = z.pick != null, ok = done && z.choices[z.pick] === right;
    app.innerHTML = `<article class="sheet warm">${bar}
      <div class="word">${esc(st.dir === 'en' ? w.word : w.meaning)}</div>
      <p class="muted small" style="text-align:center;margin:0 16px 10px">${esc(st.phase)}</p>
      <div class="opts">${z.choices.map((m, k) => {
        const cls = !done ? '' : m === right ? 'right' : k === z.pick ? 'wrong' : '';
        return `<button class="opt ${cls}" data-k="${k}" ${done ? 'disabled' : ''}><span class="bub">${L[k]}</span><span>${esc(m)}</span></button>`;
      }).join('')}</div>
      ${done ? `<div class="verdict ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Doğru!' : 'Olmadı.'}</b><p><b>${esc(w.word)}</b>: ${esc(w.meaning)}<br><span class="muted">${esc(w.example_en || '')}</span></p></div>` : ''}
      <div class="sheet-foot"><button class="btn ghost" id="quit">Ana sayfa</button>${done ? `<button class="btn" id="mnext">${last ? 'Bitir' : 'Sonraki'}</button>` : ''}</div>
    </article>`;
    app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => {
      z.pick = +b.dataset.k; const good = z.choices[z.pick] === right;
      z.res[z.i] = good; S.mlast[w.id] = good; S.mseen.add(w.id);
      if (st.dir === 'en' && good) say(w.word);
      sb.from('metro_attempts').insert({ word_id: w.id, correct: good }).then(({ error }) => error && console.warn(error));
      renderMetro();
    });
  }
  document.getElementById('quit').onclick = () => { S.mq = null; renderHome(); };
  const nx = document.getElementById('mnext'); if (nx) nx.onclick = () => { z.i++; z.pick = null; z.choices = null; renderMetro(); };
  window.scrollTo({ top: 0 });
}
function renderMetroEnd() {
  const z = S.mq, qi = z.steps.map((s, k) => k).filter(k => z.steps[k].kind === 'quiz');
  const good = qi.filter(k => z.res[k]).length;
  const miss = [...new Set(qi.filter(k => z.res[k] === false).map(k => z.steps[k].w))];
  app.innerHTML = `<article class="sheet warm">
    <div class="sheet-head"><span>${esc(z.title)} bitti</span><span>${good}/${qi.length}</span></div>
    <div class="kbody"><h2 style="margin:16px 0 8px">${good === qi.length ? 'Hepsini bildin!' : `${good} / ${qi.length} doğru`}</h2>
    ${miss.length ? `<p class="small muted">Bunlar "Bilemediğim metro kelimeleri"ne eklendi, doğru bilince çıkar:</p><ul class="klist">${miss.map(w => `<li><b>${esc(w.word)}</b> ${esc(w.meaning)}</li>`).join('')}</ul>` : ''}</div>
    <div class="sheet-foot"><span></span><button class="btn" id="mdone">Ana sayfa</button></div>
  </article>`;
  document.getElementById('mdone').onclick = () => { S.mq = null; renderHome(); };
}

/* ---------- quiz ---------- */
async function startQuiz(title, list, opt = {}) {
  if (!list.length) return toast('Burada çözülecek soru yok.');
  const ids = list.map(q => q.id);
  const [v, pool, ln, sn, sp] = await Promise.all([
    sb.from('vocab').select('id,question_id,position,word,meaning').in('question_id', ids),
    sb.from('vocab').select('question_id,meaning').limit(3000),
    sb.from('lines').select('id,question_id,position,speaker,quote,options,answer').in('question_id', ids),
    sb.from('sentences').select('id,question_id,position,tr,en').in('question_id', ids),
    sb.from('sentences').select('en').limit(1000)
  ]);
  const sents = {};
  (sn.data || []).sort((a, b) => a.position - b.position).forEach(x => (sents[x.question_id] ||= []).push(x));
  const lines = {};
  (ln.data || []).sort((a, b) => a.position - b.position).forEach(l => (lines[l.question_id] ||= []).push(l));
  const vocab = {};
  (v.data || []).sort((a, b) => a.position - b.position).forEach(w => (vocab[w.question_id] ||= []).push(w));
  // Turkish: burak wants a single rule question per question
  Object.keys(vocab).forEach(id => { if (subjOfQ(+id) === 'turkce') vocab[id] = vocab[id].slice(0, WARM_TR); });
  const meanings = poolBySubject([...(v.data || []), ...(pool.data || [])]);
  S.quiz = { title, list: ids, i: 0, sel: null, res: {}, vocab, meanings, warm: {}, vres: {}, lines, talk: {}, tried: {}, skip: {}, sents, sst: {}, sentPool: [...new Set((sp.data || []).map(x => x.en))] };
  // English (burak 2026-12-08): no warm-up before each question; one block before the test instead
  const eng = list.every(q => q.subject === 'ingilizce');
  S.quiz.noWarm = eng;
  if (eng && opt.pre) {
    const pre = await buildPre(list, vocab, sents);
    if (pre) { S.quiz.pre = pre; return renderPre(); }
  }
  renderQuestion();
}

// Distractor pools per subject, so Turkish rule questions never get English meanings as options
function poolBySubject(rows) {
  const by = {};
  rows.forEach(w => { const k = subjOfQ(w.question_id) || 'ingilizce'; (by[k] ||= new Set()).add(w.meaning); });
  return Object.fromEntries(Object.entries(by).map(([k, set]) => [k, [...set]]));
}
const WARM_TR = 1; // Türkçe kural ısınması: soru başına kaç kural
// Navigation inside a test (burak 2026-12-08): jump between questions, leave one blank (blank stays blank, not wrong)
function goTo(k) { const z = S.quiz; z.i = k; z.sel = null; renderQuestion(); }
function skipQ(q) { const z = S.quiz; z.skip[q.id] = true; nextQ(); }
function nextQ() { const z = S.quiz; if (z.i < z.list.length - 1) goTo(z.i + 1); else renderSummary(); }
const skipBtn = () => `${S.quiz.i > 0 ? `<button class="btn ghost" id="prevq">◀ Önceki</button>` : ''}<button class="btn ghost" id="skip">Boş bırak</button>`;
function bindSkip(q) {
  const b = document.getElementById('skip'); if (b) b.onclick = () => skipQ(q);
  const p = document.getElementById('prevq'); if (p) p.onclick = () => goTo(S.quiz.i - 1);
}
const isTr = w => subjOfQ(w.question_id) === 'turkce';
// Distractors: other meanings from the same subject's lists, shuffled
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function choicesFor(w, z) {
  const pool = z.meanings[subjOfQ(w.question_id) || 'ingilizce'] || [];
  const others = shuffle(pool.filter(m => m !== w.meaning)).slice(0, 3);
  return shuffle([w.meaning, ...others]);
}

// Pre-test block for an English test: 20 words + 10 sentences, from this test first, then the rest of its unit
const PRE_WORDS = 20, PRE_SENTS = 10;
const preKey = topic => `lgs-pre-${S.user?.id}-${topic}-${todayStr()}`;
async function buildPre(list, vocab, sents) {
  const topic = list[0].topic;
  if (localStorage.getItem(preKey(topic))) return null; // already done today for this test
  const unit = S.units?.get('ingilizce|' + topic);
  const unitIds = (S.allQuestions || S.questions).filter(q => q.subject === 'ingilizce' && q.topic !== topic && unit && S.units.get('ingilizce|' + q.topic) === unit).map(q => q.id);
  const testIds = new Set((S.allQuestions || S.questions).filter(q => q.subject === 'ingilizce' && q.topic === topic).map(q => q.id));
  const seen = new Set(), pick = (arr, n, key) => { const out = []; for (const x of arr) { const k = key(x); if (out.length >= n) break; if (!seen.has(k)) { seen.add(k); out.push(x); } } return out; };
  const allV = S.vocabAll || [];
  const own = shuffle(allV.filter(w => testIds.has(w.question_id))), rest = shuffle(allV.filter(w => unitIds.includes(w.question_id)));
  const words = pick([...own, ...rest], PRE_WORDS, w => w.word.toLowerCase());
  let unitS = [];
  if (unitIds.length) { const { data } = await sb.from('sentences').select('id,question_id,tr,en').in('question_id', unitIds); unitS = data || []; }
  const { data: ownS } = await sb.from('sentences').select('id,question_id,tr,en').in('question_id', [...testIds]);
  seen.clear();
  const sl = pick([...shuffle(ownS || []), ...shuffle(unitS)], PRE_SENTS, x => x.en);
  if (!words.length && !sl.length) return null;
  return { topic, words, sents: sl, sentAll: [...new Set([...(ownS || []), ...unitS].map(x => x.en))], phase: words.length ? 'w' : 's', i: 0, pick: null, choices: null, wres: [], sres: [] };
}
function renderPre() {
  const z = S.quiz, P = z.pre, isW = P.phase === 'w', items = isW ? P.words : P.sents, it = items[P.i];
  const lastItem = P.i === items.length - 1;
  if (!P.choices) {
    if (isW) P.choices = choicesFor(it, z);
    else {
      const others = shuffle(P.sentAll.filter(e => e !== it.en));
      const more = shuffle((z.sentPool || []).filter(e => e !== it.en && !others.includes(e)));
      P.choices = shuffle([it.en, ...[...others, ...more].slice(0, 3)]);
    }
  }
  const done = P.pick != null, right = isW ? it.meaning : it.en, ok = done && P.choices[P.pick] === right;
  const res = isW ? P.wres : P.sres;
  app.innerHTML = `
  <article class="sheet warm">
    <div class="sheet-head"><span>Teste hazırlık · ${isW ? 'kelimeler' : 'cümleler'}</span><span>${P.i + 1}/${items.length}</span></div>
    <div class="track" aria-hidden="true">${items.map((x, k) => `<span class="${res[k] == null ? '' : res[k] ? 'o' : 'x'} ${k === P.i ? 'cur' : ''}"></span>`).join('')}</div>
    ${isW ? `<div class="word">${esc(it.word)}</div><p class="muted small" style="text-align:center;margin:0 16px 10px">Anlamı hangisi?</p>`
          : `<p class="talkq" style="margin-top:16px">Bu cümlenin İngilizcesi hangisi?</p><blockquote class="quote">${esc(it.tr)}</blockquote>`}
    <div class="opts">${P.choices.map((m, k) => {
      const cls = !done ? '' : m === right ? 'right' : k === P.pick ? 'wrong' : '';
      return `<button class="opt ${cls}" data-k="${k}" ${done ? 'disabled' : ''}><span class="bub">${L[k]}</span><span>${esc(m)}</span></button>`;
    }).join('')}</div>
    ${done && !isW ? `<div class="verdict ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Doğru!' : 'Olmadı.'}</b><p>${ok ? esc(it.en) : `Doğrusu: ${esc(it.en)}`}</p></div>` : ''}
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${done ? `<button class="btn" id="pnext">${!lastItem ? (isW ? 'Sonraki kelime' : 'Sonraki cümle') : isW && P.sents.length ? 'Cümlelere geç' : 'Teste başla'}</button>` : ''}
    </div>
  </article>`;
  app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => {
    P.pick = +b.dataset.k; res[P.i] = P.choices[P.pick] === right;
    if (isW) { z.vres[it.id] = res[P.i]; logWord(it, res[P.i]); }
    renderPre();
  });
  document.getElementById('quit').onclick = () => renderHome();
  const nx = document.getElementById('pnext');
  if (nx) nx.onclick = () => {
    P.pick = null; P.choices = null;
    if (!lastItem) P.i++;
    else if (isW && P.sents.length) { P.phase = 's'; P.i = 0; }
    else { localStorage.setItem(preKey(P.topic), '1'); delete z.pre; return renderQuestion(); }
    renderPre();
  };
  window.scrollTo({ top: 0 });
}

function renderWarm(q) {
  const z = S.quiz, words = z.vocab[q.id], st = z.warm[q.id] ||= { i: 0, picked: null, choices: null };
  const w = words[st.i];
  st.choices ||= choicesFor(w, z);
  const done = st.picked != null;
  const lastWord = st.i === words.length - 1;
  app.innerHTML = `
  <article class="sheet warm">
    <div class="sheet-head"><span>${isTr(w) ? 'Kural ısınması' : 'Kelime ısınması'} · soru ${z.i + 1}</span><span>${st.i + 1}/${words.length}</span></div>
    <div class="track" aria-hidden="true">${words.map((x, k) => { const r = z.vres[x.id]; return `<span class="${r == null ? '' : r ? 'o' : 'x'} ${k === st.i ? 'cur' : ''}"></span>`; }).join('')}</div>
    <div class="word">${esc(w.word)}</div>
    <p class="muted small" style="text-align:center;margin:0 16px 10px">${isTr(w) ? 'Doğru tanım hangisi?' : 'Anlamı hangisi?'}</p>
    <div class="opts">${st.choices.map((m, k) => {
      let cls = '';
      if (done) { if (m === w.meaning) cls = 'right'; else if (k === st.picked) cls = 'wrong'; }
      return `<button class="opt ${cls}" data-k="${k}" ${done ? 'disabled' : ''}><span class="bub">${L[k]}</span><span>${esc(m)}</span></button>`;
    }).join('')}</div>
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${skipBtn()}
      ${done ? `<button class="btn" id="wnext">${lastWord ? (z.sents[q.id]?.length ? 'Cümle çevirisine geç' : 'Soruya geç') : 'Sonraki kelime'}</button>` : ''}
    </div>
  </article>`;
  app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => {
    st.picked = +b.dataset.k;
    const ok = st.choices[st.picked] === w.meaning;
    z.vres[w.id] = ok;
    logWord(w, ok);
    renderWarm(q);
  });
  document.getElementById('quit').onclick = () => renderHome();
  const nx = document.getElementById('wnext');
  if (nx) nx.onclick = () => { if (lastWord) st.i = 'done'; else { st.i++; st.picked = null; st.choices = null; } renderQuestion(); };
  bindSkip(q);
  window.scrollTo({ top: 0 });
}

function renderQuestion() {
  const z = S.quiz, q = S.questions.find(x => x.id === z.list[z.i]);
  const r = z.res[q.id];
  if (!r && !z.noWarm && z.vocab[q.id]?.length && z.warm[q.id]?.i !== 'done') return renderWarm(q);
  if (!r && !z.noWarm && z.sents[q.id]?.length && !z.sst[q.id]?.done) return renderSent(q);
  // Paragraf (burak 2026-12-07): first only the question stem (stored in prompt), then the full text and options
  if (!r && q.subject === 'paragraf' && q.prompt && !(z.stem ||= {})[q.id]) return renderStem(q);
  const track = z.list.map((id, k) => {
    const rr = z.res[id];
    const cls = rr ? (rr.correct == null ? 'w' : rr.correct ? 'o' : 'x') : z.skip[id] ? 's' : '';
    return `<button class="${cls} ${k === z.i ? 'cur' : ''}" data-go="${k}" title="${k + 1}. soru${!rr && z.skip[id] ? ' (boş)' : ''}"></button>`;
  }).join('');
  const imgOnly = isImageOnly(q);
  const tried = z.tried[q.id];
  const opts = q.options.map((o, k) => {
    let cls = '', off = !!r;
    if (r) { if (r.answer === k) cls = 'right'; else if (r.chosen === k && (r.answer != null || r.pending)) cls = 'wrong'; else if (r.chosen === k) cls = 'sel'; else if (tried === k) cls = 'wrong'; }
    else if (tried === k) { cls = 'wrong'; off = true; }
    else if (z.sel === k) cls = 'sel';
    return `<button class="opt ${cls}" data-k="${k}" ${off ? 'disabled' : ''} aria-label="${L[k]}"><span class="bub">${L[k]}</span>${imgOnly ? '' : `<span>${esc(o)}</span>`}</button>`;
  }).join('');
  let verdict = '';
  if (r) {
    if (r.correct == null) verdict = `<div class="verdict wait"><b>İşaretlendi.</b><p>Cevap anahtarı eklenince doğru mu yanlış mı burada göreceksin.</p></div>`;
    else if (r.pending) verdict = `<div class="verdict bad"><b>Yanlış. Doğru cevabı şimdilik söylemiyorum, ${trLike(q) ? 'adım adım birlikte çözelim' : 'ipuçlarına bak'} ve tekrar dene.</b>${r.hint ? `<p>İpucu: ${esc(r.hint)}</p>` : ''}${z.vocab[q.id]?.length ? `<p class="small">${trLike(q) ? 'Kuralları hatırla:' : 'Bu sorunun kelimeleri:'}</p><div class="chips">${z.vocab[q.id].map(w => `<span>${esc(w.word)} = ${esc(w.meaning)}</span>`).join('')}</div>` : ''}</div>`;
    else verdict = `<div class="verdict ${r.correct ? 'ok' : 'bad'}"><b>${r.correct ? (tried != null ? 'Doğru! İpuçlarıyla buldun.' : 'Doğru!') : `${tried != null ? 'Yine yanlış.' : 'Yanlış.'} Doğru cevap ${L[r.answer]}.`}</b>${r.explanation ? `<p>${esc(r.explanation)}</p>` : ''}${!r.correct && z.vocab[q.id]?.length ? `<p class="small">${trLike(q) ? 'Kuralları bir daha oku:' : 'Bu sorunun kelimelerine bir daha bak:'}</p><div class="chips">${z.vocab[q.id].map(w => `<span>${esc(w.word)} = ${esc(w.meaning)}</span>`).join('')}</div>` : ''}</div>`;
  }
  const last = z.i === z.list.length - 1;
  const blanks = z.list.filter(id => !z.res[id]).length;
  const prevBtn = z.i > 0 ? `<button class="btn ghost" id="prev">◀ Önceki</button>` : '';
  const talkDue = r && r.pending && z.lines[q.id]?.length && !z.talk[q.id]?.done;
  app.innerHTML = `
  <article class="sheet">
    <div class="sheet-head"><span>${esc(SUBJECTS[q.subject])} · ${esc(q.topic)}</span><span>${z.i + 1}/${z.list.length}</span></div>
    <div class="track nav">${track}</div>
    <div class="q">${q.subject === 'paragraf' && q.image_url ? '' : esc(q.prompt)}${q.image_url ? `<img src="${esc(q.image_url)}" alt="Soru ${z.i + 1}">` : ''}</div>
    <div class="opts ${imgOnly ? 'only' : ''}">${opts}</div>
    ${verdict}
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${!r ? skipBtn() : prevBtn}
      ${talkDue ? `<button class="btn" id="talk">${trLike(q) ? 'Adım adım çözelim' : 'Konuşmaları anlayalım'} (${z.lines[q.id].length})</button>`
        : r?.pending ? `<button class="btn" id="retry">Tekrar dene</button>`
        : r ? `<button class="btn" id="next">${last ? (blanks ? 'Testi bitir' : 'Sonucu gör') : 'Sonraki soru'}</button>`
          : `<button class="btn" id="submit" ${z.sel == null ? 'disabled' : ''}>İşaretle</button>`}
    </div>
  </article>`;
  app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => { z.sel = +b.dataset.k; renderQuestion(); });
  document.getElementById('quit').onclick = () => renderHome();
  const sub = document.getElementById('submit');
  if (sub) sub.onclick = async () => {
    sub.disabled = true;
    const reveal = z.tried[q.id] != null;
    const { data, error } = await sb.rpc('submit_answer', { q_id: q.id, choice: z.sel, reveal });
    if (error) { sub.disabled = false; return toast('Kaydedilemedi: ' + error.message); }
    const pending = data.correct === false && data.answer == null;
    delete z.skip[q.id];
    z.res[q.id] = { chosen: z.sel, answer: data.answer, correct: data.correct, explanation: data.explanation, hint: data.hint, pending };
    markSolved(q.id);
    q.last_chosen = z.sel; if (!pending) { q.answer = data.answer; q.explanation = data.explanation; }
    renderQuestion();
  };
  const nx = document.getElementById('next');
  if (nx) nx.onclick = nextQ;
  const pv = document.getElementById('prev');
  if (pv) pv.onclick = () => goTo(z.i - 1);
  app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => goTo(+b.dataset.go));
  bindSkip(q);
  const rt = document.getElementById('retry');
  if (rt) rt.onclick = () => { z.tried[q.id] = r.chosen; delete z.res[q.id]; z.sel = null; renderQuestion(); };
  const tk = document.getElementById('talk');
  if (tk) tk.onclick = () => renderTalk(q);
  window.scrollTo({ top: 0 });
}

// After the word warm-up: pick the English for a simple Turkish sentence (4 choices; distractors = other sentences of the same test)
function renderSent(q) {
  const z = S.quiz, ss = z.sents[q.id], st = z.sst[q.id] ||= { i: 0, pick: null, res: [] };
  const s = ss[st.i], last = st.i === ss.length - 1;
  if (!st.choices) {
    const same = shuffle([...new Set(Object.values(z.sents).flat().map(x => x.en))].filter(e => e !== s.en));
    const rest = shuffle((z.sentPool || []).filter(e => e !== s.en && !same.includes(e)));
    st.choices = shuffle([s.en, ...[...same, ...rest].slice(0, 3)]);
  }
  const done = st.pick != null, ok = done && st.choices[st.pick] === s.en;
  app.innerHTML = `
  <article class="sheet warm">
    <div class="sheet-head"><span>Cümle çevirisi · soru ${z.i + 1}</span><span>${st.i + 1}/${ss.length}</span></div>
    <div class="track" aria-hidden="true">${ss.map((x, k) => `<span class="${st.res[k] == null ? '' : st.res[k] ? 'o' : 'x'} ${k === st.i ? 'cur' : ''}"></span>`).join('')}</div>
    <p class="talkq" style="margin-top:16px">Bu cümlenin İngilizcesi hangisi?</p>
    <blockquote class="quote">${esc(s.tr)}</blockquote>
    <div class="opts">${st.choices.map((m, k) => {
      const cls = !done ? '' : m === s.en ? 'right' : k === st.pick ? 'wrong' : 'dim';
      return `<button class="opt ${cls}" data-k="${k}" ${done ? 'disabled' : ''}><span class="bub">${L[k]}</span><span>${esc(m)}</span></button>`;
    }).join('')}</div>
    ${done ? `<div class="verdict ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Doğru!' : 'Olmadı.'}</b><p>${ok ? esc(s.en) : `Doğrusu: ${esc(s.en)}`}</p></div>` : ''}
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${skipBtn()}
      ${done ? `<button class="btn" id="snext">${last ? 'Soruya geç' : 'Sonraki cümle'}</button>` : ''}
    </div>
  </article>`;
  app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => { st.pick = +b.dataset.k; st.res[st.i] = st.choices[st.pick] === s.en; renderSent(q); });
  document.getElementById('quit').onclick = () => renderHome();
  const nx = document.getElementById('snext');
  if (nx) nx.onclick = () => { if (last) { st.done = true; renderQuestion(); } else { st.i++; st.pick = null; st.choices = null; renderSent(q); } };
  bindSkip(q);
  window.scrollTo({ top: 0 });
}

function renderStem(q) {
  const z = S.quiz;
  app.innerHTML = `
  <article class="sheet warm">
    <div class="sheet-head"><span>${esc(SUBJECTS[q.subject])} · ${esc(q.topic)}</span><span>${z.i + 1}/${z.list.length}</span></div>
    <p class="talkq" style="margin-top:16px">Önce soruyu oku. Metinde neyi arayacağını bil.</p>
    <blockquote class="quote stem">${esc(q.prompt)}</blockquote>
    <p class="small muted" style="margin:8px 16px 0">Şimdi metni bu soruyu aklında tutarak oku.</p>
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${skipBtn()}
      <button class="btn" id="showFull">Metni ve şıkları göster</button>
    </div>
  </article>`;
  document.getElementById('quit').onclick = () => renderHome();
  document.getElementById('showFull').onclick = () => { z.stem[q.id] = true; renderQuestion(); };
  bindSkip(q);
  window.scrollTo({ top: 0 });
}

// After a wrong answer: "Linda ne diyor?" for each speaker in the question
function renderTalk(q) {
  const z = S.quiz, ls = z.lines[q.id], st = z.talk[q.id] ||= { i: 0, picked: null, res: [] };
  const l = ls[st.i], done = st.picked != null, lastLine = st.i === ls.length - 1, tr = trLike(q);
  app.innerHTML = `
  <article class="sheet warm">
    <div class="sheet-head"><span>${tr ? 'Adım adım çözelim' : 'Konuşmaları anlayalım'} · soru ${z.i + 1}</span><span>${st.i + 1}/${ls.length}</span></div>
    <div class="track" aria-hidden="true">${ls.map((x, k) => `<span class="${st.res[k] == null ? '' : st.res[k] ? 'o' : 'x'} ${k === st.i ? 'cur' : ''}"></span>`).join('')}</div>
    ${q.image_url ? `<details class="qpeek"><summary>Soruyu göster</summary><img src="${esc(q.image_url)}" alt="Soru"></details>` : ''}
    ${tr ? `<p class="talkq" style="margin-top:16px">${esc(l.speaker)}</p><blockquote class="quote">${esc(l.quote)}</blockquote>`
         : `<blockquote class="quote"><b>${esc(l.speaker)}:</b> “${esc(l.quote)}”</blockquote><p class="talkq">${esc(l.speaker)} ne diyor?</p>`}
    <div class="opts">${l.options.map((m, k) => {
      let cls = '';
      if (done) { if (k === l.answer) cls = 'right'; else if (k === st.picked) cls = 'wrong'; }
      return `<button class="opt ${cls}" data-k="${k}" ${done ? 'disabled' : ''}><span class="bub">${L[k]}</span><span>${esc(m)}</span></button>`;
    }).join('')}</div>
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${done ? `<button class="btn" id="tnext">${lastLine ? 'Soruya dön ve tekrar dene' : tr ? 'Sonraki adım' : 'Sonraki konuşma'}</button>` : ''}
    </div>
  </article>`;
  app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => { st.picked = +b.dataset.k; st.res[st.i] = st.picked === l.answer; renderTalk(q); });
  document.getElementById('quit').onclick = () => renderHome();
  const nx = document.getElementById('tnext');
  if (nx) nx.onclick = () => { if (lastLine) { st.done = true; renderQuestion(); } else { st.i++; st.picked = null; renderTalk(q); } };
  window.scrollTo({ top: 0 });
}

function renderSummary() {
  const z = S.quiz, rs = Object.values(z.res);
  const o = rs.filter(r => r.correct === true).length, x = rs.filter(r => r.correct === false).length, w = rs.filter(r => r.correct == null).length;
  const firstBlank = z.list.findIndex(id => !z.res[id]), b = z.list.filter(id => !z.res[id]).length;
  const vr = Object.values(z.vres), vo = vr.filter(Boolean).length;
  app.innerHTML = `
  <div class="card">
    <h1>${esc(z.title)}</h1>
    <p class="muted">${z.list.length} sorudan ${rs.length} tanesi cevaplandı${b ? `, ${b} tanesi boş` : ''}.</p>
    <div class="score"><div class="o"><b>${o}</b>doğru</div><div class="x"><b>${x}</b>yanlış</div><div class="s"><b>${b}</b>boş</div>${w ? `<div class="w"><b>${w}</b>bekliyor</div>` : ''}</div>
    ${vr.length ? `<p>Kelimeler: <b>${vr.length} kelimeden ${vo} tanesini</b> bildin.</p>` : ''}
    ${x ? '<p>Yanlışların ana sayfadaki "Yanlış defterim" bölümüne eklendi. Oradan tekrar çözebilirsin.</p>' : ''}
    <div class="btns">${b ? `<button class="btn" id="blank">Boş sorulara dön (${b})</button>` : ''}<button class="btn ${b ? 'ghost' : ''}" id="home">Ana sayfa</button></div>
  </div>`;
  document.getElementById('home').onclick = renderHome;
  const bl = document.getElementById('blank'); if (bl) bl.onclick = () => goTo(firstBlank);
}

/* ---------- word review ---------- */
function startReview(words) {
  if (!words.length) return toast('Tekrar edilecek kelime yok.');
  const meanings = poolBySubject(S.vocabAll || []);
  S.quiz = { review: true, words, i: 0, picked: null, choices: null, res: [], meanings };
  renderReview();
}
function renderReview() {
  const z = S.quiz, w = z.words[z.i];
  z.choices ||= choicesFor(w, z);
  const done = z.picked != null, last = z.i === z.words.length - 1;
  app.innerHTML = `
  <article class="sheet warm">
    <div class="sheet-head"><span>Kelime tekrarı</span><span>${z.i + 1}/${z.words.length}</span></div>
    <div class="track" aria-hidden="true">${z.words.map((x, k) => `<span class="${z.res[k] == null ? '' : z.res[k] ? 'o' : 'x'} ${k === z.i ? 'cur' : ''}"></span>`).join('')}</div>
    <div class="word">${esc(w.word)}</div>
    <p class="muted small" style="text-align:center;margin:0 16px 10px">${isTr(w) ? 'Doğru tanım hangisi?' : 'Anlamı hangisi?'}${w.misses > 1 ? ` · ${w.misses} kez yanlış yapıldı` : ''}</p>
    <div class="opts">${z.choices.map((m, k) => {
      let cls = '';
      if (done) { if (m === w.meaning) cls = 'right'; else if (k === z.picked) cls = 'wrong'; }
      return `<button class="opt ${cls}" data-k="${k}" ${done ? 'disabled' : ''}><span class="bub">${L[k]}</span><span>${esc(m)}</span></button>`;
    }).join('')}</div>
    <div class="sheet-foot">
      <button class="btn ghost" id="quit">Ana sayfa</button>
      ${done ? `<button class="btn" id="wnext">${last ? 'Bitir' : 'Sonraki kelime'}</button>` : ''}
    </div>
  </article>`;
  app.querySelectorAll('.opt:not(:disabled)').forEach(b => b.onclick = () => {
    z.picked = +b.dataset.k;
    const ok = z.choices[z.picked] === w.meaning;
    z.res[z.i] = ok;
    logWord(w, ok);
    renderReview();
  });
  document.getElementById('quit').onclick = () => renderHome();
  const nx = document.getElementById('wnext');
  if (nx) nx.onclick = () => { if (last) renderReviewSummary(); else { z.i++; z.picked = null; z.choices = null; renderReview(); } };
  window.scrollTo({ top: 0 });
}
function renderReviewSummary() {
  const z = S.quiz, ok = z.res.filter(Boolean).length, missed = z.words.filter((w, k) => !z.res[k]);
  app.innerHTML = `
  <div class="card">
    <h1>Kelime tekrarı</h1>
    <div class="score"><div class="o"><b>${ok}</b>bildin</div><div class="x"><b>${missed.length}</b>bilemedin</div><div class="w"><b>${z.words.length}</b>kelime</div></div>
    ${missed.length ? `<p>Bunlar yakında yeniden sorulacak, bir kez daha oku:</p><div class="chips">${missed.map(w => `<span>${esc(w.word)} = ${esc(w.meaning)}</span>`).join('')}</div>` : '<p>Hepsini bildin. Bu kelimeler birkaç gün sonra yeniden sorulacak.</p>'}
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
      <button data-t="yayin" aria-pressed="${t === 'yayin'}">Bugün açık testler</button>
      <button data-t="efe" aria-pressed="${t === 'efe'}">Efe'nin çalışması</button>
      <button data-t="ekle" aria-pressed="${t === 'ekle'}">Soru ekle</button>
      <button data-t="cevap" aria-pressed="${t === 'cevap'}">Cevap anahtarı</button>
      <button data-t="ilerleme" aria-pressed="${t === 'ilerleme'}">İlerleme</button>
      <button data-t="rapor" aria-pressed="${t === 'rapor'}">Haftalık rapor</button>
    </div>
    <div id="pane"><p class="muted">Yükleniyor…</p></div>
  </div>`;
  document.getElementById('back').onclick = async () => { await loadQuestions(); renderHome(); };
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { S.adminTab = b.dataset.t; renderAdmin(); });
  const pane = document.getElementById('pane');
  if (t === 'yayin') adminPublish(pane); else if (t === 'efe') adminStudent(pane); else if (t === 'ekle') adminAdd(pane); else if (t === 'cevap') adminKey(pane); else if (t === 'rapor') adminReport(pane); else adminProgress(pane);
}

// Which English tests the student can open today (rows in published_tests for today's date)
async function adminPublish(pane) {
  const day = todayStr();
  const { data, error } = await sb.from('published_tests').select('subject,topic').eq('day', day);
  if (error) { pane.innerHTML = `<div class="card"><p>Yayın tablosu bulunamadı: ${esc(error.message)}</p></div>`; return; }
  const on = new Set((data || []).map(r => r.subject + '|' + r.topic));
  const section = subj => {
    const all = (S.allQuestions || S.questions).filter(q => q.subject === subj);
    const topics = [...new Set(all.map(q => q.topic))].sort(cmpTr);
    const n = topics.filter(t => on.has(subj + '|' + t)).length, target = PUB_TARGET[subj];
    return `<div class="card">
    <h2 style="margin:0 0 6px">${SUBJECTS[subj]}</h2>
    ${target ? (n > target ? `<p class="small" style="color:var(--bad)">Bugün ${n} test açık (hedef ${target}).</p>` : `<p class="small"><b>${n}/${target}</b> test açık.</p>`) : `<p class="small"><b>${n}</b> test açık.</p>`}
    ${topics.length ? byUnit(subj, topics).map(([u, ts], _, groups) => unitHead(u, groups) + ts.map(t => { const tq = all.filter(q => q.topic === t);
      return `<label class="row pub"><input type="checkbox" data-subj="${subj}" data-pub="${esc(t)}" ${on.has(subj + '|' + t) ? 'checked' : ''}>
        <span class="rname">${esc(tName(t))}</span><span class="n">${tq.length} soru · ${fmtDay(tq[0].day).replace(/ \S+$/, '')}</span></label>`; }).join('')).join('')
      : `<p class="muted">Henüz ${SUBJECTS[subj]} testi yok.</p>`}
  </div>`;
  };
  pane.innerHTML = `<div class="stack"><div class="card"><h2 style="margin:0 0 6px">${fmtDay(day)}</h2>
    <p class="small muted">Efe her derste bugün yalnızca işaretlediğin testleri görür. Seçim sadece bugün için geçerli, yarın yeniden seçersin.</p></div>
    ${GATED.map(section).join('')}</div>`;
  pane.querySelectorAll('[data-pub]').forEach(cb => cb.onchange = async () => {
    cb.disabled = true;
    const topic = cb.dataset.pub, subject = cb.dataset.subj;
    const r = cb.checked
      ? await sb.from('published_tests').insert({ day, subject, topic })
      : await sb.from('published_tests').delete().eq('day', day).eq('subject', subject).eq('topic', topic);
    if (r.error) toast('Kaydedilemedi: ' + r.error.message); else toast(cb.checked ? `${SUBJECTS[subject]} · ${tName(topic)} bugün açık.` : `${SUBJECTS[subject]} · ${tName(topic)} kapatıldı.`);
    adminPublish(pane);
  });
}

// Cevap anahtarı metni: "1-A", "2) c", "3. B", tek başına "D" ya da tek satırda "ABCDA..." olabilir.
function parseKey(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length === 1 && /^[a-dA-D\s,;-]+$/.test(lines[0]) && lines[0].replace(/[^a-dA-D]/g, '').length > 1)
    return [...lines[0].replace(/[^a-dA-D]/g, '').toUpperCase()].map(c => L.indexOf(c));
  return lines.map(l => { const m = l.replace(/^\s*\d+\s*[-.):\s]*\s*/, '').match(/^[a-dA-D]\b/); return m ? L.indexOf(m[0].toUpperCase()) : null; });
}
const readText = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file, 'utf-8'); });
const isImageOnly = q => (!q.prompt || q.subject === 'paragraf') && q.options.every((o, k) => o === L[k]);
const subjOptions = `<option value="ingilizce">İngilizce</option><option value="turkce">Türkçe</option>`;

function adminAdd(pane) {
  const mode = pane.dataset.mode || 'resim';
  pane.innerHTML = `
  <div class="tabs" role="group">
    <button data-m="resim" aria-pressed="${mode === 'resim'}">Resimli sorular</button>
    <button data-m="tablo" aria-pressed="${mode === 'tablo'}">Tablodan yapıştır</button>
  </div><div id="sub"></div>`;
  pane.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { pane.dataset.mode = b.dataset.m; adminAdd(pane); });
  const sub = document.getElementById('sub');
  if (mode === 'resim') adminAddImages(sub); else adminAddTable(sub);
}

function adminAddImages(box) {
  box.innerHTML = `
  <div class="card">
    <p>Soru resimlerini (PNG ya da JPEG) seç. Dosya adına göre sıralanır: <b>1.png, 2.png, 3.png…</b> Cevap anahtarı not defteri dosyasında aynı sırayla olmalı, her satırda bir cevap (ör. <b>1-A</b> ya da sadece <b>A</b>). Cevaplar sonra da eklenebilir.</p>
    <div class="grid2">
      <div><label for="iSubj">Ders</label><select id="iSubj">${subjOptions}</select></div>
      <div><label for="iDay">Hangi günün soruları</label><input id="iDay" type="date" value="${todayStr()}"></div>
    </div>
    <label for="iTopic">Test adı</label><input id="iTopic" placeholder="ör. Fenomen 3 (klasör adı; boş kalırsa Karışık)">
    <label for="iFiles">Soru resimleri</label><input id="iFiles" type="file" accept="image/png,image/jpeg" multiple>
    <label for="iKey">Cevap anahtarı (.txt, isteğe bağlı)</label><input id="iKey" type="file" accept=".txt,text/plain">
    <div id="ipv"></div>
    <div class="btns"><button class="btn" id="iSave" disabled>Yükle ve kaydet</button></div>
  </div>`;
  let files = [], key = [];
  const save = document.getElementById('iSave'), pv = document.getElementById('ipv');
  const refresh = () => {
    if (!files.length) { pv.innerHTML = ''; save.disabled = true; return; }
    const mismatch = key.length && key.length !== files.length;
    pv.innerHTML = `<p>${files.length} resim${key.length ? `, ${key.length} cevap` : ', cevap anahtarı yok (sonra eklenebilir)'}.
      ${mismatch ? `<b style="color:var(--bad)">Sayılar tutmuyor, sırayı kontrol et.</b>` : ''}</p>
      <div class="thumbs">${files.map((f, i) => `<figure><img src="${URL.createObjectURL(f)}" alt=""><figcaption>${i + 1}. ${esc(f.name)} · <b>${key[i] != null && key[i] >= 0 ? L[key[i]] : '–'}</b></figcaption></figure>`).join('')}</div>`;
    save.disabled = false;
  };
  document.getElementById('iFiles').onchange = e => {
    files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
    refresh();
  };
  document.getElementById('iKey').onchange = async e => { const f = e.target.files[0]; key = f ? parseKey(await readText(f)) : []; refresh(); };
  save.onclick = async () => {
    save.disabled = true;
    const subject = document.getElementById('iSubj').value, day = document.getElementById('iDay').value || todayStr();
    const topic = document.getElementById('iTopic').value.trim() || 'Karışık';
    const rows = [];
    for (let i = 0; i < files.length; i++) {
      save.textContent = `Yükleniyor ${i + 1}/${files.length}…`;
      const f = files[i], ext = f.type === 'image/png' ? 'png' : 'jpg';
      const path = `${day}/${subject}/${Date.now()}-${i + 1}.${ext}`;
      const up = await sb.storage.from('sorular').upload(path, f, { contentType: f.type });
      if (up.error) { save.disabled = false; save.textContent = 'Yükle ve kaydet'; return toast(`${f.name} yüklenemedi: ${up.error.message}`); }
      const url = sb.storage.from('sorular').getPublicUrl(path).data.publicUrl;
      rows.push({ day, subject, topic, prompt: '', image_url: url, options: L, answer: key[i] != null && key[i] >= 0 ? key[i] : null, explanation: null });
    }
    const { error } = await sb.from('questions').insert(rows);
    save.textContent = 'Yükle ve kaydet';
    if (error) { save.disabled = false; return toast('Kaydedilemedi: ' + error.message); }
    toast(`${rows.length} soru eklendi.`);
    adminAddImages(box);
  };
}

function adminAddTable(box) {
  box.innerHTML = `
  <div class="card">
    <p>Excel ya da Google Sheets'te soruları seçip kopyala, aşağıya yapıştır. Sütun sırası:<br>
    <b>ders · konu · soru · A · B · C · D · cevap · açıklama · resim adresi</b></p>
    <label for="day">Hangi günün soruları</label><input id="day" type="date" value="${todayStr()}">
    <label for="paste">Sorular</label><textarea id="paste"></textarea>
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
  const { data, error } = await sb.from('questions').select('id,day,subject,topic,prompt,image_url,options,answer,explanation').order('day', { ascending: false }).order('id').limit(500);
  if (error) { pane.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  data.sort((a, b) => a.day === b.day ? a.id - b.id : a.day < b.day ? 1 : -1);
  const vq = await sb.from('vocab').select('question_id,position,word,meaning,source').in('question_id', data.map(q => q.id));
  const vmap = {};
  (vq.data || []).sort((a, b) => a.position - b.position).forEach(w => (vmap[w.question_id] ||= []).push(w));
  const showAll = pane.dataset.all === '1';
  const list = showAll ? data : data.filter(q => q.answer == null);
  const groups = [...new Set(data.map(q => q.day + '|' + q.subject))];
  pane.innerHTML = `
  <div class="card">
    <h2>Not defterinden toplu cevap</h2>
    <p class="small muted">O günün o dersteki soruları eklenme sırasıyla eşleşir. Her satırda bir cevap: <b>1-A</b>, <b>2) C</b> ya da sadece <b>B</b>.</p>
    <label for="kGroup">Gün ve ders</label>
    <select id="kGroup">${groups.map(g => { const [d, s] = g.split('|'); const n = data.filter(q => q.day === d && q.subject === s); return `<option value="${g}">${esc(fmtDay(d))} · ${SUBJECTS[s]} (${n.length} soru, ${n.filter(q => q.answer == null).length} cevapsız)</option>`; }).join('')}</select>
    <label for="kFile">Cevap anahtarı dosyası (.txt)</label><input id="kFile" type="file" accept=".txt,text/plain">
    <label for="kText">ya da buraya yapıştır</label><textarea id="kText" style="min-height:100px"></textarea>
    <p id="kInfo" class="small"></p>
    <div class="btns"><button class="btn" id="kApply" ${groups.length ? '' : 'disabled'}>Cevapları kaydet</button></div>
  </div>
  <div class="card" style="margin-top:16px">
    <h2>Tek tek</h2>
    <p>${data.filter(q => q.answer == null).length} sorunun cevabı eksik.</p>
    <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="all" style="width:auto" ${showAll ? 'checked' : ''}> Cevabı girilmiş soruları da göster</label>
    ${list.length ? list.map(q => `
      <div class="keyrow" data-id="${q.id}">
        <div class="small muted">${esc(fmtDay(q.day))} · ${esc(SUBJECTS[q.subject])} · ${esc(q.topic)}</div>
        ${q.prompt ? `<div>${esc(q.prompt.slice(0, 160))}</div>` : ''}
        ${q.image_url ? `<img class="kimg" src="${esc(q.image_url)}" alt="Soru resmi">` : ''}
        ${vmap[q.id] ? `<div class="chips">${vmap[q.id].map(w => `<span class="${w.source === 'ek' ? 'ek' : ''}">${esc(w.word)} = ${esc(w.meaning)}${w.source === 'ek' ? ' (ek)' : ''}</span>`).join('')}</div>` : ''}
        <div class="letters">${L.map((l, k) => `<button data-k="${k}" aria-pressed="${q.answer === k}" title="${esc(q.options[k])}">${l}</button>`).join('')}</div>
        <label for="ex${q.id}" class="small">Açıklama (isteğe bağlı)</label><input id="ex${q.id}" value="${esc(q.explanation || '')}">
        <div class="btns" style="margin-top:8px"><button class="btn small" data-save>Kaydet</button></div>
      </div>`).join('') : '<p class="muted">Eksik cevap yok.</p>'}
  </div>`;
  const kText = document.getElementById('kText'), kInfo = document.getElementById('kInfo'), kGroup = document.getElementById('kGroup');
  const groupQs = () => { const [d, s] = (kGroup.value || '|').split('|'); return data.filter(q => q.day === d && q.subject === s); };
  const info = () => {
    const key = parseKey(kText.value), n = groupQs().length;
    kInfo.innerHTML = !kText.value.trim() ? '' : key.length === n ? `${key.length} cevap okundu, ${n} soruyla eşleşiyor.` : `<b style="color:var(--bad)">${key.length} cevap okundu ama bu grupta ${n} soru var.</b> Fazlası yok sayılır, eksikler boş kalır.`;
  };
  kText.oninput = info; kGroup.onchange = info;
  document.getElementById('kFile').onchange = async e => { const f = e.target.files[0]; if (f) { kText.value = await readText(f); info(); } };
  document.getElementById('kApply').onclick = async () => {
    const key = parseKey(kText.value), qs = groupQs();
    if (!key.length) return toast('Cevap anahtarı boş.');
    let done = 0;
    for (let i = 0; i < Math.min(key.length, qs.length); i++) {
      if (key[i] == null || key[i] < 0) continue;
      const { error } = await sb.from('questions').update({ answer: key[i] }).eq('id', qs[i].id);
      if (error) return toast('Kaydedilemedi: ' + error.message);
      done++;
    }
    toast(`${done} cevap kaydedildi.`);
    adminKey(pane);
  };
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
  const [p, a, q, va] = await Promise.all([
    sb.from('profiles').select('id,display_name,role'),
    sb.from('attempts').select('user_id,question_id,chosen,created_at').order('created_at', { ascending: false }).limit(5000),
    sb.from('questions').select('id,subject,answer'),
    sb.from('vocab_attempts').select('user_id,correct').limit(20000)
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
    const vm = (va.data || []).filter(x => x.user_id === s.id), vok = vm.filter(x => x.correct).length;
    return `<div class="card" style="margin-bottom:16px"><h2>${esc(s.display_name)}</h2>
      <p class="muted small">Son çalışma: ${lastAt ? new Date(lastAt).toLocaleString('tr-TR') : 'henüz yok'}</p>
      <p class="small">Kelime ısınması: ${vm.length ? `${vm.length} cevaptan ${vok} doğru (%${Math.round(vok / vm.length * 100)})` : 'henüz yok'}</p>
      <div class="scroll"><table><thead><tr><th>Ders</th><th>Çözülen</th><th>Doğru</th><th>Yanlış</th><th>Bekleyen</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }).join('') : '<div class="card"><p class="muted">Henüz öğrenci hesabı yok. Kardeşin uygulamada "Hesabım yok" ile kaydolunca burada görünür.</p></div>';
}

async function adminReport(pane) {
  const since = new Date(Date.now() - 6 * DAY); since.setHours(0, 0, 0, 0);
  const [p, a, q, va, v] = await Promise.all([
    sb.from('profiles').select('id,display_name,role'),
    sb.from('attempts').select('user_id,question_id,chosen,created_at').order('created_at', { ascending: false }).limit(10000),
    sb.from('questions').select('id,subject,topic,answer'),
    sb.from('vocab_attempts').select('user_id,vocab_id,correct,created_at').gte('created_at', since.toISOString()).limit(20000),
    sb.from('vocab').select('id,word,meaning').limit(5000)
  ]);
  if (p.error || a.error || q.error || va.error) { pane.innerHTML = `<p>Veriler okunamadı.</p>`; return; }
  const qm = new Map(q.data.map(x => [x.id, x])), vm = new Map((v.data || []).map(x => [x.id, x]));
  const days = [...Array(7)].map((_, i) => { return new Date(since.getTime() + i * DAY + 12 * 3600000); });
  const dkey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const people = [...p.data].sort((x, y) => (x.role === 'student' ? 0 : 1) - (y.role === 'student' ? 0 : 1));
  const range = `${days[0].toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} – ${days[6].toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}`;
  const cards = people.map(s => {
    const mineAll = a.data.filter(x => x.user_id === s.id);
    const week = mineAll.filter(x => new Date(x.created_at) >= since);
    const vweek = va.data.filter(x => x.user_id === s.id);
    if (s.role !== 'student' && !week.length && !vweek.length) return '';
    const active = new Set([...week, ...vweek].map(x => dkey(new Date(x.created_at))));
    const perDay = {}; week.forEach(x => { if (qm.get(x.question_id)?.subject === 'ingilizce') (perDay[dkey(new Date(x.created_at))] ||= new Set()).add(x.question_id); });
    const GOAL = GOALS.ingilizce, goalDays = days.filter(d => (perDay[dkey(d)]?.size || 0) >= GOAL).length;
    const perTest = new Map();
    week.forEach(x => {
      const qq = qm.get(x.question_id); if (!qq) return;
      const k = `${SUBJECTS[qq.subject]} · ${qq.topic}`, t = perTest.get(k) || { n: 0, o: 0, x: 0 };
      t.n++; if (qq.answer != null) { if (qq.answer === x.chosen) t.o++; else t.x++; }
      perTest.set(k, t);
    });
    const tests = [...perTest.entries()].sort((m, n) => (m[1].o / (m[1].o + m[1].x || 1)) - (n[1].o / (n[1].o + n[1].x || 1)));
    const tot = tests.reduce((m, [, t]) => ({ n: m.n + t.n, o: m.o + t.o, x: m.x + t.x }), { n: 0, o: 0, x: 0 });
    const miss = new Map();
    vweek.filter(x => !x.correct).forEach(x => { const w = vm.get(x.vocab_id); if (!w) return; const k = w.word.toLocaleLowerCase('en'); const m = miss.get(k) || { w, n: 0 }; m.n++; miss.set(k, m); });
    const topMiss = [...miss.values()].sort((m, n) => n.n - m.n).slice(0, 12);
    const vok = vweek.filter(x => x.correct).length;
    const latest = new Map(); mineAll.forEach(x => { if (!latest.has(x.question_id)) latest.set(x.question_id, x); });
    const openWrong = [...latest.values()].filter(x => { const qq = qm.get(x.question_id); return qq && qq.answer != null && qq.answer !== x.chosen; }).length;
    return `<div class="card" style="margin-bottom:16px"><h2>${esc(s.display_name)}${s.role === 'admin' ? ' <span class="muted small">(yönetici)</span>' : ''}</h2>
      <p class="small">7 günün <b>${active.size}</b> gününde çalıştı, <b>${goalDays}</b> gününde İngilizce günlük hedefine (${GOAL} soru) ulaştı.</p>
      <div class="days">${days.map(d => { const n = perDay[dkey(d)]?.size || 0; return `<span class="${n >= GOAL ? 'goal' : active.has(dkey(d)) ? 'on' : ''}" title="${n} soru"><b>${n || ''}</b>${d.toLocaleDateString('tr-TR', { weekday: 'short' })}</span>`; }).join('')}</div>
      <p class="small muted">Yeşil: hedefe ulaştı · açık yeşil: çalıştı ama hedefin altında. Daire içindeki sayı o gün çözülen İngilizce soru.</p>
      <div class="score"><div class="w"><b>${tot.n}</b>soru çözdü</div><div class="o"><b>${tot.o}</b>doğru</div><div class="x"><b>${tot.x}</b>yanlış</div></div>
      ${tests.length ? `<h3>Testlere göre (en zorlandığı üstte)</h3><div class="scroll"><table><thead><tr><th>Test</th><th>Çözülen</th><th>Doğru</th><th>Yanlış</th><th>Başarı</th></tr></thead><tbody>
        ${tests.map(([k, t]) => `<tr><td>${esc(k)}</td><td>${t.n}</td><td>${t.o}</td><td>${t.x}</td><td>${t.o + t.x ? '%' + Math.round(t.o / (t.o + t.x) * 100) : '–'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Bu hafta soru çözmedi.</p>'}
      <h3>Kelimeler</h3>
      <p class="small">${vweek.length ? `${vweek.length} kelime cevabından ${vok} doğru (%${Math.round(vok / vweek.length * 100)}).` : 'Bu hafta kelime çalışmadı.'}</p>
      ${topMiss.length ? `<p class="small">En çok zorlandığı kelimeler:</p><div class="chips">${topMiss.map(m => `<span>${esc(m.w.word)} = ${esc(m.w.meaning)}${m.n > 1 ? ` (${m.n} kez)` : ''}</span>`).join('')}</div>` : ''}
      <p class="small" style="margin-top:12px">Yanlış defterinde şu an <b>${openWrong}</b> soru var.</p></div>`;
  }).join('');
  pane.innerHTML = `<p class="muted small">Son 7 gün: ${range}</p>` + (cards || '<div class="card"><p class="muted">Bu hafta hiç çalışma yok. Kardeşin kaydolup soru çözünce burada görünür.</p></div>');
}

// burak 2026-12-07: today's summary + per-test results of a student (first try / with hint / wrong)
async function adminStudent(pane) {
  const [p, a, q, va, ma] = await Promise.all([
    sb.from('profiles').select('id,display_name,role'),
    sb.from('attempts').select('user_id,question_id,chosen,created_at').order('created_at').limit(20000),
    sb.from('questions').select('id,subject,topic,answer').order('id'),
    sb.from('vocab_attempts').select('user_id,correct,created_at').limit(20000),
    sb.from('metro_attempts').select('user_id,correct,created_at').limit(20000)
  ]);
  if (p.error || a.error || q.error) { pane.innerHTML = '<p>Veriler okunamadı.</p>'; return; }
  const students = p.data.filter(x => x.role === 'student').sort((x, y) => (/^efe$/i.test(y.display_name) ? 1 : 0) - (/^efe$/i.test(x.display_name) ? 1 : 0));
  if (!students.length) { pane.innerHTML = '<div class="card"><p class="muted">Henüz öğrenci hesabı yok.</p></div>'; return; }
  const sid = S.adminStudent && students.some(x => x.id === S.adminStudent) ? S.adminStudent : students[0].id;
  const qm = new Map(q.data.map(x => [x.id, x]));
  const mine = a.data.filter(x => x.user_id === sid && qm.has(x.question_id));
  const today = todayStr(), isToday = x => dayKey(x.created_at) === today;
  // per question: attempts in order → 'o' first try right, 'h' right after a wrong try, 'x' still wrong, 'w' no key yet
  const byQ = new Map(); mine.forEach(x => { (byQ.get(x.question_id) || byQ.set(x.question_id, []).get(x.question_id)).push(x); });
  const verdict = (qq, list) => qq.answer == null ? 'w' : list[0].chosen === qq.answer ? 'o' : list.some(x => x.chosen === qq.answer) ? 'h' : 'x';
  const count = vs => ({ o: vs.filter(v => v === 'o').length, h: vs.filter(v => v === 'h').length, x: vs.filter(v => v === 'x').length });
  // today
  const todayQ = [...new Set(mine.filter(isToday).map(x => x.question_id))];
  const tv = count(todayQ.map(id => verdict(qm.get(id), byQ.get(id))));
  const todayTests = [...new Set(todayQ.map(id => { const qq = qm.get(id); return qq.subject + '|' + qq.topic; }))];
  const acts = [...mine, ...(va.data || []).filter(x => x.user_id === sid), ...(ma.data || []).filter(x => x.user_id === sid)].filter(isToday).map(x => new Date(x.created_at).getTime()).sort((m, n) => m - n);
  let ms = 0; for (let i = 1; i < acts.length; i++) { const g = acts[i] - acts[i - 1]; if (g <= 10 * 60000) ms += g; } // pauses over 10 min don't count
  const mins = Math.round(ms / 60000);
  const mt = (ma.data || []).filter(x => x.user_id === sid && isToday(x)), mok = mt.filter(x => x.correct).length;
  const vt = (va.data || []).filter(x => x.user_id === sid && isToday(x)), vok = vt.filter(x => x.correct).length;
  const fmtT = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const testName = k => { const [sj, tp] = k.split('|'), u = S.units?.get(k); return `${SUBJECTS[sj] || sj} · ${u ? u.split(' · ')[0] + ' · ' : ''}${tName(tp)}`; };
  // per test
  const tests = [...new Set(q.data.map(x => x.subject + '|' + x.topic))].filter(k => q.data.some(x => x.subject + '|' + x.topic === k && byQ.has(x.id)))
    .sort((m, n) => cmpTr(testName(m), testName(n)));
  const testCards = tests.map(k => {
    const qs = q.data.filter(x => x.subject + '|' + x.topic === k);
    const vs = qs.map(x => byQ.has(x.id) ? verdict(x, byQ.get(x.id)) : '');
    const c = count(vs), done = vs.filter(Boolean).length, pts = c.o + c.h / 2;
    const last = Math.max(...qs.filter(x => byQ.has(x.id)).map(x => new Date(byQ.get(x.id).at(-1).created_at).getTime()));
    return `<div class="row" style="cursor:default"><div class="rtop"><span class="rname">${esc(testName(k))}</span><span class="n">${done}/${qs.length} çözüldü · puan ${Math.round(pts / qs.length * 100)}</span></div>
      <div class="qgrid">${vs.map((v, i) => `<span class="${v}" title="${i + 1}. soru: ${{ o: 'ilk denemede doğru', h: 'ipucuyla doğru', x: 'yanlış', w: 'cevap anahtarı yok', '': 'boş' }[v]}">${i + 1}</span>`).join('')}</div>
      <p class="small muted" style="margin:4px 0 0">İlk denemede ${c.o} · ipucuyla ${c.h} · yanlış ${c.x} · son çalışma ${new Date(last).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>`;
  }).join('');
  pane.innerHTML = `<div class="stack">
    ${students.length > 1 ? `<div class="card"><label class="small">Öğrenci <select id="stSel">${students.map(x => `<option value="${x.id}" ${x.id === sid ? 'selected' : ''}>${esc(x.display_name)}</option>`).join('')}</select></label></div>` : ''}
    <div class="card"><h2 style="margin:0 0 6px">Bugün · ${fmtDay(today)}</h2>
      ${todayQ.length || acts.length ? `<div class="score"><div class="w"><b>${todayQ.length}</b>soru</div><div class="o"><b>${tv.o}</b>ilk denemede</div><div class="w"><b>${tv.h}</b>ipucuyla</div><div class="x"><b>${tv.x}</b>yanlış</div></div>
      <p class="small">Çalışma süresi yaklaşık <b>${mins} dk</b>${acts.length ? ` (${fmtT(acts[0])} – ${fmtT(acts.at(-1))})` : ''}. 10 dakikadan uzun aralar sayılmadı.</p>
      ${todayTests.length ? `<p class="small">Çözdüğü testler: ${todayTests.map(k => `<b>${esc(testName(k))}</b>`).join(', ')}</p>` : ''}
      <p class="small">Kelime ısınması: ${vt.length ? `${vt.length} cevaptan ${vok} doğru` : 'yok'} · Metro: ${mt.length ? `${mt.length} cevaptan ${mok} doğru` : 'yok'}</p>`
      : '<p class="muted">Bugün henüz çalışmadı.</p>'}
    </div>
    <div class="card"><h2 style="margin:0 0 6px">Testlere göre</h2>
      <p class="small muted">Kutular soruları gösterir. <b style="color:var(--ok)">Yeşil</b>: ilk denemede doğru, <b style="color:var(--wait)">sarı</b>: ipucundan sonra doğru, <b style="color:var(--bad)">kırmızı</b>: yanlış, boş: boş bıraktı ya da henüz açmadı. Puanda ipucuyla doğru yarım sayılır.</p>
      ${testCards || '<p class="muted">Henüz test çözmedi.</p>'}
    </div></div>`;
  const sel = document.getElementById('stSel'); if (sel) sel.onchange = () => { S.adminStudent = sel.value; adminStudent(pane); };
}

/* ---------- boot ---------- */
sb.auth.onAuthStateChange((event, session) => {
  if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
    if (session?.user) { if (S.user?.id !== session.user.id) { S.user = session.user; setTimeout(() => afterLogin(session.user), 0); } }
    else { S.user = null; renderAuth(); }
  }
});
}
