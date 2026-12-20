import { BASE_CHAIN_ID_DEC, BASE_CHAIN_ID_HEX } from '../game/types'
import type { EthereumProvider } from '../types/ethereum'

export const BASE_CHAIN_PARAMS = {
  chainId: BASE_CHAIN_ID_HEX,
  chainName: 'Base',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: ['https://mainnet.base.org'],
  blockExplorerUrls: ['https://basescan.org'],
}

export function getInjectedProvider(): EthereumProvider | null {
  if (typeof window === 'undefined') return null
  const ethereum = window.ethereum
  if (!ethereum) return null
  if (Array.isArray(ethereum.providers) && ethereum.providers.length > 0) {
    const coinbase = ethereum.providers.find((provider) => provider.isCoinbaseWallet)
    const metamask = ethereum.providers.find((provider) => provider.isMetaMask)
    return coinbase ?? metamask ?? ethereum.providers[0] ?? ethereum
  }
  return ethereum
}

export function shortenAddress(address: string): string {
  if (address.length < 10) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function isBaseChain(chainId: string | null): boolean {
  if (!chainId) return false
  const normalized = chainId.toLowerCase()
  return normalized === BASE_CHAIN_ID_HEX || normalized === String(BASE_CHAIN_ID_DEC)
}

export async function readChainId(provider: EthereumProvider): Promise<string> {
  const chainId = await provider.request({ method: 'eth_chainId' })
  return String(chainId)
}

export async function requestAccounts(provider: EthereumProvider): Promise<string[]> {
  const accounts = await provider.request({ method: 'eth_requestAccounts' })
  return Array.isArray(accounts) ? accounts.map(String) : []
}

export async function switchToBase(provider: EthereumProvider): Promise<void> {
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BASE_CHAIN_ID_HEX }],
    })
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? Number(error.code) : 0
    if (code === 4902) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [BASE_CHAIN_PARAMS],
      })
      return
    }
    throw error
  }
}

export function walletErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error && 'code' in error && Number(error.code) === 4001) {
    return 'Wallet request was cancelled.'
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return 'Unable to complete the wallet request.'
}
