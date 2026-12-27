import { saveFile } from './download'

/** Menu bagikan bawaan hanya dipakai di layar sentuh. Di laptop, menyimpan berkas dan menyalin teks lebih cepat. */
const onPhone = () => window.matchMedia?.('(pointer: coarse)').matches ?? false
const cancelled = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

export async function shareFiles(files: File[]) {
  if (onPhone() && navigator.canShare?.({ files })) {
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
  if (onPhone() && navigator.canShare?.({ text })) {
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
