---
name: chester-video-editing
description: Chester masaüstü video editörünü MCP araçlarıyla kontrol etme rehberi. Video kesme, ses/video ayırma, J-Cut/L-Cut, 9:16 dikey kadraj, filigran, sansür kutusu, sahne algılama, YouTube bölümleri ve dışa aktarma iş akışlarında kullan.
---

# Chester Video Editing Skill

Bu skill, Chester Video Editör (v3.1+) masaüstü uygulamasını `chester` MCP sunucusu üzerinden uçtan uca yönetmek için standart iş akışını tanımlar.

## 1. Durum Kontrolü (İlk Adım)
Her kurgu isteğinde önce `chester_get_state` çağır:
- Proje çözünürlüğü (`width`, `height`, `fps`)
- Mevcut kanallar (`tracks`) ve klipler (`clips`, `id`, `start`, `duration`, `type`)
- Seçili klipler ve `playhead` konumu

Köprü bağlantı hatası dönerse kullanıcıya Chester içinde **AI Stüdyosu → Köprüyü Aç** demesini hatırlat.

## 2. Sık Kullanılan Kurgu İş Akışları

### A. Ses / Video Ayırma & Sinematik J-Cut / L-Cut
1. Video klibinin sesini bağımsız ses kanalına almak için: `chester_detach_audio({ clipId })`.
2. Konuşmanın görüntüden 0.5 sn önce başlaması (J-Cut) veya devam etmesi (L-Cut) için: `chester_apply_jl_cut({ clipId, mode: "j" | "l", offset: 0.5 })`.
3. Temiz vokal / dip gürültü azaltma için klip ses ayarlarını (`denoise`, `voiceEnhance`) güncelle.

### B. TikTok / Reels / Shorts (9:16) Dönüşümü
1. `chester_reframe_916` ile projeyi `1080×1920` dikey kadraja çevir.
2. Yatay videolarda siyah boşluk yerine estetik dolgu için `chester_set_blur_background({ enabled: true })` aç.
3. Gerekirse marka koruması için `chester_set_watermark({ enabled: true, text: "@kanal", position: "bottom-right", opacity: 0.55 })` uygula.

### C. Hızlı Kaba Kurgu & Otomasyon
- **Otomatik Sahne Algılama:** `chester_detect_scenes` ile sert sahne geçişlerini bulup klibi böl veya marker koy.
- **Kare Dondurma (Freeze Frame):** Oynatma kafasındaki anı dondurmak için `chester_freeze_frame({ duration: 2 })`.
- **Gizlilik / Sansür Kutusu:** Yüz veya plaka gizlemek için `chester_add_privacy_box({ clipId, mode: "blur" | "pixelate" })`.
- **YouTube Bölümleri:** Önemli anlara marker ekleyip `chester_export_youtube_chapters` ile kopyalanabilir `00:00` zaman damgaları üret.

### D. Dışa Aktarma & Değişim (Interchange)
- Son kontrol için `chester_get_state` ile boşlukları ve toplam süreyi kontrol et.
- Premiere Pro / DaVinci Resolve aktarımı istenirse EDL veya FCPXML dışa aktarımını öner.
