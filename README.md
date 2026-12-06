# LGS Hazırlık

8. sınıf LGS için İngilizce ve Türkçe dil bilgisi soru uygulaması. Sorular ve cevap anahtarı günlük olarak eklenir; öğrencinin ilerlemesi konu konu tutulur.

- **Arayüz:** düz HTML/CSS/JS (derleme adımı yok), Vercel'den yayınlanır.
- **Veri ve giriş:** Supabase (e-posta ile giriş, sorular, çözümler).
- Öğrenci cevap anahtarını göremez: cevap ve açıklama ancak soru çözüldükten sonra gelir. Cevabı henüz girilmemiş sorular "bekliyor" görünür, cevap eklenince sonuç kendiliğinden güncellenir.

## Kurulum

1. **Supabase:** yeni proje aç, SQL Editor'da `supabase/schema.sql` dosyasını çalıştır.
2. **Ayarlar:** Project Settings > API'deki adres ve `anon` anahtarını `config.js` dosyasına yaz.
3. **Vercel:** bu depoyu Vercel'de "Add New Project" ile içe aktar. Framework: *Other*, build komutu yok.
4. **Hesaplar:** uygulamada iki hesap aç (sen ve kardeşin). Sonra Supabase SQL Editor'da kendini yönetici yap:
   ```sql
   update public.profiles set role = 'admin'
     where id = (select id from auth.users where email = 'SENIN_EPOSTAN');
   ```

## Günlük kullanım (yönetici)

- **Resimli sorular:** Yönetim > Soru ekle > Resimli sorular. Ders, gün ve konuyu seç, PNG/JPEG resimleri seç (dosya adına göre sıralanır: 1.png, 2.png…). İstersen not defteri cevap anahtarını da seç.
- **Not defteri cevap anahtarı:** Her satırda bir cevap, soru sırasıyla: `1-A`, `2) C`, `3. B` ya da sadece `D`. Tek satırda `ABCDA` da olur. Sonradan Yönetim > Cevap anahtarı > Not defterinden toplu cevap ile de eklenir.
- **Tablodan yapıştır:** Excel ya da Google Sheets'te soruları seç, kopyala, Yönetim > Soru ekle'ye yapıştır. Sütunlar: `ders, konu, soru, A, B, C, D, cevap, açıklama, resim adresi`. Örnek: `sablon.csv`.
- **Cevap anahtarı:** Yönetim > Cevap anahtarı'nda her soru için harfe dokun, istersen açıklama yaz.
- **Kelime ısınması:** her sorudan önce o soruyla ilgili 5 kelime sorulur (kelime → anlamı, 4 şık). Kelimeler `vocab` tablosunda durur; `source = 'liste'` senin kelime sayfandan, `'ek'` sayfada olmayıp Claude'un eklediği kelimeler.
- **İlerleme:** Yönetim > İlerleme'de kardeşinin ders ders doğru/yanlış sayısı.

## Önizleme

`preview/index.html` uygulamayı sahte verilerle, Supabase olmadan gösterir (`python3 tools/build_preview.py` ile yeniden üretilir).
