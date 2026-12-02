import type { Asset, Project, SavedProject } from '../types'
import { buildAsset } from './media'
import { getBlob } from './blobStore'

/** Projeyi diske/otomatik kayda yazılacak biçime çevirir. */
export function serializeProject(project: Project, assets: Asset[]): SavedProject {
  return {
    version: 2,
    project,
    assets: assets.map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      path: a.path,
      duration: a.duration,
      width: a.width,
      height: a.height,
      thumbnail: a.thumbnail,
      hasAudio: a.hasAudio,
      size: a.size,
    })),
  }
}

/**
 * Kayıtlı varlık listesinden çalışan Asset'leri kurar.
 * Dosyası bulunamayanlar `missing: true` ve boş url ile döner (relink için).
 */
export async function rebuildAssets(saved: SavedProject['assets'] | undefined): Promise<Asset[]> {
  const assets: Asset[] = []
  for (const a of saved ?? []) {
    if (a.path) {
      try {
        const built = await buildAsset({ name: a.name, path: a.path, size: a.size })
        built.id = a.id
        built.thumbnail = a.thumbnail ?? built.thumbnail
        assets.push(built)
        continue
      } catch {
        // dosya taşınmış veya silinmiş
      }
    }
    // Üretilmiş ses (SFX) IndexedDB'de saklanıyorsa geri getir.
    const stored = await getBlob(a.id)
    if (stored) {
      try {
        const built = await buildAsset({
          name: a.name,
          url: URL.createObjectURL(stored),
          size: stored.size,
        })
        built.id = a.id
        built.thumbnail = a.thumbnail ?? built.thumbnail
        assets.push(built)
        continue
      } catch {
        // bozuk blob — aşağıda eksik olarak işaretlenir
      }
    }
    assets.push({ ...a, url: '', missing: true })
  }
  return assets
}
