import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { FhevmProvider } from './components/FhevmProvider.tsx'
import { ThemeProvider } from './context/ThemeContext.tsx'
import { WagmiProvider } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RainbowKitProvider } from '@rainbow-me/rainbowkit'
import { sepolia } from 'wagmi/chains'
import { config } from './config/wagmi'
import '@rainbow-me/rainbowkit/styles.css'
import './index.css'

const queryClient = new QueryClient()

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <WagmiProvider config={config}>
            <QueryClientProvider client={queryClient}>
                <RainbowKitProvider locale="en" initialChain={sepolia}>
                    <ThemeProvider>
                        <FhevmProvider>
                            <App />
                        </FhevmProvider>
                    </ThemeProvider>
                </RainbowKitProvider>
            </QueryClientProvider>
        </WagmiProvider>
    </React.StrictMode>,
)
