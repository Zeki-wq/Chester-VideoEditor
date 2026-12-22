import { ArrowDownCircle, CheckCircle2, ExternalLink, RefreshCw, RotateCw, Sparkles, AlertTriangle } from 'lucide-react'
import { Modal } from './ui'
import { useUpdater } from '../lib/update'

export function UpdateBadge() {
  const state = useUpdater((s) => s.state)
  const setDialogOpen = useUpdater((s) => s.setDialogOpen)

  const hasUpdate = state.status === 'available' || state.status === 'downloading' || state.status === 'downloaded'
  let label = `v${state.currentVersion || '3.1.0'}`
  if (state.status === 'available') label = `Yeni: v${state.version}`
  else if (state.status === 'downloading') label = `İndiriliyor %${state.progress}`
  else if (state.status === 'downloaded') label = `v${state.version} Hazır`
  else if (state.status === 'checking') label = 'Kontrol…'

  return (
    <button
      type="button"
      className={`update-badge${hasUpdate ? ' hot' : ''}${state.status === 'downloaded' ? ' ready' : ''}`}
      onClick={() => setDialogOpen(true)}
      title="Sürüm ve güncelleme kontrolü"
    >
      {state.status === 'downloaded' ? (
        <RotateCw size={12} />
      ) : hasUpdate ? (
        <ArrowDownCircle size={12} />
      ) : (
        <RefreshCw size={11} className={state.status === 'checking' ? 'spin' : ''} />
      )}
      <span>{label}</span>
    </button>
  )
}

function formatCheckedAt(ts?: number) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export function UpdateDialog() {
  const open = useUpdater((s) => s.dialogOpen)
  const setOpen = useUpdater((s) => s.setDialogOpen)
  const state = useUpdater((s) => s.state)
  const check = useUpdater((s) => s.check)
  const download = useUpdater((s) => s.download)
  const install = useUpdater((s) => s.install)
  const openRelease = useUpdater((s) => s.openRelease)
  const checkedLabel = formatCheckedAt(state.lastCheckedAt)

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Chester Güncelleme" width={460}>
      <div className="update-dialog">
        <div className="update-ver-row">
          <span>Mevcut sürüm</span>
          <strong>v{state.currentVersion || '3.1.0'}</strong>
        </div>
        {checkedLabel ? (
          <div className="update-ver-row">
            <span>Son kontrol</span>
            <strong>{checkedLabel}</strong>
          </div>
        ) : null}

        {state.status === 'dev' && (
          <div className="update-box info">
            <Sparkles size={16} />
            <div>
              <strong>Geliştirici modundasın</strong>
              <p>“Kontrol Et” ile GitHub Releases üzerinden yeni sürüm olup olmadığını yine de denetleyebilirsin.</p>
            </div>
          </div>
        )}

        {state.status === 'idle' && (
          <div className="update-box info">
            <RefreshCw size={16} />
            <div>
              <strong>Yeni sürüm kontrol edilmeye hazır</strong>
              <p>Yeni bir sürüm yayınlandığında tek tıkla indirip kurabilirsin.</p>
            </div>
          </div>
        )}

        {state.status === 'checking' && (
          <div className="update-box info">
            <RefreshCw size={16} className="spin" />
            <div>
              <strong>Güncellemeler denetleniyor…</strong>
              <p>GitHub Releases ile bağlantı kuruluyor.</p>
            </div>
          </div>
        )}

        {state.status === 'not-available' && (
          <div className="update-box ok">
            <CheckCircle2 size={16} />
            <div>
              <strong>Chester güncel</strong>
              <p>Şu anda en güncel sürümü kullanıyorsun.</p>
            </div>
          </div>
        )}

        {state.status === 'available' && (
          <div className="update-box accent">
            <ArrowDownCircle size={16} />
            <div>
              <strong>Yeni sürüm bulundu: v{state.version}</strong>
              <p>
                {state.downloadUrl
                  ? 'Kurulum dosyasını indirmek için aşağıdaki düğmeye tıkla.'
                  : 'İndirip kurmak için aşağıdaki düğmeye tıkla.'}
              </p>
            </div>
          </div>
        )}

        {state.status === 'downloading' && (
          <div className="update-box accent">
            <ArrowDownCircle size={16} />
            <div style={{ flex: 1 }}>
              <strong>v{state.version} indiriliyor… %{state.progress}</strong>
              <div className="update-progress">
                <div className="update-progress-fill" style={{ width: `${state.progress}%` }} />
              </div>
            </div>
          </div>
        )}

        {state.status === 'downloaded' && (
          <div className="update-box ok">
            <RotateCw size={16} />
            <div>
              <strong>v{state.version} indirildi ve kuruluma hazır</strong>
              <p>Uygulama yeniden başlatıldığında yeni sürüm otomatik kurulacak.</p>
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <div className="update-box warn">
            <AlertTriangle size={16} />
            <div>
              <strong>Güncelleme kontrolü başarısız</strong>
              <p>{state.error || 'İnternet bağlantını ve yayın ayarlarını kontrol et.'}</p>
            </div>
          </div>
        )}

        {state.releaseNotes ? (
          <div className="update-notes">
            <span className="update-notes-title">Sürüm notları</span>
            <pre>{state.releaseNotes}</pre>
          </div>
        ) : null}

        <div className="update-actions">
          <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
            Kapat
          </button>
          {state.status === 'available' && state.releaseUrl ? (
            <button type="button" className="btn-ghost" onClick={() => void openRelease()}>
              <ExternalLink size={13} /> Sürüm Sayfası
            </button>
          ) : null}
          {state.status === 'available' ? (
            <button type="button" className="btn-primary" onClick={() => void download()}>
              <ArrowDownCircle size={14} /> İndir
            </button>
          ) : state.status === 'downloaded' ? (
            <button type="button" className="btn-primary" onClick={() => void install()}>
              <RotateCw size={14} /> Yeniden Başlat ve Güncelle
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              disabled={state.status === 'checking' || state.status === 'downloading'}
              onClick={() => void check()}
            >
              <RefreshCw size={14} /> Kontrol Et
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
