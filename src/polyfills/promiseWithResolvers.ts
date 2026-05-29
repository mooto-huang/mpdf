import 'core-js/es/promise'
import 'core-js/es/map'
import 'core-js/proposals/promise-with-resolvers'
import 'core-js/proposals/promise-try'
import 'core-js/proposals/array-buffer-base64'

type ResolverPair<T> = {
  promise: Promise<T>
  resolve: (value: T | PromiseLike<T>) => void
  reject: (reason?: unknown) => void
}

declare global {
  interface Map<K, V> {
    getOrInsertComputed?(key: K, callbackfn: (key: K) => V): V
  }

  interface Uint8Array {
    toHex?(): string
  }

  interface PromiseConstructor {
    withResolvers?<T>(): ResolverPair<T>
    try?<T>(callback: () => T | PromiseLike<T>): Promise<T>
  }
}

export {}
