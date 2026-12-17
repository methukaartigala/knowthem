export const MAX_PHOTO_PX = 512
export const MAX_PHOTO_BYTES = 150 * 1024

export const dataUrlBytes = (url: string) => Math.ceil(((url.length - url.indexOf(',') - 1) * 3) / 4)

/** Resize to at most 512px and re-encode as JPEG under 150 KB, all on the device. */
export async function resizePhoto(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file)
  let scale = Math.min(1, MAX_PHOTO_PX / Math.max(bmp.width, bmp.height))
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bmp.width * scale))
    canvas.height = Math.max(1, Math.round(bmp.height * scale))
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      const url = canvas.toDataURL('image/jpeg', q)
      if (dataUrlBytes(url) <= MAX_PHOTO_BYTES) return url
    }
    scale *= 0.75
  }
  throw new Error('Could not shrink that photo enough. Try a different one.')
}
