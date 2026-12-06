// Önizleme için sahte Supabase: veriler yalnızca bu sayfada, bellekte durur.
window.LGS_CONFIG = { supabaseUrl: 'preview', supabaseAnonKey: 'preview' };
(() => {
  const ME = 'u-admin', KID = 'u-kid';
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let qid = 0;
  const Q = (dd, subject, topic, prompt, options, answer, explanation) => ({ id: ++qid, day: day(dd), subject, topic, prompt, options, answer, explanation, image_url: null });
  const svgQ = (lines) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="${60 + lines.length * 34}"><rect width="100%" height="100%" fill="#fff"/>${lines.map((l, i) => `<text x="24" y="${48 + i * 34}" font-family="Arial" font-size="22" fill="#111">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('')}</svg>`);
  const db = {
    profiles: [{ id: ME, display_name: 'Burak', role: 'admin' }, { id: KID, display_name: 'Kardeşin (örnek)', role: 'student' }],
    questions: [
      Q(1, 'turkce', 'Fiilimsiler', 'Aşağıdaki cümlelerin hangisinde sıfat-fiil kullanılmıştır?', ['Bahçede oynayan çocuklar çok neşeliydi.', 'Ders çalışmadan uyumadı.', 'Yüzmek ona iyi geliyor.', 'Kitabı bitirince bana ver.'], 0, '"Oynayan" sözcüğü -an ekiyle oluşmuş bir sıfat-fiildir ve "çocuklar" ismini niteler.'),
      Q(1, 'turkce', 'Yazım kuralları', 'Aşağıdaki cümlelerin hangisinde yazım yanlışı vardır?', ['Birkaç gün sonra döneceğim.', 'Herşey yolunda gidiyor.', 'Bu akşam hiçbir yere çıkmayacağım.', 'Her gün yürüyüş yapıyor.'], 1, '"Her şey" ayrı yazılır.'),
      Q(1, 'ingilizce', 'Friendship', 'Mia: Would you like to come to my party on Saturday?\nTom: ______ I have to visit my grandparents.', ['Sure, I\'d love to.', 'That sounds great!', 'Sorry, I can\'t.', 'Of course, what time?'], 2, 'Tom bir sebep söyleyerek daveti reddediyor, bu yüzden "Sorry, I can\'t." uygun.'),
      Q(0, 'turkce', 'Cümlenin ögeleri', 'Aşağıdaki cümlelerin hangisinde belirtili nesne vardır?', ['Annem pazardan elma aldı.', 'Kardeşim mektubu postaya verdi.', 'Ali okula erken gitti.', 'Çocuklar parkta oynuyor.'], 1, '"Mektubu" yükleme sorulan "neyi?" sorusunun cevabıdır ve -u eki aldığı için belirtili nesnedir.'),
      { ...Q(0, 'turkce', 'Karışık', '', ['A', 'B', 'C', 'D'], 3, null), image_url: svgQ(['3. Aşağıdaki cümlelerin hangisinde zarf-fiil yoktur?', 'A) Eve gelince seni ararım.', 'B) Gülerek odaya girdi.', 'C) Kapıyı açıp içeri baktı.', 'D) Sevdiğim şarkı çalıyordu.', '(örnek resimli soru)']) },
      { ...Q(0, 'turkce', 'Karışık', '', ['A', 'B', 'C', 'D'], null, null), image_url: svgQ(['4. Hangisi devrik cümledir?', 'A) Gel buraya biraz.', 'B) Akşam eve erken döndük.', 'C) Bu kitabı çok sevdim.', 'D) Annem bize kek yaptı.', '(örnek, cevap anahtarı henüz yok)']) },
      Q(0, 'ingilizce', 'Teen Life', 'I prefer reading books ______ watching TV.', ['than', 'to', 'from', 'with'], null, null),
      Q(0, 'ingilizce', 'Teen Life', 'Kerem: I\'m crazy about basketball, but I can\'t stand doing chores. I don\'t mind listening to pop music.\n\nWhich of the following is TRUE about Kerem?', ['He hates basketball.', 'He enjoys doing chores.', 'He is OK with pop music.', 'He can\'t stand pop music.'], 2, '"I don\'t mind" = sorun etmem, yani pop müzik dinlemek onun için uygun.')
    ],
    vocab: [
      ...[['prefer', 'tercih etmek'], ['reading', 'okumak, okuma'], ['watch', 'izlemek'], ['free time', 'boş zaman'], ['hobby', 'hobi, uğraş']].map(([word, meaning], i) => ({ id: 100 + i, question_id: 7, position: i, word, meaning, source: 'liste' })),
      ...[['be crazy about', 'bir şeye bayılmak'], ['can\'t stand', 'dayanamamak, hiç sevmemek'], ['don\'t mind', 'sorun etmemek'], ['chores', 'ev işleri'], ['enjoy', 'keyif almak']].map(([word, meaning], i) => ({ id: 110 + i, question_id: 8, position: i, word, meaning, source: i === 3 ? 'ek' : 'liste' })),
      ...[['reliable', 'güvenilir'], ['honest', 'dürüst'], ['generous', 'cömert'], ['selfish', 'bencil'], ['supportive', 'destekleyici']].map(([word, meaning], i) => ({ id: 120 + i, question_id: 3, position: i, word, meaning, source: 'liste' }))
    ],
    patterns: [
      {"id": 700, "unit": "Friendship", "position": 0, "topics": ["Friendship"], "grp": "Davet ve öneri", "pattern": "Would you like to ...?", "meaning": "... ister misin? (kibar davet)", "example_en": "Would you like to come to my party?", "example_tr": "Partime gelmek ister misin?", "note": null},
      {"id": 701, "unit": "Friendship", "position": 1, "topics": ["Friendship"], "grp": "Davet ve öneri", "pattern": "Do you want to ...?", "meaning": "... ister misin? (samimi davet)", "example_en": "Do you want to come with me?", "example_tr": "Benimle gelmek ister misin?", "note": null},
      {"id": 702, "unit": "Friendship", "position": 2, "topics": ["Friendship"], "grp": "Davet ve öneri", "pattern": "Why don't we ...?", "meaning": "Neden ... yapmıyoruz? / Hadi ... yapalım (öneri)", "example_en": "Why don't we go to the book fair?", "example_tr": "Neden kitap fuarına gitmiyoruz?", "note": "Soru gibi görünür ama aslında öneridir."},
      {"id": 703, "unit": "Friendship", "position": 3, "topics": ["Friendship"], "grp": "Davet ve öneri", "pattern": "How about / What about ...ing?", "meaning": "... yapmaya ne dersin? (öneri)", "example_en": "How about playing basketball together?", "example_tr": "Birlikte basketbol oynamaya ne dersin?", "note": "Arkasından fiil gelirse -ing alır."},
      {"id": 704, "unit": "Friendship", "position": 4, "topics": ["Friendship"], "grp": "Davet ve öneri", "pattern": "Shall we ...?", "meaning": "... yapalım mı? (öneri)", "example_en": "Shall we go cycling this Sunday?", "example_tr": "Bu pazar bisiklete binelim mi?", "note": null},
      {"id": 705, "unit": "Friendship", "position": 5, "topics": ["Friendship"], "grp": "Davet ve öneri", "pattern": "Let's ...", "meaning": "Hadi ... yapalım. (öneri)", "example_en": "Let's do something different this weekend.", "example_tr": "Bu hafta sonu farklı bir şey yapalım.", "note": null},
      {"id": 706, "unit": "Friendship", "position": 6, "topics": ["Friendship"], "grp": "Davet ve öneri", "pattern": "Are you doing anything on ...?", "meaning": "... günü bir planın var mı?", "example_en": "Are you doing anything on Saturday?", "example_tr": "Cumartesi bir planın var mı?", "note": "Davetten önce sorulur; davet bir sonraki cümlede gelir."},
      {"id": 707, "unit": "Friendship", "position": 7, "topics": ["Friendship"], "grp": "Kabul etme", "pattern": "I'd love to.", "meaning": "Çok isterim. (kabul)", "example_en": "Would you like to come? – I'd love to.", "example_tr": "Gelmek ister misin? – Çok isterim.", "note": "Arkasından \"but\" gelirse ret olur."},
      {"id": 708, "unit": "Friendship", "position": 8, "topics": ["Friendship"], "grp": "Reddetme", "pattern": "I'd love to, but ...", "meaning": "Çok isterdim ama ... (kibar ret)", "example_en": "I'd love to, but I have to study for the exam.", "example_tr": "Çok isterdim ama sınava çalışmam lazım.", "note": "\"but\" gördüysen genelde ret gelir."},
      {"id": 709, "unit": "Friendship", "position": 9, "topics": ["Friendship"], "grp": "Reddetme", "pattern": "I'm sorry, but I can't. / I'm afraid I can't.", "meaning": "Üzgünüm ama gelemem. / Korkarım gelemem. (ret)", "example_en": "I'm afraid I can't. Maybe later.", "example_tr": "Korkarım gelemem. Belki sonra.", "note": null}
    ],
    sentences: [
      { id: 950, question_id: 3, position: 0, tr: 'Büyükannemleri ziyaret etmeliyim.', en: 'I have to visit my grandparents.' },
      { id: 951, question_id: 3, position: 1, tr: 'Partine gelemem.', en: "I can't come to your party." },
      { id: 952, question_id: 7, position: 0, tr: 'Boş zamanımda okumayı tercih ederim.', en: 'I prefer reading in my free time.' },
      { id: 953, question_id: 7, position: 1, tr: 'Hobim film izlemek.', en: 'My hobby is watching films.' }
    ],
    lines: [
      { id: 900, question_id: 3, position: 0, speaker: 'Mia', quote: 'Would you like to come to my party on Saturday?', options: ['Cumartesi partime gelmek ister misin?', 'Cumartesi partiye gittin mi?', 'Cumartesi bana yardım eder misin?', 'Partiyi neden cumartesi yapıyoruz?'], answer: 0 },
      { id: 901, question_id: 3, position: 1, speaker: 'Tom', quote: 'I have to visit my grandparents.', options: ['Büyükannemlere gittim.', 'Büyükannemleri ziyaret etmem gerekiyor.', 'Büyükannem partiye gelecek.', 'Büyükannemi aramalıyım.'], answer: 1 }
    ],
    vocab_attempts: [
      ...[[100, false], [101, true], [102, false], [110, false], [111, true], [120, false]].map(([vocab_id, correct], i) => ({ id: 500 + i, user_id: ME, vocab_id, correct, created_at: new Date(Date.now() - 2 * 864e5).toISOString() })),
      ...[[120, false], [123, false], [123, false], [100, true], [110, false]].map(([vocab_id, correct], i) => ({ id: 600 + i, user_id: KID, vocab_id, correct, created_at: new Date(Date.now() - (i + 1) * 864e5).toISOString() }))
    ],
    attempts: [
      { id: 1, user_id: KID, question_id: 1, chosen: 0, created_at: new Date(Date.now() - 864e5).toISOString() },
      { id: 2, user_id: KID, question_id: 2, chosen: 2, created_at: new Date(Date.now() - 864e5).toISOString() },
      { id: 3, user_id: ME, question_id: 1, chosen: 0, created_at: new Date(Date.now() - 8e7).toISOString() },
      { id: 4, user_id: ME, question_id: 2, chosen: 0, created_at: new Date(Date.now() - 8e7).toISOString() },
      { id: 5, user_id: ME, question_id: 3, chosen: 2, created_at: new Date(Date.now() - 8e7).toISOString() }
    ]
  };
  let nextA = 10;
  const ok = data => Promise.resolve({ data, error: null });
  const latest = (uid, id) => db.attempts.filter(a => a.user_id === uid && a.question_id === id).sort((a, b) => b.created_at < a.created_at ? -1 : 1)[0];
  const rpc = (name, args) => {
    if (name === 'get_questions') return ok(db.questions.map(q => { const a = latest(ME, q.id); return { ...q, has_answer: q.answer != null, last_chosen: a ? a.chosen : null, answer: a ? q.answer : null, explanation: a && q.answer != null ? q.explanation : null }; }));
    if (name === 'submit_answer') {
      const q = db.questions.find(x => x.id === args.q_id);
      db.attempts.push({ id: nextA++, user_id: ME, question_id: q.id, chosen: args.choice, created_at: new Date().toISOString() });
      const c = q.answer == null ? null : q.answer === args.choice;
      if (c === false && args.reveal === false) return ok({ answer: null, correct: false, explanation: null, hint: q.hint || null });
      return ok({ answer: q.answer, correct: c, explanation: q.answer == null ? null : q.explanation, hint: q.hint || null });
    }
  };
  const from = table => {
    let rows = () => db[table].map(r => ({ ...r })), filters = [], patch = null, lim = null;
    const b = {
      select() { return b; }, order() { return b; }, limit(n) { lim = n; return b; },
      eq(k, v) { filters.push(r => r[k] === v); return b; },
      gte(k, v) { filters.push(r => r[k] >= v); return b; },
      in(k, vs) { filters.push(r => vs.includes(r[k])); return b; },
      insert(list) { if (!Array.isArray(list)) list = [list]; list.forEach(r => db[table].push({ id: ++qid, user_id: ME, created_at: new Date().toISOString(), ...r })); return ok(null); },
      update(p) { patch = p; return b; },
      maybeSingle() { return b.then(r => ({ data: r.data[0] || null, error: null })); },
      then(res, rej) {
        const hit = db[table].filter(r => filters.every(f => f(r)));
        if (patch) { hit.forEach(r => Object.assign(r, patch)); return ok(null).then(res, rej); }
        let out = rows().filter(r => filters.every(f => f(r)));
        if (table === 'attempts') out.sort((a, b) => b.created_at < a.created_at ? -1 : 1);
        if (lim) out = out.slice(0, lim);
        return ok(out).then(res, rej);
      }
    };
    return b;
  };
  const user = { id: ME, email: 'onizleme@ornek' };
  const blobs = {};
  const storage = { from: () => ({
    upload: (path, file) => { blobs[path] = URL.createObjectURL(file); return ok({ path }); },
    getPublicUrl: path => ({ data: { publicUrl: blobs[path] } })
  }) };
  window.supabase = { createClient: () => ({
    rpc, from, storage,
    auth: {
      onAuthStateChange(cb) { setTimeout(() => cb('INITIAL_SESSION', { user }), 0); },
      signInWithPassword: () => ok({}), signUp: () => ok({}), signOut: () => ok({})
    }
  }) };
})();
