-- LGS Hazırlık: veritabanı şeması
-- Supabase SQL Editor'da bir kez çalıştırılır.
-- Öğrenci cevap anahtarını göremez: sorular yalnızca fonksiyonlar üzerinden okunur,
-- cevap ve açıklama ancak soru çözüldükten sonra döner.

create extension if not exists pgcrypto;

-- Kullanıcı profilleri ---------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Sorular ---------------------------------------------------------------
create table if not exists public.questions (
  id bigserial primary key,
  day date not null default current_date,          -- hangi günün sorusu
  subject text not null check (subject in ('ingilizce','turkce','paragraf')),
  topic text not null,
  prompt text not null default '',                 -- resimli sorularda boş kalır
  image_url text,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  answer smallint check (answer between 0 and 3),  -- boş olabilir: cevap anahtarı sonra gelir
  explanation text,
  created_at timestamptz not null default now()
);
create index if not exists questions_day_idx on public.questions (day desc);

-- Çözümler --------------------------------------------------------------
create table if not exists public.attempts (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question_id bigint not null references public.questions(id) on delete cascade,
  chosen smallint not null check (chosen between 0 and 3),
  created_at timestamptz not null default now()
);
create index if not exists attempts_user_idx on public.attempts (user_id, question_id, created_at desc);

-- Güvenlik kuralları ----------------------------------------------------
alter table public.profiles enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;

drop policy if exists "profil: kendisi veya yönetici" on public.profiles;
create policy "profil: kendisi veya yönetici" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "sorular: yalnız yönetici" on public.questions;
create policy "sorular: yalnız yönetici" on public.questions
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "çözüm: kendi kaydı" on public.attempts;
create policy "çözüm: kendi kaydı" on public.attempts
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "çözüm: kendi ekler" on public.attempts;
create policy "çözüm: kendi ekler" on public.attempts
  for insert with check (user_id = auth.uid());

-- Öğrencinin kullandığı fonksiyonlar -------------------------------------

-- Soru listesi: cevap yalnızca soru daha önce çözüldüyse döner.
create or replace function public.get_questions()
returns table (
  id bigint, day date, subject text, topic text, prompt text, image_url text,
  options jsonb, has_answer boolean, last_chosen smallint, answer smallint, explanation text
) language sql stable security definer set search_path = public as $$
  select q.id, q.day, q.subject, q.topic, q.prompt, q.image_url, q.options,
         q.answer is not null,
         a.chosen,
         case when a.chosen is not null then q.answer end,
         case when a.chosen is not null and q.answer is not null then q.explanation end
  from public.questions q
  left join lateral (
    select chosen from public.attempts
    where question_id = q.id and user_id = auth.uid()
    order by created_at desc limit 1
  ) a on true
  where auth.uid() is not null
  order by q.day desc, q.id;
$$;

-- Cevap gönder: kaydeder, cevap anahtarı varsa sonucu ve açıklamayı döner.
alter table public.questions add column if not exists hint text;  -- yanlışta gösterilen ipucu (cevabı söylemez)

-- reveal = false: yanlışsa doğru cevabı söylemez, sadece ipucu döner (ilk deneme).
drop function if exists public.submit_answer(bigint, smallint);
create or replace function public.submit_answer(q_id bigint, choice smallint, reveal boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare q record; ok boolean;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  select answer, explanation, hint into q from public.questions where id = q_id;
  if not found then raise exception 'Soru bulunamadı'; end if;
  insert into public.attempts (user_id, question_id, chosen) values (auth.uid(), q_id, choice);
  ok := case when q.answer is null then null else q.answer = choice end;
  if ok = false and not reveal then
    return json_build_object('answer', null, 'correct', false, 'hint', q.hint, 'explanation', null);
  end if;
  return json_build_object(
    'answer', q.answer,
    'correct', ok,
    'hint', q.hint,
    'explanation', case when q.answer is null then null else q.explanation end
  );
end $$;

revoke all on function public.get_questions() from public, anon;
revoke all on function public.submit_answer(bigint, smallint, boolean) from public, anon;
grant execute on function public.get_questions() to authenticated;
grant execute on function public.submit_answer(bigint, smallint, boolean) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- Kelime ısınması: her sorudan önce sorulan kelimeler -------------------
create table if not exists public.vocab (
  id bigserial primary key,
  question_id bigint not null references public.questions(id) on delete cascade,
  position smallint not null default 0,
  word text not null,
  meaning text not null,
  source text not null default 'liste' check (source in ('liste','ek')),  -- liste: senin sayfandan, ek: Claude ekledi
  created_at timestamptz not null default now()
);
create index if not exists vocab_q_idx on public.vocab (question_id, position);

create table if not exists public.vocab_attempts (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vocab_id bigint not null references public.vocab(id) on delete cascade,
  correct boolean not null,
  created_at timestamptz not null default now()
);

alter table public.vocab enable row level security;
alter table public.vocab_attempts enable row level security;
drop policy if exists "kelime: herkes okur" on public.vocab;
create policy "kelime: herkes okur" on public.vocab for select to authenticated using (true);
drop policy if exists "kelime: yönetici yazar" on public.vocab;
create policy "kelime: yönetici yazar" on public.vocab for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "kelime çözüm: kendi" on public.vocab_attempts;
create policy "kelime çözüm: kendi" on public.vocab_attempts for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "kelime çözüm: kendi ekler" on public.vocab_attempts;
create policy "kelime çözüm: kendi ekler" on public.vocab_attempts for insert with check (user_id = auth.uid());

-- Konuşma soruları: yanlış cevaptan sonra "Linda ne diyor?" ---------------
create table if not exists public.lines (
  id bigserial primary key,
  question_id bigint not null references public.questions(id) on delete cascade,
  position smallint not null default 0,
  speaker text not null,
  quote text not null,          -- sorudaki İngilizce cümle
  options jsonb not null,       -- 4 Türkçe seçenek
  answer smallint not null check (answer between 0 and 3),
  created_at timestamptz not null default now()
);
create index if not exists lines_q_idx on public.lines (question_id, position);
alter table public.lines enable row level security;
drop policy if exists "konuşma: herkes okur" on public.lines;
create policy "konuşma: herkes okur" on public.lines for select to authenticated using (true);
drop policy if exists "konuşma: yönetici yazar" on public.lines;
create policy "konuşma: yönetici yazar" on public.lines for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Cümle çevirisi: kelime ısınmasından sonra Türkçe cümleyi İngilizce kur ----
create table if not exists public.sentences (
  id bigserial primary key,
  question_id bigint not null references public.questions(id) on delete cascade,
  position smallint not null default 0,
  tr text not null,
  en text not null,
  created_at timestamptz not null default now()
);
create index if not exists sentences_q_idx on public.sentences (question_id, position);
alter table public.sentences enable row level security;
drop policy if exists "cümle: herkes okur" on public.sentences;
create policy "cümle: herkes okur" on public.sentences for select to authenticated using (true);
drop policy if exists "cümle: yönetici yazar" on public.sentences;
create policy "cümle: yönetici yazar" on public.sentences for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Tablo izinleri: yeni Supabase projeleri tabloları otomatik açmıyor.
-- Kimin neyi göreceğini yukarıdaki güvenlik kuralları (RLS) belirler.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.questions, public.attempts,
  public.vocab, public.vocab_attempts, public.lines, public.sentences to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Soru resimleri (Storage) ----------------------------------------------
insert into storage.buckets (id, name, public) values ('sorular', 'sorular', true)
  on conflict (id) do nothing;
drop policy if exists "sorular resim: yönetici yükler" on storage.objects;
create policy "sorular resim: yönetici yükler" on storage.objects
  for insert to authenticated with check (bucket_id = 'sorular' and public.is_admin());
drop policy if exists "sorular resim: yönetici siler" on storage.objects;
create policy "sorular resim: yönetici siler" on storage.objects
  for delete to authenticated using (bucket_id = 'sorular' and public.is_admin());

-- Yönetici yapmak için (kendi e-postanla bir kez çalıştır):
-- update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'SENIN_EPOSTAN');
create table if not exists public.patterns (
  id bigint generated always as identity primary key,
  unit text not null, grp text not null, position int not null default 0,
  pattern text not null, meaning text not null, example_en text, example_tr text, note text,
  topics text[] not null default '{}'
);
alter table public.patterns enable row level security;
drop policy if exists patterns_read on public.patterns;
create policy patterns_read on public.patterns for select to authenticated using (true);
drop policy if exists patterns_admin on public.patterns;
create policy patterns_admin on public.patterns for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.patterns to authenticated;
-- Metro Sabah / Metro Akşam: daily LGS word sessions (day 1 = METRO_START in app.js)
create table if not exists public.metro_words (
  id bigint generated always as identity primary key,
  day int not null, slot text not null check (slot in ('sabah','aksam')), position int not null default 0,
  unit text, word text not null, meaning text not null, example_en text, example_tr text
);
create table if not exists public.metro_attempts (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  word_id bigint not null references public.metro_words(id) on delete cascade,
  correct boolean not null,
  created_at timestamptz not null default now()
);
alter table public.metro_words enable row level security;
alter table public.metro_attempts enable row level security;
drop policy if exists metro_words_read on public.metro_words;
create policy metro_words_read on public.metro_words for select to authenticated using (true);
drop policy if exists metro_words_admin on public.metro_words;
create policy metro_words_admin on public.metro_words for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists metro_att_read on public.metro_attempts;
create policy metro_att_read on public.metro_attempts for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists metro_att_insert on public.metro_attempts;
create policy metro_att_insert on public.metro_attempts for insert with check (user_id = auth.uid());
grant select, insert, update, delete on public.metro_words, public.metro_attempts to authenticated;
grant usage, select on sequence public.metro_attempts_id_seq to authenticated;
-- Daily publishing: which tests the student may open on a given day (burak picks in Yönetim)
create table if not exists public.published_tests (
  day date not null, subject text not null, topic text not null,
  primary key (day, subject, topic)
);
alter table public.published_tests enable row level security;
drop policy if exists published_read on public.published_tests;
create policy published_read on public.published_tests for select to authenticated using (true);
drop policy if exists published_admin on public.published_tests;
create policy published_admin on public.published_tests for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.published_tests to authenticated;

-- Units: groups tests by MEB unit on home and in Yönetim (burak 2026-12-07)
create table if not exists public.test_units (
  subject text not null, topic text not null, unit text not null,
  primary key (subject, topic)
);
alter table public.test_units enable row level security;
drop policy if exists units_read on public.test_units;
create policy units_read on public.test_units for select to authenticated using (true);
drop policy if exists units_admin on public.test_units;
create policy units_admin on public.test_units for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.test_units to authenticated;

-- Paragraf as its own subject (burak 2026-12-07)
alter table public.questions drop constraint if exists questions_subject_check;
alter table public.questions add constraint questions_subject_check check (subject in ('ingilizce','turkce','paragraf'));
