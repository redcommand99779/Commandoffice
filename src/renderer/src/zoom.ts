export const MIN_ZOOM = 10
export const MAX_ZOOM = 500

export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom)))
