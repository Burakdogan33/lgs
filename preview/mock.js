// Önizleme için sahte Supabase: veriler yalnızca bu sayfada, bellekte durur.
window.LGS_CONFIG = { supabaseUrl: 'preview', supabaseAnonKey: 'preview' };
(() => {
  const ME = 'u-admin', KID = 'u-kid';
  const MD = Math.floor((new Date(new Date().toLocaleDateString('sv') + 'T00:00') - new Date('2026-12-07T00:00')) / 864e5) + 1;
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
    metro_words: [
      { day: MD - 1, "id": 3000, "slot": "sabah", "position": 0, "unit": "Friendship", "word": "invite", "meaning": "davet etmek", "example_en": "I want to invite you to my party.", "example_tr": "Seni partime davet etmek istiyorum."},
      { day: MD - 1, "id": 3001, "slot": "sabah", "position": 1, "unit": "Friendship", "word": "invitation", "meaning": "davet, davetiye", "example_en": "Thanks for the invitation.", "example_tr": "Davet için teşekkürler."},
      { day: MD - 1, "id": 3002, "slot": "sabah", "position": 2, "unit": "Friendship", "word": "accept", "meaning": "kabul etmek", "example_en": "She accepted my invitation.", "example_tr": "Davetimi kabul etti."},
      { day: MD - 1, "id": 3003, "slot": "sabah", "position": 3, "unit": "Friendship", "word": "refuse", "meaning": "reddetmek", "example_en": "He refused to come with us.", "example_tr": "Bizimle gelmeyi reddetti."},
      { day: MD - 1, "id": 3004, "slot": "sabah", "position": 4, "unit": "Friendship", "word": "apologize", "meaning": "özür dilemek", "example_en": "I apologize for being late.", "example_tr": "Geç kaldığım için özür dilerim."},
      { day: MD - 1, "id": 3005, "slot": "sabah", "position": 5, "unit": "Friendship", "word": "excuse", "meaning": "bahane, mazeret", "example_en": "That is not a good excuse.", "example_tr": "Bu iyi bir bahane değil."},
      { day: MD - 1, "id": 3006, "slot": "sabah", "position": 6, "unit": "Friendship", "word": "join", "meaning": "katılmak", "example_en": "Can I join you?", "example_tr": "Size katılabilir miyim?"},
      { day: MD - 1, "id": 3007, "slot": "sabah", "position": 7, "unit": "Friendship", "word": "attend", "meaning": "katılmak (etkinliğe)", "example_en": "I can't attend the meeting.", "example_tr": "Toplantıya katılamam."},
      { day: MD - 1, "id": 3008, "slot": "sabah", "position": 8, "unit": "Friendship", "word": "celebrate", "meaning": "kutlamak", "example_en": "We celebrate my birthday at home.", "example_tr": "Doğum günümü evde kutluyoruz."},
      { day: MD - 1, "id": 3009, "slot": "sabah", "position": 9, "unit": "Friendship", "word": "guest", "meaning": "misafir", "example_en": "We have guests tonight.", "example_tr": "Bu akşam misafirlerimiz var."},
      { day: MD - 1, "id": 3010, "slot": "sabah", "position": 10, "unit": "Friendship", "word": "organize", "meaning": "düzenlemek", "example_en": "We are organizing a picnic.", "example_tr": "Bir piknik düzenliyoruz."},
      { day: MD - 1, "id": 3011, "slot": "sabah", "position": 11, "unit": "Friendship", "word": "busy", "meaning": "meşgul", "example_en": "I'm busy this weekend.", "example_tr": "Bu hafta sonu meşgulüm."},
      { day: MD - 1, "id": 3012, "slot": "aksam", "position": 0, "unit": "Friendship", "word": "reliable", "meaning": "güvenilir", "example_en": "A good friend is reliable.", "example_tr": "İyi bir arkadaş güvenilirdir."},
      { day: MD - 1, "id": 3013, "slot": "aksam", "position": 1, "unit": "Friendship", "word": "honest", "meaning": "dürüst", "example_en": "My best friend is always honest.", "example_tr": "En yakın arkadaşım her zaman dürüsttür."},
      { day: MD - 1, "id": 3014, "slot": "aksam", "position": 2, "unit": "Friendship", "word": "supportive", "meaning": "destekleyici", "example_en": "My sister is very supportive.", "example_tr": "Kız kardeşim çok destekleyicidir."},
      { day: MD - 1, "id": 3015, "slot": "aksam", "position": 3, "unit": "Friendship", "word": "generous", "meaning": "cömert", "example_en": "He is generous; he shares everything.", "example_tr": "O cömerttir, her şeyi paylaşır."},
      { day: MD - 1, "id": 3016, "slot": "aksam", "position": 4, "unit": "Friendship", "word": "selfish", "meaning": "bencil", "example_en": "Selfish people don't share.", "example_tr": "Bencil insanlar paylaşmaz."},
      { day: MD - 1, "id": 3017, "slot": "aksam", "position": 5, "unit": "Friendship", "word": "trust", "meaning": "güvenmek", "example_en": "I trust my best friend.", "example_tr": "En yakın arkadaşıma güvenirim."},
      { day: MD - 1, "id": 3018, "slot": "aksam", "position": 6, "unit": "Friendship", "word": "secret", "meaning": "sır", "example_en": "Can you keep a secret?", "example_tr": "Sır tutabilir misin?"},
      { day: MD - 1, "id": 3019, "slot": "aksam", "position": 7, "unit": "Friendship", "word": "rely on", "meaning": "güvenmek, bel bağlamak", "example_en": "You can rely on me.", "example_tr": "Bana güvenebilirsin."},
      { day: MD - 1, "id": 3020, "slot": "aksam", "position": 8, "unit": "Friendship", "word": "get on well with", "meaning": "iyi anlaşmak", "example_en": "I get on well with my cousin.", "example_tr": "Kuzenimle iyi anlaşırım."},
      { day: MD - 1, "id": 3021, "slot": "aksam", "position": 9, "unit": "Friendship", "word": "share", "meaning": "paylaşmak", "example_en": "We share the same hobbies.", "example_tr": "Aynı hobileri paylaşıyoruz."},
      { day: MD - 1, "id": 3022, "slot": "aksam", "position": 10, "unit": "Friendship", "word": "in common", "meaning": "ortak", "example_en": "We have a lot in common.", "example_tr": "Birçok ortak yönümüz var."},
      { day: MD - 1, "id": 3023, "slot": "aksam", "position": 11, "unit": "Friendship", "word": "break a promise", "meaning": "sözünü tutmamak", "example_en": "A true friend never breaks a promise.", "example_tr": "Gerçek bir arkadaş asla sözünü bozmaz."},
      { day: MD, "id": 3024, "slot": "sabah", "position": 0, "unit": "Teen Life", "word": "teenager", "meaning": "genç (13-19 yaş)", "example_en": "Teenagers love social media.", "example_tr": "Gençler sosyal medyayı sever."},
      { day: MD, "id": 3025, "slot": "sabah", "position": 1, "unit": "Teen Life", "word": "hang out", "meaning": "takılmak, vakit geçirmek", "example_en": "I hang out with my friends at the mall.", "example_tr": "Arkadaşlarımla AVM'de takılırım."},
      { day: MD, "id": 3026, "slot": "sabah", "position": 2, "unit": "Teen Life", "word": "free time", "meaning": "boş zaman", "example_en": "What do you do in your free time?", "example_tr": "Boş zamanında ne yaparsın?"},
      { day: MD, "id": 3027, "slot": "sabah", "position": 3, "unit": "Teen Life", "word": "hobby", "meaning": "hobi", "example_en": "My hobby is drawing.", "example_tr": "Hobim resim çizmek."},
      { day: MD, "id": 3028, "slot": "sabah", "position": 4, "unit": "Teen Life", "word": "prefer", "meaning": "tercih etmek", "example_en": "I prefer tea to coffee.", "example_tr": "Çayı kahveye tercih ederim."},
      { day: MD, "id": 3029, "slot": "sabah", "position": 5, "unit": "Teen Life", "word": "be fond of", "meaning": "düşkün olmak, sevmek", "example_en": "She is fond of reading.", "example_tr": "Okumaya düşkündür."},
      { day: MD, "id": 3030, "slot": "sabah", "position": 6, "unit": "Teen Life", "word": "be keen on", "meaning": "meraklı olmak", "example_en": "He is keen on football.", "example_tr": "Futbola meraklıdır."},
      { day: MD, "id": 3031, "slot": "sabah", "position": 7, "unit": "Teen Life", "word": "be crazy about", "meaning": "bayılmak", "example_en": "I'm crazy about pop music.", "example_tr": "Pop müziğe bayılırım."},
      { day: MD, "id": 3032, "slot": "sabah", "position": 8, "unit": "Teen Life", "word": "can't stand", "meaning": "dayanamamak, hiç sevmemek", "example_en": "I can't stand horror films.", "example_tr": "Korku filmlerine dayanamam."},
      { day: MD, "id": 3033, "slot": "sabah", "position": 9, "unit": "Teen Life", "word": "hate", "meaning": "nefret etmek", "example_en": "I hate waking up early.", "example_tr": "Erken kalkmaktan nefret ederim."},
      { day: MD, "id": 3034, "slot": "sabah", "position": 10, "unit": "Teen Life", "word": "don't mind", "meaning": "sorun etmemek", "example_en": "I don't mind doing the dishes.", "example_tr": "Bulaşık yıkamayı sorun etmem."},
      { day: MD, "id": 3035, "slot": "sabah", "position": 11, "unit": "Teen Life", "word": "enjoy", "meaning": "keyif almak", "example_en": "We enjoy playing chess.", "example_tr": "Satranç oynamaktan keyif alırız."},
      { day: MD, "id": 3036, "slot": "aksam", "position": 0, "unit": "Teen Life", "word": "boring", "meaning": "sıkıcı", "example_en": "This film is boring.", "example_tr": "Bu film sıkıcı."},
      { day: MD, "id": 3037, "slot": "aksam", "position": 1, "unit": "Teen Life", "word": "exciting", "meaning": "heyecan verici", "example_en": "Rafting is very exciting.", "example_tr": "Rafting çok heyecan verici."},
      { day: MD, "id": 3038, "slot": "aksam", "position": 2, "unit": "Teen Life", "word": "relaxing", "meaning": "rahatlatıcı", "example_en": "Listening to music is relaxing.", "example_tr": "Müzik dinlemek rahatlatıcıdır."},
      { day: MD, "id": 3039, "slot": "aksam", "position": 3, "unit": "Teen Life", "word": "never", "meaning": "asla, hiç", "example_en": "I never eat fast food.", "example_tr": "Asla fast food yemem."},
      { day: MD, "id": 3040, "slot": "aksam", "position": 4, "unit": "Teen Life", "word": "rarely", "meaning": "nadiren", "example_en": "She rarely watches TV.", "example_tr": "Nadiren televizyon izler."},
      { day: MD, "id": 3041, "slot": "aksam", "position": 5, "unit": "Teen Life", "word": "sometimes", "meaning": "bazen", "example_en": "I sometimes go to the cinema.", "example_tr": "Bazen sinemaya giderim."},
      { day: MD, "id": 3042, "slot": "aksam", "position": 6, "unit": "Teen Life", "word": "usually", "meaning": "genellikle", "example_en": "We usually have breakfast at 8.", "example_tr": "Genellikle saat 8'de kahvaltı yaparız."},
      { day: MD, "id": 3043, "slot": "aksam", "position": 7, "unit": "Teen Life", "word": "always", "meaning": "her zaman", "example_en": "He always does his homework.", "example_tr": "Her zaman ödevini yapar."},
      { day: MD, "id": 3044, "slot": "aksam", "position": 8, "unit": "Teen Life", "word": "chat", "meaning": "sohbet etmek", "example_en": "I chat with my friends online.", "example_tr": "İnternette arkadaşlarımla sohbet ederim."},
      { day: MD, "id": 3045, "slot": "aksam", "position": 9, "unit": "Teen Life", "word": "argue", "meaning": "tartışmak", "example_en": "My brother and I sometimes argue.", "example_tr": "Kardeşimle bazen tartışırız."},
      { day: MD, "id": 3046, "slot": "aksam", "position": 10, "unit": "Teen Life", "word": "allow", "meaning": "izin vermek", "example_en": "My parents allow me to go out on Sundays.", "example_tr": "Ailem pazar günleri dışarı çıkmama izin veriyor."},
      { day: MD, "id": 3047, "slot": "aksam", "position": 11, "unit": "Teen Life", "word": "pocket money", "meaning": "harçlık", "example_en": "I save my pocket money.", "example_tr": "Harçlığımı biriktiririm."}
    ],
    metro_attempts: [],
    published_tests: [],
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
      lte(k, v) { filters.push(r => r[k] <= v); return b; },
      in(k, vs) { filters.push(r => vs.includes(r[k])); return b; },
      insert(list) { if (!Array.isArray(list)) list = [list]; list.forEach(r => db[table].push({ id: ++qid, user_id: ME, created_at: new Date().toISOString(), ...r })); return ok(null); },
      update(p) { patch = p; return b; },
      delete() { patch = '__del'; return b; },
      maybeSingle() { return b.then(r => ({ data: r.data[0] || null, error: null })); },
      then(res, rej) {
        const hit = db[table].filter(r => filters.every(f => f(r)));
        if (patch === '__del') { db[table] = db[table].filter(r => !hit.includes(r)); return ok(null).then(res, rej); }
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
