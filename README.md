# Chester

CapCut benzeri, Windows için masaüstü video editörü. Tarayıcıda değil, gerçek bir masaüstü uygulaması olarak çalışır.

[Changelog](CHANGELOG.md)

## Kurulum

Hazır kurulum dosyası:

```
release\Chester Setup 3.4.0.exe
```

Çalıştırıp kurulumu tamamlayın. Masaüstünde **Chester** kısayolu oluşur. GitHub Releases üzerinden indirildiğinde uygulama içi otomatik güncelleme de çalışır.

Kurulum yapmadan denemek için: `release\win-unpacked\Chester.exe`

## Neler yapabilirsiniz

- **Başlangıç Ekranı & Temalar:** Proje (`.chester`) ve video dosyalarını ayıran son açılanlar ekranı; **Stüdyo, Aydınlık ve Gece** tema seçenekleri.
- **Lumetri Renk & Kapsamlar (Scopes):** Lift/Gamma/Gain renk tekerlekleri, RGB eğrileri, Histogram/Waveform/Vectorscope görünümleri.
- **Ses Mikseri & Essential Sound:** Kanal bazlı Kazanç/Pan/Solo/Mute, otomatik ducking, ses seviyesi dengeleme (`-14 dB`), ritim vuruşu (beat) algılama.
- **Kaynak Monitörü, Grafik Şablonları & Geçmiş:** Kaynak klip önizlemesi ve I/O kesme, 10 animasyonlu grafik şablonu, History paneli ve marker yönetimi.
- **Otomatik Güncelleyici:** Uygulama içinden GitHub Releases (`Zeki-wq/Chester-VideoEditor`) üzerinden tek tıkla sürüm kontrolü ve kurulum.
- **Chester AI Stüdyosu & MCP Köprüsü:** Dahili AI sohbeti ve `https://github.com/Zeki-wq/Chester-mcp-a-agent` üzerinden Claude Desktop, Claude Code, Codex CLI, Antigravity ve OpenCode bağlantısı (41 geri alınabilir araç).
- **Medya içe aktarma:** Video (mp4, mov, mkv, webm, avi), ses (mp3, wav, m4a, aac, ogg, flac) ve görsel (png, jpg, webp, gif, bmp). Dosyaları pencereye sürükleyip bırakabilirsiniz.
- **Zaman çizelgesi:** Çoklu video, yazı ve ses kanalı. Klipleri sürükleyerek taşıma, kenarlarından kırpma, bölme, çoğaltma, manyetik hizalama.
- **Seçim kutusu:** Boş alanda sol tuşla sürükleyerek birden fazla klibi seçin. Shift ile seçime ekleyin.
- **Grup taşıma:** Birden fazla seçili klibi birlikte sürükleyin.
- **Ripple silme:** Silme işlemi boşluğu kapatır; baştaki parçayı silince ortadaki parça en başa oturur. Boşluk bırakmak için `Shift + Del`.
- **Klip menüsü:** Kliplere sağ tıklayarak bölme, kopyalama, çoğaltma, ses ayırma ve silme işlemlerine ulaşın.
- **Hız:** 0.25x - 4x hız ön ayarları, hız eğrisi (speed ramp).
- **Efektler:** 220+ hazır renk filtresi ve 120+ efekt (sinematik, film, vintage, sanatsal, distorsiyon, ışık, glitch, VHS).
- **Yazı:** 88 hazır metin stili, 130+ yazı animasyonu, font boyutu, kalın/italik, renk, arka plan, hizalama, harf aralığı ve karaoke.
- **Dönüşüm:** Konum, ölçek, dönüş, yatay/dikey çevirme; önizlemede fareyle sürükleyerek konumlandırma.
- **Keyframe, maske ve LUT:** Premiere tarzı özellik animasyonları, şekil maskeleri ve `.cube` 3D LUT desteği. Her keyframe için 12 easing (Snap, Slow Middle, Overshoot, Anticipate, Bounce, Elastic…).
- **SFX paletleri:** 11 hazır ses paleti (Navy Clay, Flat Infographic, Kinetic Typography, Whiteboard, Paper Cut, Halftone Collage, Retro Risograph, Glass Interface, Technical Drawing, Editorial Newspaper, Isometric). Thock/pop/whoosh/paper/scratch/chime synth'leri, önizleme, tek tıkla zaman çizelgesi ve 10 sn oda tonu — konuşma altında ~-20 dB.
- **Altyazı:** `.srt` ve Whisper `.json` içe aktarma; 7 altyazı stili (Navy, Loud, Dinamik, Hap, Karaoke, Daktilo, Chester). Cue'lar zaman çizelgesinde yazı klibine dönüşür, SRT olarak geri aktarılır.
- **Sessizlik analizi:** RMS tabanlı sessizlik tespiti; eşik ve minimum süre ayarı, tek tıkla tüm sessizlikleri kesme.
- **Stil paketleri:** 11 Kilnframe stil paketi; seçili kliplere renk filtresi + efekt + giriş/çıkış geçişi uygular ve ilgili SFX paletini hazırlar.
- **Otomatik kayıt ve kurtarma:** Proje her değiştiğinde 2.5 sn sonra yedeklenir. Çökme veya elektrik kesintisinden sonra açılışta "Kaydedilmemiş çalışma bulundu" çubuğu çıkar; tek tıkla geri yüklenir. Üretilen SFX'ler IndexedDB'de saklanır, yeniden başlatmada kaybolmaz.
- **Medya yeniden bağlama:** Proje taşındığında eksik dosyalar için kırmızı uyarı çıkar; klasör seçilir, dosyalar ada göre otomatik eşlenir.
- **Profesyonel teslim:** MP4/H.264'e ek olarak ProRes 422 (HQ), ProRes 4444 (saydamlık/alpha), PNG dizisi (alpha) ve WAV ses dışa aktarma. ProRes ve PNG, gömülü FFmpeg ile üretilir; ses PCM olarak taşınır.
- **Ses işleme:** Klip başına 3 bant EQ (bas/orta/tiz), kompresör ve ana çıkışta limiter. Vokal ve Müzik hazır ayarları.
- **Dayanıklılık:** 200 adımlık geri alma, ses önbelleği temizleme, bozuk dosya yerine yer tutucu.
- **Geçişler:** 339 geçiş türü; kategori filtreleri, şekil maskeleri ve ATOM/Spunkram paketi (Bokeh, Film Burn, Glitch, Pan, Zoom).
- **Spunkram / ATOM kütüphanesi:** Gömülü Bokeh, Film Burn, Glitch ve VHS overlay videoları ile 21 geçiş/arayüz ses efekti. Kitaplık sekmesinden tek tıkla zaman çizelgesine eklenir.
- **Geri al / yinele:** 80 adıma kadar.
- **Proje kaydet/aç:** `.chester` dosyası (eski `.kurgu` dosyaları da açılır).

## Dışa aktarma

`Dışa aktar` düğmesi (veya `Ctrl+E`) ile:

- Çözünürlük: 480p, 720p, 1080p, 2K, 4K
- Kare hızı: 24, 30, 60
- Kalite: Standart / Yüksek / Ultra (bit hızı otomatik hesaplanır)

Çıktı gerçek bir **MP4** dosyasıdır: H.264 video + AAC ses. Kodlama WebCodecs ile yapılır, destekleyen sistemlerde donanım hızlandırma kullanılır. Dosya doğrudan diske akıtılır; uzun/4K çıktılarda bile bellek şişmez.

## Kısayollar

| İşlem | Kısayol |
| --- | --- |
| Oynat / duraklat | `Boşluk` |
| Kare geri / ileri | `←` `→` |
| 1 saniye geri / ileri | `Shift + ←` `→` |
| Başa / sona | `Home` / `End` |
| İmleçte böl | `S` |
| Sil (boşluğu kapat) | `Delete` |
| Boşluk bırakarak sil | `Shift + Delete` |
| Çoğalt | `Ctrl + D` |
| Geri al / yinele | `Ctrl + Z` / `Ctrl + Shift + Z` |
| Metin ekle | `T` |
| Projeyi kaydet | `Ctrl + S` |
| Proje aç | `Ctrl + O` |
| Dışa aktar | `Ctrl + E` |
| Tümünü seç | `Ctrl + A` |
| Yakınlaştır / uzaklaştır | `+` `-` veya `Ctrl + Tekerlek` |
| Kısayol listesi | `?` |

## Geliştirme

```bash
npm install
npm run app     # Vite + Electron (geliştirme)
npm start       # derle ve çalıştır
npm run dist    # Windows kurulum dosyası üret
```

Teknolojiler: Electron, Vite, React 19, TypeScript, Zustand, WebCodecs, mp4-muxer.

## Otomatik Güncelleme / Yayınlama

1. `package.json` sürümünü (`version`) yükselt ve `npm run dist` çalıştır (`release/` altında `.exe`, `.blockmap` ve `latest.yml` üretilir).
2. `Zeki-wq/Chester-VideoEditor` reposunda yeni bir GitHub Release açıp bu dosyaları yükle (`GH_TOKEN` ayarlıysa `npx electron-builder --win nsis -p always` otomatik yükler).
3. Kullanıcılar Chester içindeki sürüm rozetinden yeni sürümü görüp tek tıkla indirip güncelleyebilir.

## Notlar

- Medya dosyaları kopyalanmaz; proje yalnızca dosya yollarını saklar. Projeyi başka bir bilgisayarda açarken medya dosyalarının aynı yollarda olması gerekir.
- MP4 çıktısında `moov` kutusu dosyanın sonundadır (yazma sırasında bellek dostu kalmak için). Tüm oynatıcılar ve kurgu programları bu dosyayı sorunsuz açar.
