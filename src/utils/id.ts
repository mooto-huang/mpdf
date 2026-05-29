const hex = (value: number) => value.toString(16).padStart(2, '0')

const randomHex = (byteLength: number) => {
  const bytes = new Uint8Array(byteLength)

  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < byteLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }

  return Array.from(bytes, hex).join('')
}

export const createId = (): string => {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }

  const time = Date.now().toString(16)
  const random = randomHex(8)
  return `${time}-${random}`
}
