#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

function bridgeFilePath() {
  if (process.env.CHESTER_BRIDGE_PATH) {
    return path.resolve(process.env.CHESTER_BRIDGE_PATH)
  }
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'Chester', 'bridge.json')
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Chester', 'bridge.json')
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Chester', 'bridge.json')
}

function readBridgeConfig() {
  if (process.env.CHESTER_BRIDGE_URL && process.env.CHESTER_BRIDGE_TOKEN) {
    return {
      url: process.env.CHESTER_BRIDGE_URL.replace(/\/$/, ''),
      token: process.env.CHESTER_BRIDGE_TOKEN,
      source: 'env',
    }
  }
  const file = bridgeFilePath()
  if (!fs.existsSync(file)) {
    throw new Error(
      `Chester AI Köprüsü etkin değil (${file} bulunamadı). Çözüm: Chester masaüstü uygulamasını açın → üst çubuktaki "AI" düğmesine basın → "Köprüyü Aç" butonunu etkinleştirin.`,
    )
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!raw?.url || !raw?.token) {
    throw new Error('Chester bridge.json dosyası geçersiz. Köprüyü kapatıp yeniden açın.')
  }
  return { ...raw, url: String(raw.url).replace(/\/$/, ''), source: file }
}

function explainFetchError(err, cfg) {
  const code = err?.cause?.code || err?.code || ''
  if (code === 'ECONNREFUSED' || String(err?.message).includes('fetch failed')) {
    return new Error(
      `Chester uygulamasına bağlanılamadı (${cfg.url}). Chester kapalı görünüyor veya köprü yenilenmemiş. Lütfen Chester'ı açın ve "AI → Köprüyü Aç" durumunu kontrol edin.`,
    )
  }
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return new Error(`Chester bağlantısı zaman aşımına uğradı (${cfg.url}).`)
  }
  return err instanceof Error ? err : new Error(String(err))
}

async function checkHealth() {
  const cfg = readBridgeConfig()
  try {
    const res = await fetch(`${cfg.url}/health`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(4000),
    })
    const data = await res.json().catch(() => ({}))
    if (res.status === 401) throw new Error('Chester köprü tokenı uyuşmuyor. Köprüyü kapatıp yeniden açın.')
    if (!res.ok || !data?.ok) throw new Error(data?.error || `Chester sağlık kontrolü başarısız (${res.status})`)
    return { ...data, url: cfg.url, configSource: cfg.source }
  } catch (err) {
    throw explainFetchError(err, cfg)
  }
}

async function callChester(method, params = {}) {
  const cfg = readBridgeConfig()
  const timeoutMs = method === 'export_project' ? 610_000 : 65_000
  try {
    const res = await fetch(`${cfg.url}/rpc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.token}`,
      },
      body: JSON.stringify({ method, params }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const data = await res.json().catch(() => null)
    if (res.status === 401) throw new Error('Chester köprü yetkisi reddedildi (401). Köprüyü kapatıp tekrar açın.')
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || `Chester RPC hatası (${res.status})`)
    }
    return data.result
  } catch (err) {
    throw explainFetchError(err, cfg)
  }
}

function jsonText(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] }
}

function errResult(err) {
  return { isError: true, content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }] }
}

const tools = new Map()
const catalog = []

function objSchema(properties = {}, required = []) {
  const schema = {
    type: 'object',
    properties,
  }
  if (required.length) schema.required = required
  return schema
}

function addTool(name, description, inputSchema, handler) {
  const schema = inputSchema || objSchema()
  catalog.push({ name, description })
  tools.set(name, {
    definition: { name, description, inputSchema: schema },
    handler,
  })
}

const toolCategories = {
  baglanti: ['verify_chester_connection', 'search_tools', 'list_tool_categories', 'list_tools_by_category'],
  'proje-sekans': [
    'get_project_state',
    'list_assets',
    'import_media',
    'save_project',
    'list_sequences',
    'create_sequence',
    'switch_sequence',
    'set_project_settings',
    'set_watermark',
    'set_blur_background',
    'apply_brand_kit',
  ],
  'zaman-cizelgesi': [
    'add_clip',
    'trim_clip',
    'split_clip',
    'move_clip',
    'duplicate_clips',
    'delete_clip',
    'detach_audio',
    'apply_jl_cut',
    'freeze_frame',
    'detect_scenes',
    'set_playhead',
    'set_in_out',
    'undo',
    'redo',
  ],
  'goruntu-renk-efekt': [
    'update_clip_transform',
    'set_speed',
    'set_transition',
    'add_effect',
    'remove_effect',
    'add_privacy_blur',
    'apply_color_grade',
    'list_effects',
    'list_transitions',
  ],
  'yazi-grafik-isaretci': [
    'add_text',
    'update_text',
    'add_graphic_template',
    'add_marker',
    'remove_marker',
    'get_youtube_chapters',
  ],
  'ses-otomasyon': ['set_track_mixer', 'detect_beats', 'normalize_loudness', 'auto_reframe_vertical'],
  'onizleme-cikti': ['capture_frame', 'export_project'],
}

addTool(
  'verify_chester_connection',
  'Chester masaüstü editörüyle AI Köprüsü bağlantısını doğrular, sürümü ve açık projenin özetini döner.',
  objSchema(),
  async () => {
    const health = await checkHealth()
    const project = await callChester('get_project_state')
    return jsonText({
      connected: true,
      bridge: health,
      projectSummary: {
        name: project?.name,
        view: project?.view,
        activeSequence: project?.activeSequence,
        resolution: `${project?.width}x${project?.height} @ ${project?.fps}fps`,
        duration: project?.duration,
        clipCount: project?.clips?.length ?? 0,
      },
    })
  },
)

addTool(
  'list_tool_categories',
  'Chester araçlarını kullanım alanlarına göre kategoriler halinde listeler.',
  objSchema(),
  async () =>
    jsonText(Object.fromEntries(Object.entries(toolCategories).map(([category, list]) => [category, { tools: list, count: list.length }]))),
)

addTool(
  'list_tools_by_category',
  'Belirtilen Chester araç kategorisindeki MCP araçlarını listeler.',
  objSchema({ category: { type: 'string', description: Object.keys(toolCategories).join(', ') } }, ['category']),
  async (args) => {
    const category = String(args.category || '').trim()
    const list = toolCategories[category]
    if (!list) throw new Error(`Bilinmeyen kategori. Mevcutlar: ${Object.keys(toolCategories).join(', ')}`)
    return jsonText({ category, tools: list.map((n) => catalog.find((c) => c.name === n) || { name: n, description: '' }) })
  },
)

addTool(
  'search_tools',
  'Anahtar kelimeyle Chester MCP araçlarında arama yapar.',
  objSchema({ query: { type: 'string' } }, ['query']),
  async (args) => {
    const q = String(args.query || '').trim().toLowerCase()
    const matches = !q ? catalog : catalog.filter((t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
    return jsonText({ query: q, count: matches.length, tools: matches })
  },
)

addTool('get_project_state', 'Mevcut Chester projesinin sekansını, boyutunu, kanallarını, kliplerini, işaretçilerini ve oynatma imlecini döner.', objSchema(), async () =>
  jsonText(await callChester('get_project_state')),
)
addTool('list_assets', 'Medya havuzundaki tüm içe aktarılmış video, ses ve görsel dosyalarını listeler.', objSchema(), async () =>
  jsonText(await callChester('list_assets')),
)
addTool(
  'import_media',
  'Yerel diskten bir veya daha fazla medya dosyasını Chester projesine içe aktarır.',
  objSchema({ paths: { type: 'array', items: { type: 'string' } } }, ['paths']),
  async (args) => jsonText(await callChester('import_media', args)),
)
addTool('save_project', 'Mevcut Chester projesini (.chester) diske kaydeder.', objSchema(), async () =>
  jsonText(await callChester('save_project')),
)
addTool('list_sequences', 'Projedeki tüm sekansları ve aktif sekansı listeler.', objSchema(), async () =>
  jsonText(await callChester('list_sequences')),
)
addTool('create_sequence', 'Projede yeni bir sekans oluşturur ve aktif hale getirir.', objSchema({ name: { type: 'string' } }), async (args) =>
  jsonText(await callChester('create_sequence', args)),
)
addTool('switch_sequence', 'Belirtilen sekans kimliğine geçiş yapar.', objSchema({ sequenceId: { type: 'string' } }, ['sequenceId']), async (args) =>
  jsonText(await callChester('switch_sequence', args)),
)
addTool(
  'set_project_settings',
  'Proje adını, çözünürlüğünü, fps değerini, ana ses düzeyini veya bulanık arka plan ayarını günceller.',
  objSchema({
    name: { type: 'string' },
    width: { type: 'integer', minimum: 320, maximum: 7680 },
    height: { type: 'integer', minimum: 320, maximum: 4320 },
    fps: { type: 'integer', minimum: 15, maximum: 60 },
    masterVolume: { type: 'number', minimum: 0, maximum: 2 },
    blurBackground: { type: 'boolean' },
  }),
  async (args) => jsonText(await callChester('set_project_settings', args)),
)
addTool(
  'set_watermark',
  'Proje filigranını (yazı veya logo) etkinleştirir, konumunu/opaklığını ayarlar veya kapatır.',
  objSchema({
    enabled: { type: 'boolean' },
    text: { type: 'string' },
    position: { type: 'string', enum: ['tl', 'tr', 'bl', 'br', 'center'] },
    opacity: { type: 'number', minimum: 0.05, maximum: 1 },
    scale: { type: 'number', minimum: 0.3, maximum: 3 },
    color: { type: 'string' },
    tiled: { type: 'boolean' },
  }),
  async (args) => jsonText(await callChester('set_watermark', args)),
)
addTool(
  'set_blur_background',
  'Dikey (9:16) veya boşluklu kadrajlarda akıllı bulanık arka plan doldurma özelliğini açar veya kapatır.',
  objSchema({ enabled: { type: 'boolean' } }, ['enabled']),
  async (args) => jsonText(await callChester('set_blur_background', args)),
)
addTool(
  'apply_brand_kit',
  'Kayıtlı Marka Kitini (filigran + sosyal alt bant) mevcut projeye uygular.',
  objSchema({ includeLowerThird: { type: 'boolean' } }),
  async (args) => jsonText(await callChester('apply_brand_kit', args)),
)
addTool(
  'add_clip',
  'Medya havuzundaki bir varlığı zaman çizelgesine klip olarak ekler.',
  objSchema(
    {
      assetId: { type: 'string' },
      trackId: { type: 'string' },
      start: { type: 'number' },
      inPoint: { type: 'number' },
      duration: { type: 'number' },
    },
    ['assetId'],
  ),
  async (args) => jsonText(await callChester('add_clip', args)),
)
addTool(
  'trim_clip',
  'Var olan bir klibin başlangıç, süre veya inPoint değerlerini düzenler.',
  objSchema(
    {
      clipId: { type: 'string' },
      start: { type: 'number' },
      duration: { type: 'number' },
      inPoint: { type: 'number' },
    },
    ['clipId'],
  ),
  async (args) => jsonText(await callChester('trim_clip', args)),
)
addTool(
  'split_clip',
  'Belirtilen klibi verilen zaman noktasından ikiye böler.',
  objSchema({ clipId: { type: 'string' }, time: { type: 'number' } }, ['clipId', 'time']),
  async (args) => jsonText(await callChester('split_clip', args)),
)
addTool(
  'move_clip',
  'Klibi yeni bir zaman konumuna veya başka bir kanala taşır.',
  objSchema({ clipId: { type: 'string' }, start: { type: 'number' }, trackId: { type: 'string' } }, ['clipId', 'start']),
  async (args) => jsonText(await callChester('move_clip', args)),
)
addTool(
  'duplicate_clips',
  'Belirtilen veya seçili klipleri çoğaltır.',
  objSchema({ clipIds: { type: 'array', items: { type: 'string' } } }),
  async (args) => jsonText(await callChester('duplicate_clips', args)),
)
addTool(
  'delete_clip',
  'Verilen ID listesindeki klipleri siler (4+ klipte uygulama içi onay ister).',
  objSchema({ clipIds: { type: 'array', items: { type: 'string' } }, ripple: { type: 'boolean' } }, ['clipIds']),
  async (args) => jsonText(await callChester('delete_clip', args)),
)
addTool(
  'detach_audio',
  'Video klibinin sesini ayrı bir ses kanalına ayırır ve videoyla senkron bağlı tutar.',
  objSchema({ clipId: { type: 'string' } }),
  async (args) => jsonText(await callChester('detach_audio', args)),
)
addTool(
  'apply_jl_cut',
  'Seçili veya belirtilen klibe sinematik J-Cut (ses önce girer) veya L-Cut (ses sonra biter) uygular.',
  objSchema({
    clipId: { type: 'string' },
    kind: { type: 'string', enum: ['j', 'l'] },
    offset: { type: 'number', minimum: 0.1, maximum: 3 },
  }, ['kind']),
  async (args) => jsonText(await callChester('apply_jl_cut', args)),
)
addTool(
  'freeze_frame',
  'Oynatma imlecindeki kareyi dondurarak (varsayılan 2 sn) zaman çizelgesine ekler.',
  objSchema({ duration: { type: 'number', minimum: 0.2, maximum: 30 } }),
  async (args) => jsonText(await callChester('freeze_frame', args)),
)
addTool(
  'detect_scenes',
  'Video klibindeki kamera/sahne geçişlerini otomatik algılar ve böler veya işaretçi ekler.',
  objSchema({ clipId: { type: 'string' }, mode: { type: 'string', enum: ['split', 'markers'] } }),
  async (args) => jsonText(await callChester('detect_scenes', args)),
)
addTool(
  'set_playhead',
  'Oynatma imlecini belirtilen saniyeye taşır.',
  objSchema({ time: { type: 'number', minimum: 0 } }, ['time']),
  async (args) => jsonText(await callChester('set_playhead', args)),
)
addTool(
  'set_in_out',
  'Zaman çizelgesinde Giriş/Çıkış (I/O) aralığını ayarlar veya temizler.',
  objSchema({
    inPoint: { type: ['number', 'null'] },
    outPoint: { type: ['number', 'null'] },
    clear: { type: 'boolean' },
  }),
  async (args) => jsonText(await callChester('set_in_out', args)),
)
addTool('undo', 'Son yapılan kurgu işlemlerini geri alır.', objSchema({ steps: { type: 'integer', minimum: 1, maximum: 20 } }), async (args) =>
  jsonText(await callChester('undo', args)),
)
addTool('redo', 'Geri alınan işlemleri yeniden uygular.', objSchema({ steps: { type: 'integer', minimum: 1, maximum: 20 } }), async (args) =>
  jsonText(await callChester('redo', args)),
)
addTool(
  'update_clip_transform',
  'Klibin konum, ölçek, döndürme, opaklık, çevirme, ses ve kırpma ayarlarını günceller.',
  objSchema(
    {
      clipId: { type: 'string' },
      x: { type: 'number', minimum: -2, maximum: 2 },
      y: { type: 'number', minimum: -2, maximum: 2 },
      scale: { type: 'number', minimum: 0.05, maximum: 8 },
      rotation: { type: 'number' },
      opacity: { type: 'number', minimum: 0, maximum: 1 },
      flipH: { type: 'boolean' },
      flipV: { type: 'boolean' },
      volume: { type: 'number', minimum: 0, maximum: 2 },
      muted: { type: 'boolean' },
      crop: {
        type: 'object',
        properties: {
          top: { type: 'number', minimum: 0, maximum: 0.45 },
          right: { type: 'number', minimum: 0, maximum: 0.45 },
          bottom: { type: 'number', minimum: 0, maximum: 0.45 },
          left: { type: 'number', minimum: 0, maximum: 0.45 },
        },
      },
    },
    ['clipId'],
  ),
  async (args) => jsonText(await callChester('update_clip_transform', args)),
)
addTool(
  'set_speed',
  'Video veya ses klibinin oynatma hızını ayarlar (0.1 - 8.0x).',
  objSchema({ clipId: { type: 'string' }, speed: { type: 'number', minimum: 0.1, maximum: 8 } }, ['clipId', 'speed']),
  async (args) => jsonText(await callChester('set_speed', args)),
)
addTool(
  'set_transition',
  'Kliplere giriş/çıkış geçiş efekti uygular.',
  objSchema(
    {
      kind: { type: 'string' },
      side: { type: 'string', enum: ['in', 'out', 'both'] },
      duration: { type: 'number' },
      clipIds: { type: 'array', items: { type: 'string' } },
    },
    ['kind'],
  ),
  async (args) => jsonText(await callChester('set_transition', args)),
)
addTool(
  'add_effect',
  'Seçili veya belirtilen kliplere GPU efekti ekler.',
  objSchema({ type: { type: 'string' }, clipIds: { type: 'array', items: { type: 'string' } } }, ['type']),
  async (args) => jsonText(await callChester('add_effect', args)),
)
addTool(
  'remove_effect',
  'Klipten belirtilen efekti kaldırır.',
  objSchema({ clipId: { type: 'string' }, effectId: { type: 'string' } }, ['clipId', 'effectId']),
  async (args) => jsonText(await callChester('remove_effect', args)),
)
addTool(
  'add_privacy_blur',
  'Seçili veya belirtilen klibe yüz/plaka/özel bilgi gizlemek için sansür (mozaik/bulanıklık) kutusu ekler.',
  objSchema({
    clipId: { type: 'string' },
    x: { type: 'number', minimum: 0, maximum: 1 },
    y: { type: 'number', minimum: 0, maximum: 1 },
    width: { type: 'number', minimum: 0.03, maximum: 1 },
    height: { type: 'number', minimum: 0.03, maximum: 1 },
    amount: { type: 'number', minimum: 0.1, maximum: 1 },
  }),
  async (args) => jsonText(await callChester('add_privacy_blur', args)),
)
addTool(
  'apply_color_grade',
  'Kliplere hazır renk filtresi, temel renk ayarları ve Lumetri renk tekerleği/curves uygular.',
  objSchema({
    clipId: { type: 'string' },
    clipIds: { type: 'array', items: { type: 'string' } },
    filterId: { type: 'string' },
    filterAmount: { type: 'number', minimum: 0, maximum: 1 },
    adjust: { type: 'object', additionalProperties: { type: 'number' } },
    colorGrade: { type: 'object' },
  }),
  async (args) => jsonText(await callChester('apply_color_grade', args)),
)
addTool('list_effects', 'Chester içindeki tüm GPU efekt türlerini döner.', objSchema(), async () => jsonText(await callChester('list_effects')))
addTool('list_transitions', 'Chester içindeki tüm geçiş türlerini döner.', objSchema(), async () => jsonText(await callChester('list_transitions')))
addTool(
  'add_text',
  'Zaman çizelgesine metin / başlık klibi ekler.',
  objSchema(
    {
      content: { type: 'string' },
      start: { type: 'number' },
      duration: { type: 'number' },
      fontSize: { type: 'number' },
      color: { type: 'string' },
      animation: { type: 'string' },
    },
    ['content'],
  ),
  async (args) => jsonText(await callChester('add_text', args)),
)
addTool(
  'update_text',
  'Var olan bir yazı klibini günceller.',
  objSchema(
    {
      clipId: { type: 'string' },
      content: { type: 'string' },
      fontSize: { type: 'number' },
      color: { type: 'string' },
      bold: { type: 'boolean' },
      italic: { type: 'boolean' },
      bgColor: { type: 'string' },
      bgOpacity: { type: 'number', minimum: 0, maximum: 1 },
      animation: { type: 'string' },
    },
    ['clipId'],
  ),
  async (args) => jsonText(await callChester('update_text', args)),
)
addTool(
  'add_graphic_template',
  'Hazır animasyonlu grafik şablonu ekler.',
  objSchema({ templateId: { type: 'string' }, start: { type: 'number' } }, ['templateId']),
  async (args) => jsonText(await callChester('add_graphic_template', args)),
)
addTool(
  'add_marker',
  'Zaman çizelgesine işaretçi ekler.',
  objSchema({ time: { type: 'number' }, label: { type: 'string' }, color: { type: 'string' } }),
  async (args) => jsonText(await callChester('add_marker', args)),
)
addTool(
  'remove_marker',
  'Zaman çizelgesinden belirtilen işaretçiyi siler.',
  objSchema({ markerId: { type: 'string' } }, ['markerId']),
  async (args) => jsonText(await callChester('remove_marker', args)),
)
addTool(
  'get_youtube_chapters',
  'Zaman çizelgesindeki işaretçilerden YouTube açıklama zaman damgaları (00:00 Giriş...) üretir.',
  objSchema(),
  async () => jsonText(await callChester('get_youtube_chapters')),
)
addTool(
  'set_track_mixer',
  'Kanal mikser ayarlarını günceller.',
  objSchema(
    {
      trackId: { type: 'string' },
      gain: { type: 'number', minimum: 0, maximum: 2 },
      pan: { type: 'number', minimum: -1, maximum: 1 },
      muted: { type: 'boolean' },
      solo: { type: 'boolean' },
      ducking: { type: 'boolean' },
    },
    ['trackId'],
  ),
  async (args) => jsonText(await callChester('set_track_mixer', args)),
)
addTool('detect_beats', 'Ses/video klibindeki ritim vuruşlarını işaretler.', objSchema({ clipId: { type: 'string' } }), async (args) =>
  jsonText(await callChester('detect_beats', args)),
)
addTool(
  'normalize_loudness',
  'Klibin ses seviyesini hedef dB düzeyine (-14 dB) dengeler.',
  objSchema({ clipId: { type: 'string' }, targetDb: { type: 'number' } }),
  async (args) => jsonText(await callChester('normalize_loudness', args)),
)
addTool('auto_reframe_vertical', 'Projeyi otomatik 9:16 dikey formata çevirir.', objSchema(), async () =>
  jsonText(await callChester('auto_reframe_vertical')),
)
addTool(
  'capture_frame',
  'Önizleme karesini JPEG olarak yakalar.',
  objSchema({ time: { type: 'number', minimum: 0 }, width: { type: 'number' } }),
  async (args) => {
    const res = await callChester('capture_frame', args)
    return {
      content: [
        { type: 'image', data: res.base64, mimeType: res.mimeType || 'image/jpeg' },
        { type: 'text', text: JSON.stringify({ width: res.width, height: res.height, playhead: res.playhead }) },
      ],
    }
  },
)
addTool(
  'export_project',
  'Projeyi MP4 olarak dışa aktarır (kullanıcı onayı ister).',
  objSchema({
    outputPath: { type: 'string' },
    height: { type: 'number' },
    fps: { type: 'number' },
    quality: { type: 'integer', minimum: 1, maximum: 3 },
  }),
  async (args) => jsonText(await callChester('export_project', args)),
)

/* ── Zero-Dependency MCP JSON-RPC 2.0 Stdio Transport ──────── */

let useContentLength = false

function sendRpc(msg) {
  const json = JSON.stringify(msg)
  if (useContentLength) {
    const len = Buffer.byteLength(json, 'utf8')
    process.stdout.write(`Content-Length: ${len}\r\n\r\n${json}`)
  } else {
    process.stdout.write(`${json}\n`)
  }
}

async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== 'object') return
  const { id, method, params } = msg
  const hasId = id !== undefined && id !== null

  if (!hasId) {
    return
  }

  try {
    if (method === 'initialize') {
      const requested = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '2024-11-05'
      const supported = ['2024-11-05', '2025-03-26', '2025-06-18']
      const protocolVersion = supported.includes(requested) ? requested : '2024-11-05'
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: 'chester-video-editor',
            version: '3.2.0',
          },
        },
      })
      return
    }

    if (method === 'ping') {
      sendRpc({ jsonrpc: '2.0', id, result: {} })
      return
    }

    if (method === 'tools/list') {
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          tools: Array.from(tools.values()).map((t) => t.definition),
        },
      })
      return
    }

    if (method === 'tools/call') {
      const toolName = String(params?.name || '')
      const entry = tools.get(toolName)
      if (!entry) {
        sendRpc({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Bilinmeyen araç: ${toolName}` },
        })
        return
      }
      try {
        const out = await entry.handler(params?.arguments ?? {})
        sendRpc({ jsonrpc: '2.0', id, result: out })
      } catch (err) {
        sendRpc({ jsonrpc: '2.0', id, result: errResult(err) })
      }
      return
    }

    if (method === 'resources/list') {
      sendRpc({ jsonrpc: '2.0', id, result: { resources: [] } })
      return
    }

    if (method === 'prompts/list') {
      sendRpc({ jsonrpc: '2.0', id, result: { prompts: [] } })
      return
    }

    sendRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Desteklenmeyen metot: ${method}` },
    })
  } catch (err) {
    sendRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
    })
  }
}

let buf = Buffer.alloc(0)

function processBuffer() {
  while (buf.length > 0) {
    // Check Content-Length header framing
    const headerCheck = buf.subarray(0, Math.min(buf.length, 64)).toString('utf8')
    if (/^Content-Length:/i.test(headerCheck)) {
      useContentLength = true
      const sepIdx = buf.indexOf('\r\n\r\n')
      if (sepIdx === -1) return
      const headerStr = buf.subarray(0, sepIdx).toString('utf8')
      const m = /Content-Length:\s*(\d+)/i.exec(headerStr)
      if (!m) {
        buf = buf.subarray(sepIdx + 4)
        continue
      }
      const len = parseInt(m[1], 10)
      const totalNeeded = sepIdx + 4 + len
      if (buf.length < totalNeeded) return
      const bodyStr = buf.subarray(sepIdx + 4, totalNeeded).toString('utf8')
      buf = buf.subarray(totalNeeded)
      try {
        void handleRpcMessage(JSON.parse(bodyStr))
      } catch {}
      continue
    }

    // Standard MCP newline-delimited JSON
    const nlIdx = buf.indexOf(0x0a)
    if (nlIdx === -1) return
    const line = buf.subarray(0, nlIdx).toString('utf8').trim()
    buf = buf.subarray(nlIdx + 1)
    if (!line) continue
    try {
      void handleRpcMessage(JSON.parse(line))
    } catch {}
  }
}

process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)])
  processBuffer()
})

process.stdin.resume()
