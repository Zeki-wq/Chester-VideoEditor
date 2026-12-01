import type { TransitionKind } from '../types'

export interface TransitionDef {
  kind: TransitionKind
  label: string
  hint: string
  category: string
}

export const TRANSITIONS: TransitionDef[] = [
  /* ── Temel ── */
  { kind: 'none', label: 'Yok', hint: 'Geçiş yok', category: 'Temel' },
  { kind: 'fade', label: 'Karartma', hint: 'Yumuşak fade', category: 'Temel' },
  { kind: 'fadeColor', label: 'Renkli Fade', hint: 'Renkli geçiş', category: 'Temel' },

  /* ── Kaydırma (Slide) ── */
  { kind: 'slideLeft', label: 'Soldan Kay', hint: 'Soldan girer', category: 'Kaydırma' },
  { kind: 'slideRight', label: 'Sağdan Kay', hint: 'Sağdan girer', category: 'Kaydırma' },
  { kind: 'slideUp', label: 'Yukarı Kay', hint: 'Yukarıdan girer', category: 'Kaydırma' },
  { kind: 'slideDown', label: 'Aşağı Kay', hint: 'Aşağıdan girer', category: 'Kaydırma' },
  { kind: 'slideLeftFade', label: 'Soldan Kay + Fade', hint: 'Yumuşak soldan', category: 'Kaydırma' },
  { kind: 'slideRightFade', label: 'Sağdan Kay + Fade', hint: 'Yumuşak sağdan', category: 'Kaydırma' },
  { kind: 'slideUpFade', label: 'Yukarı Kay + Fade', hint: 'Yumuşak yukarı', category: 'Kaydırma' },
  { kind: 'slideDownFade', label: 'Aşağı Kay + Fade', hint: 'Yumuşak aşağı', category: 'Kaydırma' },

  /* ── Silme (Wipe) ── */
  { kind: 'wipeLeft', label: 'Soldan Aç', hint: 'Soldan siler', category: 'Silme' },
  { kind: 'wipeRight', label: 'Sağdan Aç', hint: 'Sağdan siler', category: 'Silme' },
  { kind: 'wipeUp', label: 'Yukarı Aç', hint: 'Yukarı siler', category: 'Silme' },
  { kind: 'wipeDown', label: 'Aşağı Aç', hint: 'Aşağı siler', category: 'Silme' },
  { kind: 'wipeTL', label: 'Sol Üst Köşe', hint: 'Köşeden açılır', category: 'Silme' },
  { kind: 'wipeTR', label: 'Sağ Üst Köşe', hint: 'Köşeden açılır', category: 'Silme' },
  { kind: 'wipeBL', label: 'Sol Alt Köşe', hint: 'Köşeden açılır', category: 'Silme' },
  { kind: 'wipeBR', label: 'Sağ Alt Köşe', hint: 'Köşeden açılır', category: 'Silme' },

  /* ── Zoom ── */
  { kind: 'zoomIn', label: 'Zoom İn', hint: 'Yakınlaşarak gelir', category: 'Zoom' },
  { kind: 'zoomOut', label: 'Zoom Out', hint: 'Uzaklaşarak gelir', category: 'Zoom' },
  { kind: 'zoomInFade', label: 'Zoom İn + Fade', hint: 'Yumuşak zoom in', category: 'Zoom' },
  { kind: 'zoomOutFade', label: 'Zoom Out + Fade', hint: 'Yumuşak zoom out', category: 'Zoom' },

  /* ── Bulanıklık ── */
  { kind: 'blur', label: 'Bulanık', hint: 'Bulanıktan netleşir', category: 'Bulanık' },
  { kind: 'blurFade', label: 'Bulanık + Fade', hint: 'Yumuşak bulanıklık', category: 'Bulanık' },

  /* ── Şekil (Shape) ── */
  { kind: 'circle', label: 'Daire', hint: 'Daire şeklinde açılır', category: 'Şekil' },
  { kind: 'circleOpen', label: 'Daire Aç', hint: 'Daire ile açılır', category: 'Şekil' },
  { kind: 'circleClose', label: 'Daire Kapa', hint: 'Daire ile kapanır', category: 'Şekil' },
  { kind: 'ellipse', label: 'Elips', hint: 'Oval şeklinde', category: 'Şekil' },
  { kind: 'rect', label: 'Dikdörtgen', hint: 'Kare şeklinde', category: 'Şekil' },
  { kind: 'rectOpen', label: 'Kare Aç', hint: 'Kare ile açılır', category: 'Şekil' },
  { kind: 'rectClose', label: 'Kare Kapa', hint: 'Kare ile kapanır', category: 'Şekil' },
  { kind: 'diamondIn', label: 'Elmas', hint: 'Elmas şeklinde', category: 'Şekil' },
  { kind: 'heartIn', label: 'Kalp', hint: 'Kalp şeklinde', category: 'Şekil' },
  { kind: 'starIn', label: 'Yıldız', hint: 'Yıldız şeklinde', category: 'Şekil' },

  /* ── Dönüş (Spin) ── */
  { kind: 'spin', label: 'Dönüş', hint: 'Dönerek gelir', category: 'Dönüş' },
  { kind: 'spinCW', label: 'Saat Yönünde', hint: 'Saat yönünde döner', category: 'Dönüş' },
  { kind: 'spinCCW', label: 'Ters Yön', hint: 'Ters yönde döner', category: 'Dönüş' },
  { kind: 'spinZoom', label: 'Dön + Zoom', hint: 'Dönerken zoom', category: 'Dönüş' },

  /* ── Çözülme ── */
  { kind: 'dissolve', label: 'Çözülme', hint: 'Yumuşak film çözülmesi', category: 'Çözülme' },
  { kind: 'dissolveFilm', label: 'Film Çözülme', hint: 'Film greni ile', category: 'Çözülme' },
  { kind: 'dissolvePixel', label: 'Piksel Çözülme', hint: 'Piksel piksel', category: 'Çözülme' },

  /* ── Whip / Savurma ── */
  { kind: 'whipLeft', label: 'Whip Sol', hint: 'Hızlı kamera savurma', category: 'Whip' },
  { kind: 'whipRight', label: 'Whip Sağ', hint: 'Hızlı kamera savurma', category: 'Whip' },
  { kind: 'whipUp', label: 'Whip Yukarı', hint: 'Yukarı savurma', category: 'Whip' },
  { kind: 'whipDown', label: 'Whip Aşağı', hint: 'Aşağı savurma', category: 'Whip' },
  { kind: 'whipPanLeft', label: 'Pan Whip Sol', hint: 'Geniş açılı whip', category: 'Whip' },
  { kind: 'whipPanRight', label: 'Pan Whip Sağ', hint: 'Geniş açılı whip', category: 'Whip' },
  { kind: 'whipZoom', label: 'Whip Zoom', hint: 'Zoom whip', category: 'Whip' },
  { kind: 'whipSpin', label: 'Whip Spin', hint: 'Döner whip', category: 'Whip' },

  /* ── Flaş ── */
  { kind: 'flashWhite', label: 'Beyaz Flaş', hint: 'Parlak flaş', category: 'Flaş' },
  { kind: 'flashBlack', label: 'Siyah Flaş', hint: 'Karanlık flaş', category: 'Flaş' },
  { kind: 'flashColor', label: 'Renkli Flaş', hint: 'Renkli flaş', category: 'Flaş' },

  /* ── Glitch ── */
  { kind: 'glitchCut', label: 'Glitch Kesme', hint: 'Dijital bozulma', category: 'Glitch' },
  { kind: 'glitchBlocks', label: 'Glitch Bloklar', hint: 'Bloklu glitch', category: 'Glitch' },
  { kind: 'glitchSlice', label: 'Glitch Dilimler', hint: 'Yatay dilim glitch', category: 'Glitch' },
  { kind: 'glitchRGB', label: 'Glitch RGB', hint: 'Kanal kayma glitch', category: 'Glitch' },
  { kind: 'glitchWave', label: 'Glitch Dalga', hint: 'Dalgalı glitch', category: 'Glitch' },

  /* ── Işık Sızıntısı ── */
  { kind: 'lightLeak', label: 'Işık Sızıntısı', hint: 'Sıcak film ışığı', category: 'Işık' },
  { kind: 'lightLeakWarm', label: 'Sıcak Sızıntı', hint: 'Turuncu tonlu', category: 'Işık' },
  { kind: 'lightLeakCool', label: 'Soğuk Sızıntı', hint: 'Mavi tonlu', category: 'Işık' },

  /* ── Cross Zoom ── */
  { kind: 'crossZoom', label: 'Cross Zoom', hint: 'Çapraz zoom', category: 'Zoom' },
  { kind: 'crossZoomBlur', label: 'Cross Zoom Blur', hint: 'Bulanık cross zoom', category: 'Zoom' },

  /* ── Luma Fade ── */
  { kind: 'lumaFade', label: 'Luma Kararma', hint: 'Parlaklıkla kararma', category: 'Luma' },
  { kind: 'lumaFadeSoft', label: 'Yumuşak Luma', hint: 'Hafif luma', category: 'Luma' },

  /* ── Film Roll ── */
  { kind: 'filmRoll', label: 'Film Şeridi', hint: 'Film makarası', category: 'Film' },
  { kind: 'filmRollVertical', label: 'Dikey Film', hint: 'Dikey film', category: 'Film' },

  /* ── Push / Cover / Reveal ── */
  { kind: 'pushLeft', label: 'İtme Sol', hint: 'Sola iter', category: 'Push' },
  { kind: 'pushRight', label: 'İtme Sağ', hint: 'Sağa iter', category: 'Push' },
  { kind: 'pushUp', label: 'İtme Yukarı', hint: 'Yukarı iter', category: 'Push' },
  { kind: 'pushDown', label: 'İtme Aşağı', hint: 'Aşağı iter', category: 'Push' },
  { kind: 'pushLeftFade', label: 'İtme Sol + Fade', hint: 'Yumuşak itme', category: 'Push' },
  { kind: 'pushRightFade', label: 'İtme Sağ + Fade', hint: 'Yumuşak itme', category: 'Push' },
  { kind: 'pushUpFade', label: 'İtme Yukarı + Fade', hint: 'Yumuşak itme', category: 'Push' },
  { kind: 'pushDownFade', label: 'İtme Aşağı + Fade', hint: 'Yumuşak itme', category: 'Push' },
  { kind: 'coverLeft', label: 'Örtme Sol', hint: 'Sola örtme', category: 'Cover' },
  { kind: 'coverRight', label: 'Örtme Sağ', hint: 'Sağa örtme', category: 'Cover' },
  { kind: 'coverUp', label: 'Örtme Yukarı', hint: 'Yukarı örtme', category: 'Cover' },
  { kind: 'coverDown', label: 'Örtme Aşağı', hint: 'Aşağı örtme', category: 'Cover' },
  { kind: 'revealLeft', label: 'Açma Sol', hint: 'Sola açma', category: 'Reveal' },
  { kind: 'revealRight', label: 'Açma Sağ', hint: 'Sağa açma', category: 'Reveal' },
  { kind: 'revealUp', label: 'Açma Yukarı', hint: 'Yukarı açma', category: 'Reveal' },
  { kind: 'revealDown', label: 'Açma Aşağı', hint: 'Aşağı açma', category: 'Reveal' },

  /* ── Kapı ── */
  { kind: 'doorLeft', label: 'Kapı Sol', hint: 'Sol kapı', category: 'Kapı' },
  { kind: 'doorRight', label: 'Kapı Sağ', hint: 'Sağ kapı', category: 'Kapı' },
  { kind: 'doorUp', label: 'Kapı Yukarı', hint: 'Yukarı kapı', category: 'Kapı' },
  { kind: 'doorDown', label: 'Kapı Aşağı', hint: 'Aşağı kapı', category: 'Kapı' },
  { kind: 'doorVertical', label: 'Dikey Kapı', hint: 'Dikey iki kapı', category: 'Kapı' },
  { kind: 'doorHorizontal', label: 'Yatay Kapı', hint: 'Yatay iki kapı', category: 'Kapı' },
  { kind: 'barnDoor', label: 'Ahır Kapısı', hint: 'İki kanatlı', category: 'Kapı' },
  { kind: 'barnDoorVertical', label: 'Dikey Ahır', hint: 'Dikey iki kanat', category: 'Kapı' },

  /* ── Kutu / Şekil ── */
  { kind: 'boxIn', label: 'Kutu İçeri', hint: 'Kutu ile girer', category: 'Kutu' },
  { kind: 'boxOut', label: 'Kutu Dışarı', hint: 'Kutu ile çıkar', category: 'Kutu' },
  { kind: 'diamondIn', label: 'Elmas İçeri', hint: 'Elmas ile girer', category: 'Kutu' },
  { kind: 'diamondOut', label: 'Elmas Dışarı', hint: 'Elmas ile çıkar', category: 'Kutu' },
  { kind: 'heartIn', label: 'Kalp İçeri', hint: 'Kalp ile girer', category: 'Kutu' },
  { kind: 'heartOut', label: 'Kalp Dışarı', hint: 'Kalp ile çıkar', category: 'Kutu' },
  { kind: 'starIn', label: 'Yıldız İçeri', hint: 'Yıldız ile girer', category: 'Kutu' },
  { kind: 'starOut', label: 'Yıldız Dışarı', hint: 'Yıldız ile çıkar', category: 'Kutu' },

  /* ── Saat / Spiral ── */
  { kind: 'clockWipe', label: 'Saat Yönü', hint: 'Saat yönünde siler', category: 'Saat' },
  { kind: 'clockWipeCCW', label: 'Ters Saat', hint: 'Ters saat yönü', category: 'Saat' },
  { kind: 'spiralIn', label: 'Spiral İçeri', hint: 'Spiral girer', category: 'Saat' },
  { kind: 'spiralOut', label: 'Spiral Dışarı', hint: 'Spiral çıkar', category: 'Saat' },

  /* ── Su / Dalga ── */
  { kind: 'waterDrop', label: 'Su Damlası', hint: 'Damla etkisi', category: 'Su' },
  { kind: 'ripple', label: 'Ripple', hint: 'Dalga yayılımı', category: 'Su' },

  /* ── Sayfa ── */
  { kind: 'pageTurn', label: 'Sayfa Dönüş', hint: 'Kitap sayfası', category: 'Sayfa' },
  { kind: 'pageTurn3D', label: '3D Sayfa', hint: '3D sayfa dönüş', category: 'Sayfa' },

  /* ── 3D Küp ── */
  { kind: 'cubeLeft', label: 'Küp Sol', hint: 'Küp sol', category: '3D' },
  { kind: 'cubeRight', label: 'Küp Sağ', hint: 'Küp sağ', category: '3D' },
  { kind: 'cubeUp', label: 'Küp Yukarı', hint: 'Küp yukarı', category: '3D' },
  { kind: 'cubeDown', label: 'Küp Aşağı', hint: 'Küp aşağı', category: '3D' },

  /* ── Flip ── */
  { kind: 'flipLeft', label: 'Flip Sol', hint: 'Sola çevirir', category: 'Flip' },
  { kind: 'flipRight', label: 'Flip Sağ', hint: 'Sağa çevirir', category: 'Flip' },
  { kind: 'flipUp', label: 'Flip Yukarı', hint: 'Yukarı çevirir', category: 'Flip' },
  { kind: 'flipDown', label: 'Flip Aşağı', hint: 'Aşağı çevirir', category: 'Flip' },

  /* ── Katlama ── */
  { kind: 'foldLeft', label: 'Katla Sol', hint: 'Soldan katlar', category: 'Katlama' },
  { kind: 'foldRight', label: 'Katla Sağ', hint: 'Sağdan katlar', category: 'Katlama' },
  { kind: 'foldUp', label: 'Katla Yukarı', hint: 'Yukarı katlar', category: 'Katlama' },
  { kind: 'foldDown', label: 'Katla Aşağı', hint: 'Aşağı katlar', category: 'Katlama' },

  /* ── Jaluzi / Perde ── */
  { kind: 'shutter', label: 'Jaluzi', hint: 'Yatay jaluzı', category: 'Jaluzi' },
  { kind: 'shutterVertical', label: 'Dikey Jaluzi', hint: 'Dikey jaluzı', category: 'Jaluzi' },
  { kind: 'venetian', label: 'Venetian', hint: 'Venetian körük', category: 'Jaluzi' },
  { kind: 'venetianVertical', label: 'Dikey Venetian', hint: 'Dikey venetian', category: 'Jaluzi' },
  { kind: 'blinds', label: 'Perde', hint: 'Perde efekti', category: 'Jaluzi' },
  { kind: 'venetianBlinds', label: 'Venetian Körük', hint: 'Klasik körük', category: 'Jaluzi' },
  { kind: 'curtains', label: 'Perde 2', hint: 'İki kanatlı perde', category: 'Perde' },
  { kind: 'curtainsVertical', label: 'Dikey Perde', hint: 'Dikey perde', category: 'Perde' },

  /* ── Çubuklar ── */
  { kind: 'barsLeft', label: 'Çubuklar Sol', hint: 'Sol çubuklar', category: 'Çubuk' },
  { kind: 'barsRight', label: 'Çubuklar Sağ', hint: 'Sağ çubuklar', category: 'Çubuk' },
  { kind: 'barsUp', label: 'Çubuklar Yukarı', hint: 'Yukarı çubuklar', category: 'Çubuk' },
  { kind: 'barsDown', label: 'Çubuklar Aşağı', hint: 'Aşağı çubuklar', category: 'Çubuk' },
  { kind: 'barsRandom', label: 'Rastgele Çubuk', hint: 'Rastgele çubuklar', category: 'Çubuk' },

  /* ── Mozaik / Piksel ── */
  { kind: 'mosaicIn', label: 'Mozaik İçeri', hint: 'Mozaik parçalar', category: 'Mozaik' },
  { kind: 'mosaicOut', label: 'Mozaik Dışarı', hint: 'Mozaik parçalanır', category: 'Mozaik' },
  { kind: 'pixelateIn', label: 'Piksel İçeri', hint: 'Piksel piksel', category: 'Mozaik' },
  { kind: 'pixelateOut', label: 'Piksel Dışarı', hint: 'Piksel ayrılır', category: 'Mozaik' },
  { kind: 'mosaicTransition', label: 'Mozaik Geçiş', hint: 'Mozaik geçiş', category: 'Mozaik' },

  /* ── Parçalama ── */
  { kind: 'shatter', label: 'Parçalama', hint: 'Cam kırığı gibi', category: 'Parçala' },
  { kind: 'shatterFade', label: 'Parçala + Fade', hint: 'Yumuşak parçala', category: 'Parçala' },
  { kind: 'explode', label: 'Patlama', hint: 'Parçalar uçar', category: 'Parçala' },
  { kind: 'implode', label: 'İmplozyon', hint: 'İçeri çöker', category: 'Parçala' },

  /* ── Yer Değiştirme ── */
  { kind: 'displace', label: 'Yer Değiştir', hint: 'Harita yer değiştirme', category: 'Distort' },
  { kind: 'liquid', label: 'Sıvı', hint: 'Sıvı deformasyon', category: 'Distort' },
  { kind: 'wave', label: 'Dalga', hint: 'Sinüs dalgası', category: 'Distort' },
  { kind: 'flag', label: 'Bayrak', hint: 'Bayrak dalgası', category: 'Distort' },
  { kind: 'curl', label: 'Kıvrılma', hint: 'Köşe kıvrılır', category: 'Distort' },
  { kind: 'peel', label: 'Soyulma', hint: 'Kağıt soyulur', category: 'Distort' },

  /* ── Prisma / Renk ── */
  { kind: 'prism', label: 'Prisma', hint: 'Parlaklık prisması', category: 'Renk' },
  { kind: 'chromaticAberration', label: 'Kromatik Abarasyon', hint: 'RGB kayması', category: 'Renk' },
  { kind: 'rgbShift', label: 'RGB Kaydır', hint: 'Kanalları kaydır', category: 'Renk' },
  { kind: 'colorChannel', label: 'Renk Kanalı', hint: 'Tek kanal', category: 'Renk' },
  { kind: 'sepiaTone', label: 'Sepya Ton', hint: 'Sepya geçiş', category: 'Renk' },
  { kind: 'duotone', label: 'İki Renk', hint: 'İki renge indirger', category: 'Renk' },
  { kind: 'tritone', label: 'Üç Renk', hint: 'Üç renge indirger', category: 'Renk' },
  { kind: 'gradientMap', label: 'Gradyan Harita', hint: 'Gradyan eşleme', category: 'Renk' },
  { kind: 'threshold', label: 'Eşikleme', hint: 'Siyah/beyaz', category: 'Renk' },
  { kind: 'posterize', label: 'Posterize', hint: 'Renk seviyeleri', category: 'Renk' },
  { kind: 'solarize', label: 'Solarize', hint: 'Sabattier', category: 'Renk' },
  { kind: 'invert', label: 'Negatif', hint: 'Renkleri ters çevir', category: 'Renk' },
  { kind: 'xray', label: 'Röntgen', hint: 'Röntgen görünüm', category: 'Renk' },
  { kind: 'thermal', label: 'Termal', hint: 'Termal kamera', category: 'Renk' },
  { kind: 'nightVision', label: 'Gece Görüş', hint: 'Yeşil gece görüş', category: 'Renk' },

  /* ── Dijital ── */
  { kind: 'matrix', label: 'Matrix', hint: 'Matrix yağı', category: 'Dijital' },
  { kind: 'hologram', label: 'Hologram', hint: 'Holografik', category: 'Dijital' },
  { kind: 'scanlines', label: 'Tarama Çizgileri', hint: 'CRT çizgileri', category: 'Dijital' },
  { kind: 'static', label: 'Statik', hint: 'TV paraziti', category: 'Dijital' },
  { kind: 'staticColor', label: 'Renkli Statik', hint: 'Renkli parazit', category: 'Dijital' },
  { kind: 'tvOff', label: 'TV Kapatma', hint: 'Eski TV kapanır', category: 'Dijital' },
  { kind: 'tvOn', label: 'TV Açma', hint: 'Eski TV açılır', category: 'Dijital' },
  { kind: 'interference', label: 'Parazit', hint: 'Sinyal paraziti', category: 'Dijital' },
  { kind: 'datamosh', label: 'Datamosh', hint: 'Veri bozulması', category: 'Dijital' },
  { kind: 'datamoshBlocks', label: 'Datamosh Bloklar', hint: 'Bloklu datamosh', category: 'Dijital' },

  /* ── Morph ── */
  { kind: 'morph', label: 'Morfoloji', hint: 'Şekil değişimi', category: 'Morph' },
  { kind: 'morphCut', label: 'Morph Kesme', hint: 'Yumuşak morph', category: 'Morph' },
  { kind: 'smoothCut', label: 'Pürüzsüz Kesme', hint: 'Pürüzsüz', category: 'Morph' },
  { kind: 'jumpCut', label: 'Zıplama Kesme', hint: 'Aniden kesme', category: 'Morph' },
  { kind: 'matchCut', label: 'Eşleşme Kesme', hint: 'Form eşleştirme', category: 'Morph' },
  { kind: 'invisibleCut', label: 'Görünmez Kesme', hint: 'Gizli kesme', category: 'Morph' },

  /* ── Directional Blur ── */
  { kind: 'directionalBlur', label: 'Yönlü Blur', hint: 'Yönde bulanıklık', category: 'Blur' },
  { kind: 'radialBlur', label: 'Radial Blur', hint: 'Merkezden blur', category: 'Blur' },
  { kind: 'zoomBlur', label: 'Zoom Blur', hint: 'Zoom bulanıklığı', category: 'Blur' },
  { kind: 'spinBlur', label: 'Spin Blur', hint: 'Dönüş bulanıklığı', category: 'Blur' },

  /* ── Stretch ── */
  { kind: 'stretch', label: 'Germe', hint: 'Uzatma', category: 'Distort' },
  { kind: 'squeeze', label: 'Sıkıştırma', hint: 'Sıkıştırma', category: 'Distort' },

  /* ── Easing ── */
  { kind: 'bounceIn', label: 'Zıplama İçeri', hint: 'Bounce easing', category: 'Easing' },
  { kind: 'bounceOut', label: 'Zıplama Dışarı', hint: 'Bounce çıkış', category: 'Easing' },
  { kind: 'elasticIn', label: 'Elastik İçeri', hint: 'Elastik giriş', category: 'Easing' },
  { kind: 'elasticOut', label: 'Elastik Dışarı', hint: 'Elastik çıkış', category: 'Easing' },
  { kind: 'backIn', label: 'Geri İçeri', hint: 'Back easing', category: 'Easing' },
  { kind: 'backOut', label: 'Geri Dışarı', hint: 'Back çıkış', category: 'Easing' },

  /* ── Super Zoom ── */
  { kind: 'superZoom', label: 'Süper Zoom', hint: 'Aşırı zoom', category: 'Zoom' },
  { kind: 'warpSpeed', label: 'Warp Hızı', hint: 'Işık hızı', category: 'Zoom' },
  { kind: 'hyperspace', label: 'Hiperuzay', hint: 'Uzay atlaması', category: 'Zoom' },
  { kind: 'tunnel', label: 'Tünel', hint: 'Tünel efekti', category: '3D' },
  { kind: 'vortex', label: 'Vorteks', hint: 'Gürgül', category: '3D' },
  { kind: 'swirl', label: 'Örme', hint: 'Merkezden örme', category: 'Distort' },

  /* ── Kaleidoskop ── */
  { kind: 'kaleido', label: 'Kaleidoskop', hint: 'Simetrik', category: 'Kaleidoskop' },
  { kind: 'kaleidoSpin', label: 'Kaleido Dönüş', hint: 'Dönen kaleido', category: 'Kaleidoskop' },
  { kind: 'mirrorSplit', label: 'Ayna Bölme', hint: 'Ayna etkisi', category: 'Ayna' },
  { kind: 'mirrorJoin', label: 'Ayna Birleşme', hint: 'Ayna birleşir', category: 'Ayna' },

  /* ── Bölme ── */
  { kind: 'splitVertical', label: 'Dikey Bölme', hint: 'Ortadan dikey', category: 'Bölme' },
  { kind: 'splitHorizontal', label: 'Yatay Bölme', hint: 'Ortadan yatay', category: 'Bölme' },
  { kind: 'splitDiagonalTL', label: 'Sol Üst Çapraz', hint: 'Köşeden köşeye', category: 'Bölme' },
  { kind: 'splitDiagonalTR', label: 'Sağ Üst Çapraz', hint: 'Köşeden köşeye', category: 'Bölme' },
  { kind: 'splitDiagonalBL', label: 'Sol Alt Çapraz', hint: 'Köşeden köşeye', category: 'Bölme' },
  { kind: 'splitDiagonalBR', label: 'Sağ Alt Çapraz', hint: 'Köşeden köşeye', category: 'Bölme' },
  { kind: 'quadSplit', label: '4 Parça', hint: 'Dört eşit parça', category: 'Bölme' },
  { kind: 'hexSplit', label: '6 Parça', hint: 'Altı eşit parça', category: 'Bölme' },
  { kind: 'gridFlip', label: 'Izgara Flip', hint: 'Izgara çevirme', category: 'Bölme' },
  { kind: 'gridRotate', label: 'Izgara Dönüş', hint: 'Izgara döndürme', category: 'Bölme' },

  /* ── Tuğla ── */
  { kind: 'brickWall', label: 'Tuğla Duvarı', hint: 'Tuğla parçalar', category: 'Bölme' },

  /* ── Iris ── */
  { kind: 'irisRound', label: 'Iris Yuvarlak', hint: 'Yuvarlak iris', category: 'Iris' },
  { kind: 'irisSquare', label: 'Iris Kare', hint: 'Kare iris', category: 'Iris' },
  { kind: 'irisDiamond', label: 'Iris Elmas', hint: 'Elmas iris', category: 'Iris' },
  { kind: 'irisHeart', label: 'Iris Kalp', hint: 'Kalp iris', category: 'Iris' },
  { kind: 'irisStar', label: 'Iris Yıldız', hint: 'Yıldız iris', category: 'Iris' },

  /* ── Saat / Radial ── */
  { kind: 'clock', label: 'Saat', hint: 'Saat geçişi', category: 'Saat' },
  { kind: 'clockReverse', label: 'Ters Saat', hint: 'Ters saat', category: 'Saat' },
  { kind: 'sundial', label: 'Güneş Saati', hint: 'Gölge saati', category: 'Saat' },
  { kind: 'radial', label: 'Radial', hint: 'Radial segmentler', category: 'Radial' },
  { kind: 'radialBars', label: 'Radial Çubuklar', hint: 'Radial barlar', category: 'Radial' },
  { kind: 'radialWedge', label: 'Radial Dilim', hint: 'Dilim geçiş', category: 'Radial' },

  /* ── Spiral ── */
  { kind: 'spiral', label: 'Spiral', hint: 'Spiral geçiş', category: 'Spiral' },
  { kind: 'spiralDouble', label: 'Çift Spiral', hint: 'İki spiral', category: 'Spiral' },
  { kind: 'swirlIn', label: 'Örme İçeri', hint: 'İçeri örme', category: 'Spiral' },
  { kind: 'swirlOut', label: 'Örme Dışarı', hint: 'Dışarı örme', category: 'Spiral' },

  /* ── Twist / Pinch / Bulge ── */
  { kind: 'twist', label: 'Bükey', hint: 'Bükey etki', category: 'Distort' },
  { kind: 'twistIn', label: 'Bük İçeri', hint: 'İçeri bükme', category: 'Distort' },
  { kind: 'twistOut', label: 'Bük Dışarı', hint: 'Dışarı bükme', category: 'Distort' },
  { kind: 'pinch', label: 'Sıkıştırma', hint: 'Merkez sıkıştırma', category: 'Distort' },
  { kind: 'bulge', label: 'Şişirme', hint: 'Merkez şişirme', category: 'Distort' },
  { kind: 'magnify', label: 'Büyüteç', hint: 'Büyüme', category: 'Distort' },
  { kind: 'demagnify', label: 'Küçültme', hint: 'Küçültme', category: 'Distort' },

  /* ── Lens ── */
  { kind: 'fishEye', label: 'Balık Gözü', hint: 'Fisheye', category: 'Lens' },
  { kind: 'spherize', label: 'Küreleme', hint: 'Küreye sarmak', category: 'Lens' },
  { kind: 'cylinder', label: 'Silindir', hint: 'Silindire sarmak', category: 'Lens' },

  /* ── 3D Geometrik ── */
  { kind: 'plane', label: 'Düzlem', hint: '3D düzlem', category: '3D' },
  { kind: 'cube', label: 'Küp 3D', hint: '3D küp', category: '3D' },
  { kind: 'sphere', label: 'Küre 3D', hint: '3D küre', category: '3D' },
  { kind: 'torus', label: 'Torus 3D', hint: '3D torus', category: '3D' },
  { kind: 'mobius', label: 'Möbius 3D', hint: 'Möbius şeridi', category: '3D' },
  { kind: 'klein', label: 'Klein 3D', hint: 'Klein şişesi', category: '3D' },

  /* ── Dalga Formları ── */
  { kind: 'waveWarp', label: 'Dalga Warp', hint: 'Dalga bükme', category: 'Dalga' },
  { kind: 'sineWave', label: 'Sinüs Dalgası', hint: 'Sinüs', category: 'Dalga' },
  { kind: 'cosineWave', label: 'Kosinüs Dalgası', hint: 'Kosinüs', category: 'Dalga' },
  { kind: 'triangleWave', label: 'Üçgen Dalgası', hint: 'Üçgen', category: 'Dalga' },
  { kind: 'squareWave', label: 'Kare Dalgası', hint: 'Kare', category: 'Dalga' },
  { kind: 'sawtoothWave', label: 'Testere Dalgası', hint: 'Testere', category: 'Dalga' },

  /* ── Procedural / Gürültü ── */
  { kind: 'noise', label: 'Gürültü', hint: 'Perlin noise', category: 'Procedural' },
  { kind: 'fractalNoise', label: 'Fraktal Gürültü', hint: 'Fraktal noise', category: 'Procedural' },
  { kind: 'turbulence', label: 'Türbülans', hint: 'Türbülans', category: 'Procedural' },
  { kind: 'marble', label: 'Mermer', hint: 'Mermer dokusu', category: 'Procedural' },
  { kind: 'wood', label: 'Ahşap', hint: 'Ahşap dokusu', category: 'Procedural' },
  { kind: 'plasma', label: 'Plazma', hint: 'Plazma efekti', category: 'Procedural' },

  /* ── Elementler ── */
  { kind: 'fire', label: 'Ateş', hint: 'Ateş efekti', category: 'Element' },
  { kind: 'water', label: 'Su', hint: 'Su etkisi', category: 'Element' },
  { kind: 'smoke', label: 'Duman', hint: 'Duman etkisi', category: 'Element' },
  { kind: 'clouds', label: 'Bulutlar', hint: 'Bulut doku', category: 'Element' },
  { kind: 'lightning', label: 'Yıldırım', hint: 'Yıldırım', category: 'Element' },
  { kind: 'electric', label: 'Elektrik', hint: 'Elektrik arkları', category: 'Element' },
  { kind: 'plasmaBall', label: 'Plazma Topu', hint: 'Plazma küresi', category: 'Element' },
  { kind: 'tesla', label: 'Tesla', hint: 'Tesla bobini', category: 'Element' },
  { kind: 'aurora', label: 'Kutup Işıkları', hint: 'Aurora', category: 'Element' },
  { kind: 'northernLights', label: 'Kuzey Işıkları', hint: 'Aurora borealis', category: 'Element' },
  { kind: 'starfield', label: 'Yıldız Alanı', hint: 'Yıldızlar', category: 'Element' },

  /* ── Uzay ── */
  { kind: 'warpDrive', label: 'Warp Sürücü', hint: 'Yıldız akımı', category: 'Uzay' },
  { kind: 'hyperspaceTunnel', label: 'Hiperuzay Tüneli', hint: 'Uzay tüneli', category: 'Uzay' },
  { kind: 'wormhole', label: 'Solucan Deligi', hint: 'Wormhole', category: 'Uzay' },
  { kind: 'blackHole', label: 'Kara Delik', hint: 'Kara delik', category: 'Uzay' },
  { kind: 'whiteHole', label: 'Beyaz Delik', hint: 'Beyaz delik', category: 'Uzay' },
  { kind: 'bigBang', label: 'Büyük Patlama', hint: 'Kozmik patlama', category: 'Uzay' },
  { kind: 'supernova', label: 'Süpernova', hint: 'Yıldız patlaması', category: 'Uzay' },
  { kind: 'nebula', label: 'Nebula', hint: 'Gezegen bulutu', category: 'Uzay' },
  { kind: 'galaxy', label: 'Galaksi', hint: 'Spiral galaksi', category: 'Uzay' },
  { kind: 'universe', label: 'Evren', hint: 'Kozmik yakınlaştırma', category: 'Uzay' },

  /* ── Film / Analog ── */
  { kind: 'vhs', label: 'VHS', hint: 'Eski kaset', category: 'Film' },
  { kind: 'betamax', label: 'Betamax', hint: 'Betamax', category: 'Film' },
  { kind: 'filmLeader', label: 'Film Lideri', hint: 'Film başlangıcı', category: 'Film' },
  { kind: 'filmBurn', label: 'Film Yanma', hint: 'Film yanar', category: 'Film' },
  { kind: 'filmScratches', label: 'Film Çizikleri', hint: 'Çizikler', category: 'Film' },
  { kind: 'filmDirt', label: 'Film Kiri', hint: 'Toz/kiri', category: 'Film' },
  { kind: 'filmGate', label: 'Film Kapığı', hint: 'Kapak geçişi', category: 'Film' },
  { kind: 'filmWeave', label: 'Film Titresimi', hint: 'Organik titreme', category: 'Film' },
  { kind: 'filmFlicker', label: 'Film Titremesi', hint: 'Işık titremesi', category: 'Film' },
  { kind: 'cinemaCrop', label: 'Sinema Kırpma', hint: '2.39:1', category: 'Film' },
  { kind: 'letterbox', label: 'Letterbox', hint: 'Siyah çubuklar', category: 'Film' },
  { kind: 'pillarbox', label: 'Pillarbox', hint: 'Yan çubuklar', category: 'Film' },
  { kind: 'anamorphic', label: 'Anamorfik', hint: 'Anamorfik sıkıştırma', category: 'Film' },

  /* ── Çoklu Ekran ── */
  { kind: 'splitScreen', label: 'Bölünmüş Ekran', hint: 'İki panel', category: 'Çoklu' },
  { kind: 'pictureInPicture', label: 'Resim İçinde Resim', hint: 'PIP', category: 'Çoklu' },
  { kind: 'pictureOutPicture', label: 'Resim Dışı Resim', hint: 'PIP çıkış', category: 'Çoklu' },
  { kind: 'multiScreen', label: 'Çoklu Ekran', hint: 'Grid', category: 'Çoklu' },
  { kind: 'collage', label: 'Kolaj', hint: 'Fotoğraf kolajı', category: 'Çoklu' },

  /* ── Kağıt / Origami ── */
  { kind: 'burn', label: 'Yanma', hint: 'Kağıt yanar', category: 'Kağıt' },
  { kind: 'burnFilm', label: 'Film Yanma', hint: 'Film yanar', category: 'Kağıt' },
  { kind: 'inkBleed', label: 'Mürekkep Yayılma', hint: 'Mürekkep', category: 'Kağıt' },
  { kind: 'inkSpread', label: 'Mürekkep Yayılma 2', hint: 'Yayılma', category: 'Kağıt' },
  { kind: 'paperTear', label: 'Kağıt Yırtma', hint: 'Yırtık', category: 'Kağıt' },
  { kind: 'crumple', label: 'Çımcılma', hint: 'Kağıt çımcık', category: 'Kağıt' },
  { kind: 'origami', label: 'Origami', hint: 'Kağıt katlama', category: 'Kağıt' },
  { kind: 'paperFold', label: 'Kağıt Katlama', hint: 'Basit katlama', category: 'Kağıt' },

  /* ── Spunkram / ATOM Demo Paketi ── */
  { kind: 'bokehDissolve', label: 'Bokeh Çözülme', hint: 'Bokeh ışığıyla yumuşak geçiş', category: 'ATOM Bokeh' },
  { kind: 'bokehBlur', label: 'Bokeh Bulanık', hint: 'Bokeh netliğinden gelir', category: 'ATOM Bokeh' },
  { kind: 'bokehLeak', label: 'Bokeh Sızma', hint: 'Işık sızması + bokeh', category: 'ATOM Bokeh' },

  { kind: 'filmBurnSimple', label: 'Film Yanığı', hint: 'Basit film yanması', category: 'ATOM Film Burn' },
  { kind: 'filmBurnHeavy', label: 'Film Yanığı Ağır', hint: 'Yoğun yanma ve gren', category: 'ATOM Film Burn' },

  { kind: 'badTV', label: 'Bozuk TV', hint: 'Analog parazit', category: 'ATOM Glitch' },
  { kind: 'digitalGlitch', label: 'Dijital Glitch', hint: 'Dijital bozulma', category: 'ATOM Glitch' },
  { kind: 'noiseDisplace', label: 'Noise Displace', hint: 'Gürültü kayması', category: 'ATOM Glitch' },
  { kind: 'vhsGlitch', label: 'VHS Glitch', hint: 'VHS kaset bozulması', category: 'ATOM Glitch' },

  { kind: 'panHitLeft', label: 'Pan Hit Sol', hint: 'Sert pan vuruşu', category: 'ATOM Pan' },
  { kind: 'panHitRight', label: 'Pan Hit Sağ', hint: 'Sert pan vuruşu', category: 'ATOM Pan' },
  { kind: 'panHitUp', label: 'Pan Hit Yukarı', hint: 'Sert pan vuruşu', category: 'ATOM Pan' },
  { kind: 'panHitDown', label: 'Pan Hit Aşağı', hint: 'Sert pan vuruşu', category: 'ATOM Pan' },
  { kind: 'panRollLeft', label: 'Pan Roll Sol', hint: 'Dönerek pan', category: 'ATOM Pan' },
  { kind: 'panRollRight', label: 'Pan Roll Sağ', hint: 'Dönerek pan', category: 'ATOM Pan' },
  { kind: 'panRollUp', label: 'Pan Roll Yukarı', hint: 'Dönerek pan', category: 'ATOM Pan' },
  { kind: 'panRollDown', label: 'Pan Roll Aşağı', hint: 'Dönerek pan', category: 'ATOM Pan' },
  { kind: 'panWarpShortLeft', label: 'Pan Warp Kısa Sol', hint: 'Kısa warp', category: 'ATOM Pan' },
  { kind: 'panWarpShortRight', label: 'Pan Warp Kısa Sağ', hint: 'Kısa warp', category: 'ATOM Pan' },
  { kind: 'panWarpShortUp', label: 'Pan Warp Kısa Yukarı', hint: 'Kısa warp', category: 'ATOM Pan' },
  { kind: 'panWarpShortDown', label: 'Pan Warp Kısa Aşağı', hint: 'Kısa warp', category: 'ATOM Pan' },
  { kind: 'panWarpLongLeft', label: 'Pan Warp Uzun Sol', hint: 'Uzun warp', category: 'ATOM Pan' },
  { kind: 'panWarpLongRight', label: 'Pan Warp Uzun Sağ', hint: 'Uzun warp', category: 'ATOM Pan' },
  { kind: 'panWarpLongUp', label: 'Pan Warp Uzun Yukarı', hint: 'Uzun warp', category: 'ATOM Pan' },
  { kind: 'panWarpLongDown', label: 'Pan Warp Uzun Aşağı', hint: 'Uzun warp', category: 'ATOM Pan' },

  { kind: 'zoomBasicIn', label: 'Zoom Basic İn', hint: 'Temel zoom girişi', category: 'ATOM Zoom' },
  { kind: 'zoomBasicOut', label: 'Zoom Basic Out', hint: 'Temel zoom çıkışı', category: 'ATOM Zoom' },
  { kind: 'directionalHitLeft', label: 'Yön Vuruşu Sol', hint: 'Soldan vuruş', category: 'ATOM Zoom' },
  { kind: 'directionalHitRight', label: 'Yön Vuruşu Sağ', hint: 'Sağdan vuruş', category: 'ATOM Zoom' },
  { kind: 'directionalHitUp', label: 'Yön Vuruşu Yukarı', hint: 'Yukarıdan vuruş', category: 'ATOM Zoom' },
  { kind: 'directionalHitDown', label: 'Yön Vuruşu Aşağı', hint: 'Aşağıdan vuruş', category: 'ATOM Zoom' },
  { kind: 'opticHardIn', label: 'Optic Hard İn', hint: 'Sert optik zoom', category: 'ATOM Zoom' },
  { kind: 'opticHardOut', label: 'Optic Hard Out', hint: 'Sert optik zoom', category: 'ATOM Zoom' },
  { kind: 'opticLiteIn', label: 'Optic Lite İn', hint: 'Yumuşak optik zoom', category: 'ATOM Zoom' },
  { kind: 'opticLiteOut', label: 'Optic Lite Out', hint: 'Yumuşak optik zoom', category: 'ATOM Zoom' },

  { kind: 'calloutReveal', label: 'Callout Aç', hint: 'Konum çağrısı girişi', category: 'ATOM Sosyal' },
  { kind: 'lowerThirdSweep', label: 'Alt Bant Süpür', hint: 'Alt bant süpürme', category: 'ATOM Sosyal' },
  { kind: 'socialSweep', label: 'Sosyal Süpür', hint: 'Sosyal medya geçişi', category: 'ATOM Sosyal' },
]

export const TRANSITION_CATEGORIES: string[] = Array.from(new Set(TRANSITIONS.map((t) => t.category)))

