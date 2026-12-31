import type { MirroDeckApi } from '@shared/types'

declare global {
  interface Window {
    mirrodeck: MirroDeckApi
  }
}

export {}
