import type {
  SaveShuttleCatalogPresetRequest,
  ShuttleCatalogPresetResponse,
} from './contracts'
import { getJson, postJsonWithBody, putJsonWithBody } from './http'

export function listShuttleCatalogPresets(
  signal?: AbortSignal,
): Promise<readonly ShuttleCatalogPresetResponse[]> {
  return getJson('/api/shuttle-presets', signal)
}

export function createShuttleCatalogPreset(
  request: SaveShuttleCatalogPresetRequest,
): Promise<ShuttleCatalogPresetResponse> {
  return postJsonWithBody('/api/shuttle-presets', request)
}

export function updateShuttleCatalogPreset(
  presetId: string,
  request: SaveShuttleCatalogPresetRequest,
): Promise<ShuttleCatalogPresetResponse> {
  return putJsonWithBody(
    `/api/shuttle-presets/${encodeURIComponent(presetId)}`,
    request,
  )
}
