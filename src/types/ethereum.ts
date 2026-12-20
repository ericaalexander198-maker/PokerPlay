export type EthereumRequest = {
  method: string
  params?: unknown[] | Record<string, unknown>
}

export type EthereumProvider = {
  request: (args: EthereumRequest) => Promise<unknown>
  on?: (event: string, listener: (...args: unknown[]) => void) => void
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
  isMetaMask?: boolean
  isCoinbaseWallet?: boolean
  providers?: EthereumProvider[]
}

declare global {
  interface Window {
    ethereum?: EthereumProvider
  }
}
