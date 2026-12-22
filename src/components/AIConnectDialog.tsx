import { useEffect, useState } from 'react'
import { Check, CheckCircle2, Copy, Power, ShieldCheck, Sparkles, Wand2, Zap } from 'lucide-react'
import { create } from 'zustand'
import { Modal } from './ui'
import { bridge } from '../lib/media'
import { runAiCommand } from '../lib/aiCommands'
import { useEditor } from '../store'

declare const __DEV_MCP_PATH__: string

export interface AiBridgeInfo {
  enabled: boolean
  port: number
  url: string
  bridgePath: string
  mcpScriptPath: string
  nodeAvailable?: boolean
  spawnCommand?: string
  spawnArgs?: string[]
  spawnEnv?: Record<string, string>
  installedClients?: Record<string, boolean>
}

interface AiBridgeUIStore {
  info: AiBridgeInfo | null
  open: boolean
  busy: boolean
  error: string
  setOpen: (open: boolean) => void
  refresh: () => Promise<void>
  toggle: () => Promise<void>
}

export const useAiBridgeUI = create<AiBridgeUIStore>((set, get) => ({
  info: null,
  open: false,
  busy: false,
  error: '',
  setOpen: (open) => set({ open }),
  refresh: async () => {
    if (!bridge?.aiInfo) return
    try {
      const info = await bridge.aiInfo()
      set({ info, error: '' })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'AI köprü bilgisi alınamadı' })
    }
  },
  toggle: async () => {
    if (!bridge || get().busy) return
    set({ busy: true, error: '' })
    try {
      const cur = get().info?.enabled
      const next = cur ? await bridge.aiDisable?.() : await bridge.aiEnable?.()
      if (next) set({ info: next })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'AI köprüsü değiştirilemedi' })
    } finally {
      set({ busy: false })
    }
  },
}))

type ClientTab = 'claude-desktop' | 'claude-code' | 'cursor' | 'windsurf' | 'codex' | 'antigravity' | 'opencode'
type SourceMode = 'local' | 'github'
type AiProviderKind = 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'local'

const GITHUB_MCP_SPEC = 'github:Zeki-wq/Chester-mcp-a-agent'

const PROVIDER_PLACEHOLDERS: Record<AiProviderKind, { model: string; baseUrl: string; keyHint: string }> = {
  openai: { model: 'gpt-4.1-mini', baseUrl: 'https://api.openai.com/v1', keyHint: 'sk-...' },
  anthropic: { model: 'claude-3-5-haiku-latest', baseUrl: 'https://api.anthropic.com', keyHint: 'sk-ant-...' },
  gemini: { model: 'gemini-2.5-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', keyHint: 'AIza...' },
  openrouter: { model: 'openai/gpt-4.1-mini', baseUrl: 'https://openrouter.ai/api/v1', keyHint: 'sk-or-...' },
  local: { model: 'llama3.2', baseUrl: 'http://localhost:11434/v1', keyHint: 'Opsiyonel' },
}

export function AIConnectDialog() {
  const open = useAiBridgeUI((s) => s.open)
  const setOpen = useAiBridgeUI((s) => s.setOpen)
  const info = useAiBridgeUI((s) => s.info)
  const busy = useAiBridgeUI((s) => s.busy)
  const bridgeError = useAiBridgeUI((s) => s.error)
  const toggle = useAiBridgeUI((s) => s.toggle)
  const refresh = useAiBridgeUI((s) => s.refresh)

  const [tab, setTab] = useState<ClientTab>('claude-desktop')
  const [sourceMode, setSourceMode] = useState<SourceMode>('local')
  const [copied, setCopied] = useState(false)
  const [installingClient, setInstallingClient] = useState<string>('')
  const [bridgeTestMsg, setBridgeTestMsg] = useState('')
  const [provider, setProvider] = useState<AiProviderKind>('gemini')
  const [model, setModel] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [hasApiKey, setHasApiKey] = useState(false)
  const [savingProvider, setSavingProvider] = useState(false)
  const [testingProvider, setTestingProvider] = useState(false)
  const [providerMessage, setProviderMessage] = useState('')
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [panelMode, setPanelMode] = useState<'connections' | 'assistant'>('connections')
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string; command?: { method: string; params: Record<string, unknown> } }>>([])

  useEffect(() => {
    if (open) void refresh()
  }, [open, refresh])

  useEffect(() => {
    if (!open || !bridge?.aiProviderConfig) return
    void bridge.aiProviderConfig().then((config) => {
      setProvider(config.provider)
      setModel(config.model)
      setBaseUrl(config.baseUrl)
      setHasApiKey(config.hasApiKey)
      setApiKey('')
    })
  }, [open])

  const saveProvider = async () => {
    if (!bridge?.aiProviderSave) return
    setSavingProvider(true)
    setProviderMessage('')
    try {
      const config = await bridge.aiProviderSave({ provider, model, baseUrl, apiKey: apiKey || undefined })
      setHasApiKey(config.hasApiKey)
      setApiKey('')
      setProviderMessage('Sağlayıcı ayarları güvenli olarak kaydedildi.')
    } catch (err) {
      setProviderMessage(err instanceof Error ? err.message : 'Sağlayıcı ayarı kaydedilemedi.')
    } finally {
      setSavingProvider(false)
    }
  }

  const testProvider = async () => {
    if (!bridge?.aiProviderTest || testingProvider) return
    setTestingProvider(true)
    setProviderMessage('')
    try {
      const res = await bridge.aiProviderTest()
      setProviderMessage(`Bağlantı başarılı (${res.provider} / ${res.model} · ${res.latencyMs} ms)`)
    } catch (err) {
      setProviderMessage(err instanceof Error ? `Test başarısız: ${err.message}` : 'Test başarısız')
    } finally {
      setTestingProvider(false)
    }
  }

  const testBridge = async () => {
    if (!bridge?.aiTestBridge) return
    setBridgeTestMsg('Test ediliyor…')
    try {
      const res = await bridge.aiTestBridge()
      setBridgeTestMsg(`Köprü sağlıklı · ${res.latencyMs} ms · Proje: ${res.projectName} (${res.clipCount} klip)`)
      await refresh()
    } catch (err) {
      setBridgeTestMsg(err instanceof Error ? `Hata: ${err.message}` : 'Köprü testi başarısız')
    }
  }

  const installClient = async (target: string) => {
    if (!bridge?.aiInstallClient || installingClient) return
    setInstallingClient(target)
    setBridgeTestMsg('')
    try {
      const res = await bridge.aiInstallClient(target)
      if (res?.info) useAiBridgeUI.setState({ info: res.info })
      const names = res?.updated?.map((u) => u.client).join(', ') || target
      setBridgeTestMsg(`Kuruldu (${names}) — AI uygulamasını yeniden başlatınca "chester" araçları hazır olur.`)
    } catch (err) {
      setBridgeTestMsg(err instanceof Error ? `Kurulum hatası: ${err.message}` : 'Kurulum başarısız')
    } finally {
      setInstallingClient('')
    }
  }

  const sendChat = async () => {
    if (!bridge?.aiProviderChat || !chatInput.trim() || chatBusy) return
    const content = chatInput.trim()
    const next = [...chatMessages, { role: 'user' as const, content }]
    setChatMessages(next)
    setChatInput('')
    setChatBusy(true)
    try {
      const state = useEditor.getState()
      const projectContext = {
        name: state.project.name,
        width: state.project.width,
        height: state.project.height,
        fps: state.project.fps,
        duration: Number((state.project.clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0)).toFixed(2)),
        selectedClipIds: state.selected,
        clips: state.project.clips.map((clip) => ({
          id: clip.id,
          name: clip.name,
          type: clip.type,
          start: Number(clip.start.toFixed(2)),
          duration: Number(clip.duration.toFixed(2)),
        })),
      }
      const response = await bridge.aiProviderChat({
        messages: [
          {
            role: 'system',
            content:
              `Sen Chester video editörünün yardımcı asistanısın. Türkçe yanıt ver. Her zaman yalnızca geçerli JSON döndür: {"message":"kısa Türkçe açıklama","command":null} veya {"message":"...","command":{"method":"mevcut_komut","params":{}}}. Komut gerekiyorsa mevcut Chester komutlarından birini seç: get_project_state, list_assets, save_project, list_sequences, create_sequence, switch_sequence, set_project_settings, set_watermark, set_blur_background, apply_brand_kit, trim_clip, split_clip, move_clip, duplicate_clips, delete_clip, detach_audio, apply_jl_cut, freeze_frame, detect_scenes, set_playhead, set_in_out, update_clip_transform, set_speed, set_transition, add_effect, remove_effect, add_privacy_blur, apply_color_grade, add_text, update_text, add_graphic_template, add_marker, remove_marker, get_youtube_chapters, set_track_mixer, detect_beats, normalize_loudness, auto_reframe_vertical, undo, redo. Seçili klipler için selectedClipIds listesini kullan. Emin değilsen command null döndür. Mevcut proje bağlamı: ${JSON.stringify(projectContext)}`,
          },
          ...next,
        ],
      })
      let parsed: { message?: string; command?: { method?: string; params?: Record<string, unknown> } } | null = null
      try {
        const raw = response.text.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim()
        parsed = JSON.parse(raw)
      } catch {
        parsed = null
      }
      const command = parsed?.command?.method
        ? { method: parsed.command.method, params: parsed.command.params ?? {} }
        : undefined
      setChatMessages((current) => [...current, { role: 'assistant', content: parsed?.message || response.text, ...(command ? { command } : {}) }])
    } catch (err) {
      setChatMessages((current) => [
        ...current,
        { role: 'assistant', content: err instanceof Error ? `Hata: ${err.message}` : 'AI yanıt veremedi.' },
      ])
    } finally {
      setChatBusy(false)
    }
  }

  const devMcpPath = typeof __DEV_MCP_PATH__ === 'string' && __DEV_MCP_PATH__ ? __DEV_MCP_PATH__ : ''
  const resolvedScriptPath = info?.mcpScriptPath || devMcpPath
  const scriptPath = resolvedScriptPath || 'C:\\...\\Chester\\mcp\\chester-mcp.mjs'
  const isWin = (bridge?.platform ?? (navigator.userAgent.includes('Windows') ? 'win32' : 'linux')) === 'win32'
  const mcpCmd = sourceMode === 'github' ? (isWin ? 'cmd' : 'npx') : info?.spawnCommand || 'node'
  const mcpArgs =
    sourceMode === 'github'
      ? isWin
        ? ['/c', 'npx', '-y', GITHUB_MCP_SPEC]
        : ['-y', GITHUB_MCP_SPEC]
      : info?.spawnArgs?.length
        ? info.spawnArgs
        : [scriptPath]
  const mcpEnv = sourceMode === 'local' && info?.spawnEnv ? info.spawnEnv : undefined
  const cliCmd =
    sourceMode === 'github'
      ? isWin
        ? `cmd /c npx -y ${GITHUB_MCP_SPEC}`
        : `npx -y ${GITHUB_MCP_SPEC}`
      : `"${mcpCmd}" "${mcpArgs[0] || scriptPath}"`

  const serverObj = {
    command: mcpCmd,
    args: mcpArgs,
    ...(mcpEnv ? { env: mcpEnv } : {}),
  }

  const snippets: Record<ClientTab, { title: string; hint: string; code: string; autoInstallKey?: string }> = {
    'claude-desktop': {
      title: 'Claude Desktop',
      autoInstallKey: 'claude-desktop',
      hint: 'Tek tıkla otomatik kurabilir veya %APPDATA%\\Claude\\claude_desktop_config.json dosyasına ekleyebilirsin:',
      code: JSON.stringify({ mcpServers: { chester: serverObj } }, null, 2),
    },
    cursor: {
      title: 'Cursor',
      autoInstallKey: 'cursor',
      hint: 'Tek tıkla kur veya ~/.cursor/mcp.json dosyasına ekle:',
      code: JSON.stringify({ mcpServers: { chester: serverObj } }, null, 2),
    },
    windsurf: {
      title: 'Windsurf',
      autoInstallKey: 'windsurf',
      hint: 'Tek tıkla kur veya ~/.codeium/windsurf/mcp_config.json dosyasına ekle:',
      code: JSON.stringify({ mcpServers: { chester: serverObj } }, null, 2),
    },
    antigravity: {
      title: 'Antigravity',
      autoInstallKey: 'antigravity',
      hint: 'Tek tıkla kur veya ~/.gemini/antigravity/mcp_config.json dosyasına ekle:',
      code: JSON.stringify({ mcpServers: { chester: serverObj } }, null, 2),
    },
    codex: {
      title: 'Codex CLI',
      autoInstallKey: 'codex',
      hint: 'Tek tıkla kur, terminalden ekle veya ~/.codex/config.toml dosyasına yapıştır:',
      code: `# Terminal komutu:\ncodex mcp add chester -- ${cliCmd}\n\n# veya ~/.codex/config.toml:\n[mcp_servers.chester]\ncommand = ${JSON.stringify(mcpCmd)}\nargs = ${JSON.stringify(mcpArgs)}${sourceMode === 'github' ? '\nstartup_timeout_sec = 45' : ''}`,
    },
    'claude-code': {
      title: 'Claude Code',
      hint: 'Terminalde tek komutla ekle:',
      code: `claude mcp add --transport stdio chester -- ${cliCmd}`,
    },
    opencode: {
      title: 'OpenCode',
      autoInstallKey: 'opencode',
      hint: 'Tek tıkla kur veya ~/.config/opencode/opencode.json dosyasına ekle:',
      code: JSON.stringify(
        {
          $schema: 'https://opencode.ai/config.json',
          mcp: {
            chester: {
              type: 'local',
              command: [mcpCmd, ...mcpArgs],
              ...(mcpEnv ? { environment: mcpEnv } : {}),
              enabled: true,
            },
          },
        },
        null,
        2,
      ),
    },
  }

  const activeSnippet = snippets[tab]
  const clientSummary = Object.values(snippets).map((s) => s.title)
  const ph = PROVIDER_PLACEHOLDERS[provider]

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {}
  }

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="AI Stüdyosu — MCP Köprüsü ve Asistan" width={720}>
      <div className="ai-dialog">
        <div className="ai-hero">
          <div>
            <span className="ai-eyebrow">CHESTER AI &amp; MCP v3.2</span>
            <h3>AI ajanlarını tek tıkla bağla</h3>
            <p>
              Sıfır bağımlılıklı yerel MCP köprüsü ile Claude, Cursor, Windsurf, Codex, Antigravity ve OpenCode anında
              bağlanır (Node.js yoksa bile dahili Electron motorunu kullanır).
            </p>
          </div>
          <div className="ai-client-count">{clientSummary.length} istemci</div>
        </div>
        <div className="ai-mode-tabs" role="tablist" aria-label="AI görünümü">
          <button type="button" className={panelMode === 'connections' ? 'active' : ''} onClick={() => setPanelMode('connections')}>
            MCP Köprüsü &amp; Ajanlar
          </button>
          <button type="button" className={panelMode === 'assistant' ? 'active' : ''} onClick={() => setPanelMode('assistant')}>
            Dahili AI Asistanı
          </button>
        </div>
        <div className={`ai-status-card ${info?.enabled ? 'on' : ''}`}>
          <div className="ai-status-left">
            <span className={`ai-dot ${info?.enabled ? 'on' : ''}`} />
            <div>
              <strong>{info?.enabled ? 'AI Köprüsü Etkin' : 'AI Köprüsü Kapalı'}</strong>
              <span>
                {info?.enabled
                  ? `Yerel dinleme: ${info.url} · ${info.nodeAvailable === false ? 'Dahili Node aktif' : 'Hızlı yerel MCP hazır'}`
                  : 'MCP istemcilerinin bağlanabilmesi için yerel köprüyü aç.'}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn-ghost"
              disabled={busy || !bridge?.aiTestBridge}
              onClick={() => void testBridge()}
              title="Köprü bağlantısını ve canlı RPC yanıtını test et"
            >
              <Zap size={13} /> Test Et
            </button>
            <button
              type="button"
              className={info?.enabled ? 'btn-ghost' : 'btn-primary'}
              disabled={busy || !bridge?.aiEnable}
              onClick={() => void toggle()}
            >
              <Power size={14} />
              {info?.enabled ? 'Kapat' : 'Köprüyü Aç'}
            </button>
          </div>
        </div>

        {bridgeTestMsg ? <div className="ai-security" style={{ marginTop: 6 }}><CheckCircle2 size={15} /><span>{bridgeTestMsg}</span></div> : null}
        {!bridge?.aiEnable ? (
          <div className="ai-warn">
            AI Köprüsü yalnızca güncel Chester masaüstü (Electron) penceresinde çalışır.
          </div>
        ) : null}
        {bridgeError ? <div className="ai-warn">{bridgeError}</div> : null}

        {panelMode === 'assistant' ? (
          <>
            <div className="ai-provider-card">
              <div className="ai-provider-head">
                <div>
                  <strong>Dahili Chester AI Sağlayıcısı</strong>
                  <span>OpenAI, Claude, Gemini, OpenRouter veya yerel Ollama / LM Studio bağla.</span>
                </div>
                <span className={`ai-key-state ${hasApiKey || provider === 'local' ? 'ready' : ''}`}>
                  {provider === 'local' ? 'Yerel Mod' : hasApiKey ? 'Anahtar kayıtlı' : 'Kurulmadı'}
                </span>
              </div>
              <div className="ai-provider-grid">
                <label className="select-field">
                  <span>Sağlayıcı</span>
                  <select value={provider} onChange={(e) => setProvider(e.target.value as AiProviderKind)}>
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="openrouter">OpenRouter / DeepSeek / Groq</option>
                    <option value="local">Yerel (Ollama / LM Studio)</option>
                  </select>
                </label>
                <label className="text-field">
                  <span>Model</span>
                  <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={ph.model} />
                </label>
                <label className="text-field">
                  <span>API adresi (opsiyonel)</span>
                  <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder={ph.baseUrl} />
                </label>
                <label className="text-field">
                  <span>API anahtarı {hasApiKey ? '(değiştirmek için)' : ''}</span>
                  <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={hasApiKey ? '••••••••' : ph.keyHint} />
                </label>
              </div>
              <div className="ai-provider-actions">
                <button type="button" className="btn-primary" disabled={savingProvider || !bridge?.aiProviderSave} onClick={() => void saveProvider()}>
                  {savingProvider ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
                <button type="button" className="btn-ghost" disabled={testingProvider || !bridge?.aiProviderTest} onClick={() => void testProvider()}>
                  <Zap size={13} /> {testingProvider ? 'Test ediliyor…' : 'Bağlantıyı Test Et'}
                </button>
                {providerMessage ? <span className="ai-provider-message">{providerMessage}</span> : null}
              </div>
            </div>

            <div className="ai-chat-card">
              <div className="ai-provider-head">
                <div>
                  <strong>Chester AI sohbeti</strong>
                  <span>Renk, kurgu, ses, filigran veya dışa aktarma komutları ver.</span>
                </div>
                <span className={`ai-key-state ${hasApiKey || provider === 'local' ? 'ready' : ''}`}>
                  {hasApiKey || provider === 'local' ? 'Hazır' : 'API anahtarı gerekli'}
                </span>
              </div>
              <div className="ai-chat-messages">
                {!chatMessages.length ? <span className="ai-chat-empty">Örnek: “Sesi videodan ayır, J-Cut uygula ve 9:16 bulanık arka plan aç.”</span> : null}
                {chatMessages.map((message, index) => (
                  <div key={`${message.role}-${index}`} className={`ai-chat-message ${message.role}`}>
                    <div>{message.content}</div>
                    {message.role === 'assistant' && message.command ? (
                      <button
                        type="button"
                        className="ai-command-apply"
                        onClick={async () => {
                          try {
                            await runAiCommand(message.command!.method, message.command!.params)
                            setChatMessages((current) => [...current, { role: 'assistant', content: 'Komut uygulandı.' }])
                          } catch (err) {
                            setChatMessages((current) => [
                              ...current,
                              { role: 'assistant', content: err instanceof Error ? `Komut uygulanamadı: ${err.message}` : 'Komut uygulanamadı.' },
                            ])
                          }
                        }}
                      >
                        Uygula: {message.command.method}
                      </button>
                    ) : null}
                  </div>
                ))}
                {chatBusy ? <div className="ai-chat-message assistant">Düşünüyor…</div> : null}
              </div>
              <div className="ai-chat-compose">
                <textarea
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      void sendChat()
                    }
                  }}
                  placeholder="Chester’a ne yapmak istediğini yaz…"
                  rows={2}
                />
                <button type="button" className="btn-primary" disabled={chatBusy || !chatInput.trim() || !bridge?.aiProviderChat} onClick={() => void sendChat()}>
                  Gönder
                </button>
              </div>
              <span className="ai-chat-hint">Göndermek için Ctrl+Enter · Hızlı komutlar için Ctrl+K</span>
            </div>
          </>
        ) : (
          <>
            <div className="ai-security">
              <ShieldCheck size={16} />
              <div>
                <strong>Tek Tık Kurulum &amp; Güvenlik</strong>
                <p>
                  Köprü yalnızca <code>127.0.0.1</code> üzerinde rastgele Bearer token ile çalışır. Aşağıdan kullandığın
                  AI aracını tek tıkla yapılandırabilirsin (eski ayarlar <code>.bak</code> olarak yedeklenir).
                </p>
              </div>
            </div>

            <div className="ai-clients">
              <div className="ai-source-switch" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
                <button
                  type="button"
                  className={sourceMode === 'local' ? 'btn-primary' : 'btn-ghost'}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    setSourceMode('local')
                    setCopied(false)
                  }}
                >
                  Anında Yerel MCP (Önerilen)
                </button>
                <button
                  type="button"
                  className={sourceMode === 'github' ? 'btn-primary' : 'btn-ghost'}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    setSourceMode('github')
                    setCopied(false)
                  }}
                >
                  GitHub npx Paketi
                </button>
                {bridge?.aiInstallClient ? (
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ marginLeft: 'auto', padding: '4px 10px', fontSize: 11.5 }}
                    disabled={!!installingClient}
                    onClick={() => void installClient('all')}
                  >
                    <Wand2 size={12} /> {installingClient === 'all' ? 'Kuruluyor…' : 'Tüm İstemcilere Otomatik Kur'}
                  </button>
                ) : null}
              </div>
              <div className="ai-tabs">
                {(Object.keys(snippets) as ClientTab[]).map((id) => {
                  const isInstalled = !!info?.installedClients?.[id]
                  return (
                    <button
                      key={id}
                      type="button"
                      className={tab === id ? 'active' : ''}
                      onClick={() => {
                        setTab(id)
                        setCopied(false)
                      }}
                    >
                      {snippets[id].title} {isInstalled ? '✓' : ''}
                    </button>
                  )
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, margin: '6px 0' }}>
                <p className="ai-hint" style={{ margin: 0 }}>{activeSnippet.hint}</p>
                {activeSnippet.autoInstallKey && bridge?.aiInstallClient ? (
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: '4px 10px', fontSize: 11.5, whiteSpace: 'nowrap' }}
                    disabled={!!installingClient}
                    onClick={() => void installClient(activeSnippet.autoInstallKey!)}
                  >
                    <Wand2 size={12} /> {installingClient === activeSnippet.autoInstallKey ? 'Kuruluyor…' : `${activeSnippet.title} Kur`}
                  </button>
                ) : null}
              </div>
              <div className="ai-code-wrap">
                <pre className="ai-code">{activeSnippet.code}</pre>
                <button type="button" className="ai-copy" onClick={() => void copyCode()} title="Kopyala">
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
                </button>
              </div>
            </div>

            <div className="ai-examples">
              <div className="ai-examples-head">
                <Sparkles size={13} />
                <span>Bağladıktan sonra deneyebileceğin örnekler</span>
              </div>
              <ul>
                <li>“Chester bağlantısını doğrula, projedeki klipleri listele ve 2. saniyeden kare yakala.”</li>
                <li>“Videonun sesini ayır, 0.5 sn J-Cut uygula ve -14 dB'e dengele.”</li>
                <li>“9:16 yap, akıllı bulanık arka planı aç, sağ alta @kanalim filigranı ekle.”</li>
              </ul>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
