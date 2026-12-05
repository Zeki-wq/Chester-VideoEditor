import { useEffect, useState } from 'react'
import { Check, Copy, Power, ShieldCheck, Sparkles } from 'lucide-react'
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

type ClientTab = 'claude-desktop' | 'claude-code' | 'codex' | 'antigravity' | 'opencode'
type SourceMode = 'github' | 'local'

const GITHUB_MCP_SPEC = 'github:Zeki-wq/Chester-mcp-a-agent'

export function AIConnectDialog() {
  const open = useAiBridgeUI((s) => s.open)
  const setOpen = useAiBridgeUI((s) => s.setOpen)
  const info = useAiBridgeUI((s) => s.info)
  const busy = useAiBridgeUI((s) => s.busy)
  const bridgeError = useAiBridgeUI((s) => s.error)
  const toggle = useAiBridgeUI((s) => s.toggle)
  const refresh = useAiBridgeUI((s) => s.refresh)

  const [tab, setTab] = useState<ClientTab>('claude-desktop')
  const [sourceMode, setSourceMode] = useState<SourceMode>('github')
  const [copied, setCopied] = useState(false)
  const [provider, setProvider] = useState<'openai' | 'anthropic' | 'local'>('openai')
  const [model, setModel] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [hasApiKey, setHasApiKey] = useState(false)
  const [savingProvider, setSavingProvider] = useState(false)
  const [providerMessage, setProviderMessage] = useState('')
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [panelMode, setPanelMode] = useState<'assistant' | 'connections'>('assistant')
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
              `Sen Chester video editörünün yardımcı asistanısın. Türkçe yanıt ver. Her zaman yalnızca geçerli JSON döndür: {"message":"kısa Türkçe açıklama","command":null} veya {"message":"...","command":{"method":"mevcut_komut","params":{}}}. Komut gerekiyorsa mevcut Chester komutlarından birini seç: get_project_state, list_assets, save_project, list_sequences, create_sequence, switch_sequence, set_project_settings, trim_clip, split_clip, move_clip, duplicate_clips, delete_clip, set_playhead, set_in_out, update_clip_transform, set_speed, set_transition, add_effect, remove_effect, apply_color_grade, add_text, update_text, add_graphic_template, add_marker, remove_marker, set_track_mixer, detect_beats, normalize_loudness, auto_reframe_vertical, undo, redo. Seçili klipler için selectedClipIds listesini kullan. Emin değilsen command null döndür. Mevcut proje bağlamı: ${JSON.stringify(projectContext)}`,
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
  const mcpCmd = sourceMode === 'github' ? (isWin ? 'cmd' : 'npx') : 'node'
  const mcpArgs =
    sourceMode === 'github'
      ? isWin
        ? ['/c', 'npx', '-y', GITHUB_MCP_SPEC]
        : ['-y', GITHUB_MCP_SPEC]
      : [scriptPath]
  const cliCmd =
    sourceMode === 'github'
      ? isWin
        ? `cmd /c npx -y ${GITHUB_MCP_SPEC}`
        : `npx -y ${GITHUB_MCP_SPEC}`
      : `node "${scriptPath}"`

  const snippets: Record<ClientTab, { title: string; hint: string; code: string }> = {
    'claude-desktop': {
      title: 'Claude Desktop',
      hint: '%APPDATA%\\Claude\\claude_desktop_config.json dosyasına ekle ve Claude Desktop’u yeniden başlat:',
      code: JSON.stringify(
        {
          mcpServers: {
            chester: {
              command: mcpCmd,
              args: mcpArgs,
            },
          },
        },
        null,
        2,
      ),
    },
    'claude-code': {
      title: 'Claude Code',
      hint: 'Terminalde tek komutla ekle:',
      code: `claude mcp add --transport stdio chester -- ${cliCmd}`,
    },
    codex: {
      title: 'Codex CLI',
      hint: 'Terminal komutu veya %USERPROFILE%\\.codex\\config.toml dosyasına ekle:',
      code: `# Terminal komutu:\ncodex mcp add chester -- ${cliCmd}\n\n# veya %USERPROFILE%\\.codex\\config.toml:\n[mcp_servers.chester]\ncommand = ${JSON.stringify(mcpCmd)}\nargs = ${JSON.stringify(mcpArgs)}${sourceMode === 'github' ? '\nstartup_timeout_sec = 45' : ''}`,
    },
    antigravity: {
      title: 'Antigravity',
      hint: 'Antigravity MCP ayarlarına (mcp_config.json) ekle:',
      code: JSON.stringify(
        {
          mcpServers: {
            chester: {
              command: mcpCmd,
              args: mcpArgs,
            },
          },
        },
        null,
        2,
      ),
    },
    opencode: {
      title: 'OpenCode',
      hint: '~/.config/opencode/opencode.json (veya proje içi opencode.json) dosyasına ekle:',
      code: JSON.stringify(
        {
          $schema: 'https://opencode.ai/config.json',
          mcp: {
            chester: {
              type: 'local',
              command: [mcpCmd, ...mcpArgs],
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
  const clientSummary = ['Claude Desktop', 'Claude Code', 'Codex CLI', 'Antigravity', 'OpenCode']

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {}
  }

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="AI Stüdyosu — Bağlantılar" width={680}>
      <div className="ai-dialog">
        <div className="ai-hero">
          <div>
            <span className="ai-eyebrow">CHESTER AI</span>
            <h3>Kurgu yardımcını seç ve bağla</h3>
            <p>
              Chester, düzenleme komutlarını aynı güvenli MCP köprüsü üzerinden farklı AI istemcilerine açar.
              Birini seçebilir veya hepsini aynı anda kullanabilirsin.
            </p>
          </div>
          <div className="ai-client-count">{clientSummary.length} istemci</div>
        </div>
        <div className="ai-mode-tabs" role="tablist" aria-label="AI görünümü">
          <button type="button" className={panelMode === 'assistant' ? 'active' : ''} onClick={() => setPanelMode('assistant')}>
            Chester AI
          </button>
          <button type="button" className={panelMode === 'connections' ? 'active' : ''} onClick={() => setPanelMode('connections')}>
            Ajan bağlantıları
          </button>
        </div>
        <div className={`ai-status-card ${info?.enabled ? 'on' : ''}`}>
          <div className="ai-status-left">
            <span className={`ai-dot ${info?.enabled ? 'on' : ''}`} />
            <div>
              <strong>{info?.enabled ? 'AI Köprüsü Etkin' : 'AI Köprüsü Kapalı (Varsayılan)'}</strong>
              <span>
                {info?.enabled
                  ? `Yerel dinleme: ${info.url} · ${clientSummary.length} istemciye hazır`
                  : 'Bağlantı yapılandırmalarını kullanmak için yerel köprüyü aç.'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className={info?.enabled ? 'btn-ghost' : 'btn-primary'}
            disabled={busy || !bridge?.aiEnable}
            onClick={() => void toggle()}
          >
            <Power size={14} />
            {info?.enabled ? 'Köprüyü Kapat' : 'Köprüyü Aç'}
          </button>
        </div>

        {!bridge?.aiEnable ? (
          <div className="ai-warn">
            AI Köprüsü yalnızca güncel Chester masaüstü (Electron) penceresinde çalışır. Tarayıcıda açtıysan veya
            güncelleme sonrası uygulamayı yeniden başlatmadıysan <code>npm run app</code> ile masaüstü penceresini aç.
          </div>
        ) : null}
        {bridgeError ? <div className="ai-warn">{bridgeError}</div> : null}

        <div className="ai-security">
          <ShieldCheck size={16} />
          <div>
            <strong>Güvenlik ve Kontrol</strong>
            <p>
              Köprü yalnızca bu bilgisayardan (<code>127.0.0.1</code>) rastgele Bearer token ile erişilebilir ve
              kapatıldığında bağlantı dosyası silinir. Tüm düzenlemeler <code>Ctrl+Z</code> ile geri alınabilir; toplu
              silme ve dışa aktarma işlemlerinde senden açık onay istenir.
            </p>
          </div>
        </div>

        {panelMode === 'assistant' ? <>
        <div className="ai-provider-card">
          <div className="ai-provider-head">
            <div>
              <strong>Dahili Chester AI</strong>
              <span>API anahtarı yalnızca bu bilgisayardaki güvenli depoda tutulur.</span>
            </div>
            <span className={`ai-key-state ${hasApiKey ? 'ready' : ''}`}>{hasApiKey ? 'Anahtar kayıtlı' : 'Kurulmadı'}</span>
          </div>
          <div className="ai-provider-grid">
            <label className="select-field">
              <span>Sağlayıcı</span>
              <select value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="local">Yerel / OpenAI uyumlu</option>
              </select>
            </label>
            <label className="text-field">
              <span>Model</span>
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Örn. gpt-4.1-mini" />
            </label>
            <label className="text-field">
              <span>API adresi (yerel için)</span>
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="http://localhost:11434/v1" />
            </label>
            <label className="text-field">
              <span>API anahtarı {hasApiKey ? '(değiştirmek için)' : ''}</span>
              <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={hasApiKey ? '••••••••' : 'sk-...'} />
            </label>
          </div>
          <div className="ai-provider-actions">
            <button type="button" className="btn-primary" disabled={savingProvider || !bridge?.aiProviderSave} onClick={() => void saveProvider()}>
              {savingProvider ? 'Kaydediliyor…' : 'Sağlayıcıyı kaydet'}
            </button>
            {providerMessage ? <span className="ai-provider-message">{providerMessage}</span> : null}
          </div>
        </div>

        <div className="ai-chat-card">
          <div className="ai-provider-head">
            <div>
              <strong>Chester AI sohbeti</strong>
              <span>Renk, kurgu, ses veya dışa aktarma hakkında yardım al.</span>
            </div>
            <span className={`ai-key-state ${hasApiKey || provider === 'local' ? 'ready' : ''}`}>
              {hasApiKey || provider === 'local' ? 'Hazır' : 'API anahtarı gerekli'}
            </span>
          </div>
          <div className="ai-chat-messages">
            {!chatMessages.length ? <span className="ai-chat-empty">Örnek: “Bu projeyi 9:16 Reels formatına nasıl hazırlarım?”</span> : null}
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
          <span className="ai-chat-hint">Göndermek için Ctrl+Enter</span>
        </div>
        </> : null}

        {panelMode === 'connections' ? <>
        {!info?.enabled ? (
          <div className="ai-warn">
            Önce köprüyü aç, ardından aşağıdaki yapılandırmayı seçtiğin istemciye ekle. Köprü kapatıldığında bağlantı
            dosyası kaldırılır.
          </div>
        ) : null}
        <div className="ai-clients">
          <div className="ai-source-switch" style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
            <button
              type="button"
              className={sourceMode === 'github' ? 'btn-primary' : 'btn-ghost'}
              style={{ padding: '4px 10px', fontSize: 11.5 }}
              onClick={() => {
                setSourceMode('github')
                setCopied(false)
              }}
            >
              GitHub Paketi (Önerilen)
            </button>
            <button
              type="button"
              className={sourceMode === 'local' ? 'btn-primary' : 'btn-ghost'}
              style={{ padding: '4px 10px', fontSize: 11.5 }}
              onClick={() => {
                setSourceMode('local')
                setCopied(false)
              }}
            >
              Yerel Dosya Yolu
            </button>
          </div>
          <div className="ai-tabs">
            {(Object.keys(snippets) as ClientTab[]).map((id) => (
              <button
                key={id}
                type="button"
                className={tab === id ? 'active' : ''}
                onClick={() => {
                  setTab(id)
                  setCopied(false)
                }}
              >
                {snippets[id].title}
              </button>
            ))}
          </div>

          <p className="ai-hint">{activeSnippet.hint}</p>
          <div className="ai-code-wrap">
            <pre className="ai-code">{activeSnippet.code}</pre>
            <button type="button" className="ai-copy" onClick={() => void copyCode()} title="Kopyala">
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          </div>
        </div>
        </> : null}

        {panelMode === 'assistant' ? <div className="ai-examples">
          <div className="ai-examples-head">
            <Sparkles size={13} />
            <span>Örnek komutlar</span>
          </div>
          <ul>
            <li>“Projede hangi klipler var? Kısaca özetle ve 2. saniyedeki kareyi kontrol et.”</li>
            <li>“Sesi -14 dB’e dengele, ritim noktalarına işaretçi koy ve alt bant ekle.”</li>
            <li>“Videoyu 9:16 dikey formata çevir ve kliplere yumuşak geçiş uygula.”</li>
          </ul>
        </div> : null}
      </div>
    </Modal>
  )
}
