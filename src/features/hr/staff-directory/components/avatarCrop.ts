export const MIN_AVATAR_ZOOM = 100
export const MAX_AVATAR_ZOOM = 300
const AVATAR_SIZE = 512

export type AvatarCrop = { zoom: number; x: number; y: number }
export type AvatarAdjustment = { image: HTMLImageElement; crop: AvatarCrop }
export const INITIAL_AVATAR_CROP: AvatarCrop = { zoom: MIN_AVATAR_ZOOM, x: 0, y: 0 }

type ImageSize = Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>

// Use fractions of the square frame so the preview and saved image share the same crop.
export function getAvatarCropRect(image: ImageSize, crop: AvatarCrop) {
  const scale = crop.zoom / 100 / Math.min(image.naturalWidth, image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale

  return {
    width,
    height,
    left: ((1 - width) * (1 - crop.x)) / 2,
    top: ((1 - height) * (1 - crop.y)) / 2,
  }
}

export function moveAvatarCrop(image: ImageSize, crop: AvatarCrop, dx: number, dy: number) {
  const { width, height } = getAvatarCropRect(image, crop)
  const move = (position: number, distance: number, overflow: number) =>
    overflow > 0 ? Math.max(-1, Math.min(1, position + (2 * distance) / overflow)) : position

  return { ...crop, x: move(crop.x, dx, width - 1), y: move(crop.y, dy, height - 1) }
}

export async function createCroppedAvatar(image: HTMLImageElement, crop: AvatarCrop, name: string) {
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const context = canvas.getContext('2d')
  if (!context) return null

  const { left, top, width, height } = getAvatarCropRect(image, crop)
  context.drawImage(
    image,
    left * AVATAR_SIZE,
    top * AVATAR_SIZE,
    width * AVATAR_SIZE,
    height * AVATAR_SIZE,
  )
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  return blob ? new File([blob], `${name.replace(/\.[^.]+$/, '')}.png`, { type: blob.type }) : null
}
