import { saveFile } from './download'

/** Menu bagikan bawaan hanya dipakai di layar sentuh. Di laptop, menyimpan berkas dan menyalin teks lebih cepat. */
const onPhone = () => window.matchMedia?.('(pointer: coarse)').matches ?? false
const cancelled = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

export const sharesFiles = (files: File[]) => onPhone() && Boolean(navigator.canShare?.({ files }))
export const sharesText = (text: string) => onPhone() && Boolean(navigator.canShare?.({ text }))

export async function shareFiles(files: File[]) {
  if (sharesFiles(files)) {
    try {
      return await navigator.share({ files })
    } catch (error) {
      if (cancelled(error)) return
    }
  }
  for (const file of files) saveFile(file, file.name)
}

/** 'copied' berarti teksnya ada di papan klip dan tinggal ditempel. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (sharesText(text)) {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (error) {
      if (cancelled(error)) return 'shared'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
