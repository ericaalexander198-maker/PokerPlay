import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getInjectedProvider,
  isBaseChain,
  readChainId,
  requestAccounts,
  shortenAddress,
  switchToBase,
  walletErrorMessage,
} from '../wallet/base'
import type { EthereumProvider } from '../types/ethereum'

export type WalletState = {
  address: string | null
  chainId: string | null
  connecting: boolean
  switching: boolean
  error: string | null
  hasProvider: boolean
  onBase: boolean
  shortAddress: string | null
  connect: () => Promise<void>
  disconnect: () => void
  switchNetwork: () => Promise<void>
}

export function useWallet(): WalletState {
  const [provider, setProvider] = useState<EthereumProvider | null>(() => getInjectedProvider())
  const [address, setAddress] = useState<string | null>(null)
  const [chainId, setChainId] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!provider) return

    const handleAccounts = (...args: unknown[]) => {
      const accounts = Array.isArray(args[0]) ? args[0].map(String) : []
      setAddress(accounts[0] ?? null)
    }
    const handleChain = (...args: unknown[]) => {
      setChainId(typeof args[0] === 'string' ? args[0] : String(args[0] ?? ''))
    }

    provider.on?.('accountsChanged', handleAccounts)
    provider.on?.('chainChanged', handleChain)

    void readChainId(provider)
      .then(setChainId)
      .catch(() => undefined)

    return () => {
      provider.removeListener?.('accountsChanged', handleAccounts)
      provider.removeListener?.('chainChanged', handleChain)
    }
  }, [provider])

  const connect = useCallback(async () => {
    const injected = getInjectedProvider()
    setProvider(injected)
    if (!injected) {
      setError('No injected wallet found. Install MetaMask or Coinbase Wallet, or continue in Demo Mode.')
      return
    }
    setConnecting(true)
    setError(null)
    try {
      const accounts = await requestAccounts(injected)
      setAddress(accounts[0] ?? null)
      const nextChain = await readChainId(injected)
      setChainId(nextChain)
      if (!isBaseChain(nextChain)) {
        setError('Switch to Base Mainnet (Chain ID 8453) to play as a connected Base wallet.')
      }
    } catch (err) {
      setError(walletErrorMessage(err))
    } finally {
      setConnecting(false)
    }
  }, [])

  const disconnect = useCallback(() => {
    setAddress(null)
    setError(null)
  }, [])

  const switchNetwork = useCallback(async () => {
    const injected = provider ?? getInjectedProvider()
    if (!injected) {
      setError('No injected wallet found.')
      return
    }
    setSwitching(true)
    setError(null)
    try {
      await switchToBase(injected)
      const nextChain = await readChainId(injected)
      setChainId(nextChain)
    } catch (err) {
      setError(walletErrorMessage(err))
    } finally {
      setSwitching(false)
    }
  }, [provider])

  return useMemo(
    () => ({
      address,
      chainId,
      connecting,
      switching,
      error,
      hasProvider: Boolean(provider),
      onBase: isBaseChain(chainId),
      shortAddress: address ? shortenAddress(address) : null,
      connect,
      disconnect,
      switchNetwork,
    }),
    [address, chainId, connecting, switching, error, provider, connect, disconnect, switchNetwork],
  )
}
