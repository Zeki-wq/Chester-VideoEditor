#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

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
    throw new Error('Chester bridge.json dosyası geçersiz.')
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

const server = new McpServer({ name: 'chester-video-editor', version: '3.1.0' })
const catalog = []

function addTool(name, description, inputSchema, handler) {
  catalog.push({ name, description })
  server.registerTool(
    name,
    inputSchema ? { description, inputSchema } : { description },
    async (args = {}) => {
      try {
        return await handler(args)
      } catch (err) {
        return errResult(err)
      }
    },
  )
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
  ],
  'zaman-cizelgesi': [
    'add_clip',
    'trim_clip',
    'split_clip',
    'move_clip',
    'duplicate_clips',
    'delete_clip',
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
    'apply_color_grade',
    'list_effects',
    'list_transitions',
  ],
  'yazi-grafik-isaretci': ['add_text', 'update_text', 'add_graphic_template', 'add_marker', 'remove_marker'],
  'ses-otomasyon': ['set_track_mixer', 'detect_beats', 'normalize_loudness', 'auto_reframe_vertical'],
  'onizleme-cikti': ['capture_frame', 'export_project'],
}

addTool(
  'verify_chester_connection',
  'Chester masaüstü editörüyle AI Köprüsü bağlantısını doğrular, sürümü ve açık projenin özetini döner.',
  undefined,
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
  undefined,
  async () =>
    jsonText(Object.fromEntries(Object.entries(toolCategories).map(([category, tools]) => [category, { tools, count: tools.length }]))),
)

addTool(
  'list_tools_by_category',
  'Belirtilen Chester araç kategorisindeki MCP araçlarını listeler.',
  { category: z.string().describe('baglanti, proje-sekans, zaman-cizelgesi, goruntu-renk-efekt, yazi-grafik-isaretci, ses-otomasyon, onizleme-cikti') },
  async (args) => {
    const category = String(args.category || '').trim()
    const tools = toolCategories[category]
    if (!tools) throw new Error(`Bilinmeyen kategori. Mevcutlar: ${Object.keys(toolCategories).join(', ')}`)
    return jsonText({ category, tools: tools.map((n) => catalog.find((c) => c.name === n) || { name: n, description: '' }) })
  },
)

addTool(
  'search_tools',
  'Anahtar kelimeyle Chester MCP araçlarında arama yapar.',
  { query: z.string() },
  async (args) => {
    const q = String(args.query || '').trim().toLowerCase()
    const matches = !q ? catalog : catalog.filter((t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
    return jsonText({ query: q, count: matches.length, tools: matches })
  },
)

addTool('get_project_state', 'Mevcut Chester projesinin sekansını, boyutunu, kanallarını, kliplerini, işaretçilerini ve oynatma imlecini döner.', undefined, async () =>
  jsonText(await callChester('get_project_state')),
)
addTool('list_assets', 'Medya havuzundaki tüm içe aktarılmış video, ses ve görsel dosyalarını listeler.', undefined, async () =>
  jsonText(await callChester('list_assets')),
)
addTool('import_media', 'Yerel diskten bir veya daha fazla medya dosyasını Chester projesine içe aktarır.', { paths: z.array(z.string()).min(1) }, async (args) =>
  jsonText(await callChester('import_media', args)),
)
addTool('save_project', 'Mevcut Chester projesini (.chester) diske kaydeder.', undefined, async () =>
  jsonText(await callChester('save_project')),
)
addTool('list_sequences', 'Projedeki tüm sekansları ve aktif sekansı listeler.', undefined, async () =>
  jsonText(await callChester('list_sequences')),
)
addTool('create_sequence', 'Projede yeni bir sekans oluşturur ve aktif hale getirir.', { name: z.string().optional() }, async (args) =>
  jsonText(await callChester('create_sequence', args)),
)
addTool('switch_sequence', 'Belirtilen sekans kimliğine geçiş yapar.', { sequenceId: z.string() }, async (args) =>
  jsonText(await callChester('switch_sequence', args)),
)
addTool(
  'set_project_settings',
  'Proje adını, çözünürlüğünü, fps değerini veya ana ses düzeyini günceller.',
  { name: z.string().optional(), width: z.number().int().min(320).max(3840).optional(), height: z.number().int().min(320).max(3840).optional(), fps: z.number().int().min(15).max(60).optional(), masterVolume: z.number().min(0).max(2).optional() },
  async (args) => jsonText(await callChester('set_project_settings', args)),
)
addTool(
  'add_clip',
  'Medya havuzundaki bir varlığı zaman çizelgesine klip olarak ekler.',
  { assetId: z.string(), trackId: z.string().optional(), start: z.number().optional(), inPoint: z.number().optional(), duration: z.number().optional() },
  async (args) => jsonText(await callChester('add_clip', args)),
)
addTool(
  'trim_clip',
  'Var olan bir klibin başlangıç, süre veya inPoint değerlerini düzenler.',
  { clipId: z.string(), start: z.number().optional(), duration: z.number().optional(), inPoint: z.number().optional() },
  async (args) => jsonText(await callChester('trim_clip', args)),
)
addTool('split_clip', 'Belirtilen klibi verilen zaman noktasından ikiye böler.', { clipId: z.string(), time: z.number() }, async (args) =>
  jsonText(await callChester('split_clip', args)),
)
addTool('move_clip', 'Klibi yeni bir zaman konumuna veya başka bir kanala taşır.', { clipId: z.string(), start: z.number(), trackId: z.string().optional() }, async (args) =>
  jsonText(await callChester('move_clip', args)),
)
addTool('duplicate_clips', 'Belirtilen veya seçili klipleri çoğaltır.', { clipIds: z.array(z.string()).optional() }, async (args) =>
  jsonText(await callChester('duplicate_clips', args)),
)
addTool('delete_clip', 'Verilen ID listesindeki klipleri siler (4+ klipte uygulama içi onay ister).', { clipIds: z.array(z.string()).min(1), ripple: z.boolean().optional() }, async (args) =>
  jsonText(await callChester('delete_clip', args)),
)
addTool('set_playhead', 'Oynatma imlecini belirtilen saniyeye taşır.', { time: z.number().min(0) }, async (args) =>
  jsonText(await callChester('set_playhead', args)),
)
addTool('set_in_out', 'Zaman çizelgesinde Giriş/Çıkış (I/O) aralığını ayarlar veya temizler.', { inPoint: z.number().min(0).nullable().optional(), outPoint: z.number().min(0).nullable().optional(), clear: z.boolean().optional() }, async (args) =>
  jsonText(await callChester('set_in_out', args)),
)
addTool('undo', 'Son yapılan kurgu işlemlerini geri alır.', { steps: z.number().int().min(1).max(20).optional() }, async (args) =>
  jsonText(await callChester('undo', args)),
)
addTool('redo', 'Geri alınan işlemleri yeniden uygular.', { steps: z.number().int().min(1).max(20).optional() }, async (args) =>
  jsonText(await callChester('redo', args)),
)
addTool(
  'update_clip_transform',
  'Klibin konum, ölçek, döndürme, opaklık, çevirme, ses ve kırpma ayarlarını günceller.',
  {
    clipId: z.string(),
    x: z.number().min(-2).max(2).optional(),
    y: z.number().min(-2).max(2).optional(),
    scale: z.number().min(0.05).max(8).optional(),
    rotation: z.number().optional(),
    opacity: z.number().min(0).max(1).optional(),
    flipH: z.boolean().optional(),
    flipV: z.boolean().optional(),
    volume: z.number().min(0).max(2).optional(),
    muted: z.boolean().optional(),
    crop: z.object({ top: z.number().min(0).max(0.45).optional(), right: z.number().min(0).max(0.45).optional(), bottom: z.number().min(0).max(0.45).optional(), left: z.number().min(0).max(0.45).optional() }).optional(),
  },
  async (args) => jsonText(await callChester('update_clip_transform', args)),
)
addTool('set_speed', 'Video veya ses klibinin oynatma hızını ayarlar (0.1 - 4.0x).', { clipId: z.string(), speed: z.number().min(0.1).max(4) }, async (args) =>
  jsonText(await callChester('set_speed', args)),
)
addTool('set_transition', 'Kliplere giriş/çıkış geçiş efekti uygular.', { kind: z.string(), side: z.enum(['in', 'out', 'both']).optional(), duration: z.number().optional(), clipIds: z.array(z.string()).optional() }, async (args) =>
  jsonText(await callChester('set_transition', args)),
)
addTool('add_effect', 'Seçili veya belirtilen kliplere GPU efekti ekler.', { type: z.string(), clipIds: z.array(z.string()).optional() }, async (args) =>
  jsonText(await callChester('add_effect', args)),
)
addTool('remove_effect', 'Klipten belirtilen efekti kaldırır.', { clipId: z.string(), effectId: z.string() }, async (args) =>
  jsonText(await callChester('remove_effect', args)),
)
addTool(
  'apply_color_grade',
  'Kliplere hazır renk filtresi, temel renk ayarları ve Lumetri renk tekerleği/curves uygular.',
  { clipId: z.string().optional(), clipIds: z.array(z.string()).optional(), filterId: z.string().optional(), filterAmount: z.number().min(0).max(1).optional(), adjust: z.record(z.string(), z.number()).optional(), colorGrade: z.record(z.string(), z.unknown()).optional() },
  async (args) => jsonText(await callChester('apply_color_grade', args)),
)
addTool('list_effects', 'Chester içindeki tüm GPU efekt türlerini döner.', undefined, async () => jsonText(await callChester('list_effects')))
addTool('list_transitions', 'Chester içindeki tüm geçiş türlerini döner.', undefined, async () => jsonText(await callChester('list_transitions')))
addTool('add_text', 'Zaman çizelgesine metin / başlık klibi ekler.', { content: z.string(), start: z.number().optional(), duration: z.number().optional(), fontSize: z.number().optional(), color: z.string().optional(), animation: z.string().optional() }, async (args) =>
  jsonText(await callChester('add_text', args)),
)
addTool(
  'update_text',
  'Var olan bir yazı klibini günceller.',
  { clipId: z.string(), content: z.string().optional(), fontSize: z.number().optional(), color: z.string().optional(), bold: z.boolean().optional(), italic: z.boolean().optional(), bgColor: z.string().optional(), bgOpacity: z.number().min(0).max(1).optional(), animation: z.string().optional() },
  async (args) => jsonText(await callChester('update_text', args)),
)
addTool('add_graphic_template', 'Hazır animasyonlu grafik şablonu ekler.', { templateId: z.string(), start: z.number().optional() }, async (args) =>
  jsonText(await callChester('add_graphic_template', args)),
)
addTool('add_marker', 'Zaman çizelgesine işaretçi ekler.', { time: z.number().optional(), label: z.string().optional(), color: z.string().optional() }, async (args) =>
  jsonText(await callChester('add_marker', args)),
)
addTool('remove_marker', 'Zaman çizelgesinden belirtilen işaretçiyi siler.', { markerId: z.string() }, async (args) =>
  jsonText(await callChester('remove_marker', args)),
)
addTool('set_track_mixer', 'Kanal mikser ayarlarını günceller.', { trackId: z.string(), gain: z.number().min(0).max(2).optional(), pan: z.number().min(-1).max(1).optional(), muted: z.boolean().optional(), solo: z.boolean().optional(), ducking: z.boolean().optional() }, async (args) =>
  jsonText(await callChester('set_track_mixer', args)),
)
addTool('detect_beats', 'Ses/video klibindeki ritim vuruşlarını işaretler.', { clipId: z.string().optional() }, async (args) =>
  jsonText(await callChester('detect_beats', args)),
)
addTool('normalize_loudness', 'Klibin ses seviyesini hedef dB düzeyine (-14 dB) dengeler.', { clipId: z.string().optional(), targetDb: z.number().optional() }, async (args) =>
  jsonText(await callChester('normalize_loudness', args)),
)
addTool('auto_reframe_vertical', 'Projeyi otomatik 9:16 dikey formata çevirir.', undefined, async () =>
  jsonText(await callChester('auto_reframe_vertical')),
)
addTool('capture_frame', 'Önizleme karesini JPEG olarak yakalar.', { time: z.number().min(0).optional(), width: z.number().optional() }, async (args) => {
  const res = await callChester('capture_frame', args)
  return {
    content: [
      { type: 'image', data: res.base64, mimeType: res.mimeType || 'image/jpeg' },
      { type: 'text', text: JSON.stringify({ width: res.width, height: res.height, playhead: res.playhead }) },
    ],
  }
})
addTool('export_project', 'Projeyi MP4 olarak dışa aktarır (kullanıcı onayı ister).', { outputPath: z.string().optional(), height: z.number().optional(), fps: z.number().optional(), quality: z.number().int().min(1).max(3).optional() }, async (args) =>
  jsonText(await callChester('export_project', args)),
)

const transport = new StdioServerTransport()
await server.connect(transport)
