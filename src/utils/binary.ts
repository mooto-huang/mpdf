export const cloneBytes = (bytes: Uint8Array): Uint8Array => {
  const cloned = new Uint8Array(bytes.byteLength)
  cloned.set(bytes)
  return cloned
}
