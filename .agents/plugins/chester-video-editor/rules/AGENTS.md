# Chester Video Editör — Ajan Kuralları

- Kurguya başlamadan önce `chester_get_state` ile mevcut proje, zaman çizelgesi (tracks/clips), çözünürlük ve oynatma kafası (`playhead`) durumunu oku.
- Tahrip edici işlemlerden (klip silme, toplu kesme) önce klip ID'lerini doğrula; gereksiz silme yerine `trim` veya `split` tercih et.
- Dikey sosyal medya (TikTok / Reels / Shorts) isteklerinde `chester_reframe_916` veya `chester_set_blur_background` + `chester_set_watermark` kombinasyonunu kullan.
- Ses ve görüntüyü bağımsız düzenlemen gerektiğinde (J-Cut / L-Cut veya ses temizleme) önce `chester_detach_audio` veya `chester_apply_jl_cut` araçlarını kullan.
- Köprü kapalıysa kullanıcıya Chester uygulamasının üst çubuğundaki **AI** butonundan yerel köprüyü açmasını söyle.
