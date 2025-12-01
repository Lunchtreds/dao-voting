import { useState } from 'react';
import { useFhevm } from './components/FhevmProvider'
import Header from './components/Header'
import WUSDCTest from './components/WUSDCTest'
import StakingTest from './components/StakingTest'
import VotingTest from './components/VotingTest'

function App() {
    const { error } = useFhevm();
    const [activeTab, setActiveTab] = useState<'voting' | 'stake' | 'wrap'>('voting');

    return (
        <div className="min-h-screen bg-[#F9FAFB] dark:bg-zama-base transition-colors duration-200">
            <Header activeTab={activeTab} setActiveTab={setActiveTab} />
            
            <main className="container mx-auto px-4 py-8">
                {error && (
                    <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                        <p className="text-red-600 dark:text-red-400">Error: {error}</p>
                    </div>
                )}

                {/* Keep components mounted to preserve state when switching tabs */}
                <div style={{ display: activeTab === 'voting' ? 'block' : 'none' }}>
                    <VotingTest />
                </div>
                <div style={{ display: activeTab === 'stake' ? 'block' : 'none' }}>
                    <StakingTest />
                </div>
                <div style={{ display: activeTab === 'wrap' ? 'block' : 'none' }}>
                    <WUSDCTest />
                </div>
            </main>
        </div>
    )
}

export default App
