import React from 'react';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useTheme } from '../context/ThemeContext';

interface HeaderProps {
    activeTab: 'voting' | 'stake' | 'wrap';
    setActiveTab: (tab: 'voting' | 'stake' | 'wrap') => void;
}

const Header: React.FC<HeaderProps> = ({ activeTab, setActiveTab }) => {
    const { darkMode, toggleTheme } = useTheme();

    const tabs = [
        { id: 'voting' as const, label: 'Voting' },
        { id: 'stake' as const, label: 'Stake' },
        { id: 'wrap' as const, label: 'Wrap' },
    ];

    return (
        <header className="sticky top-0 z-50 w-full border-b border-gray-200 dark:border-zama-border bg-[#F9FAFB]/90 dark:bg-zama-base backdrop-blur-md transition-colors duration-200">
            <div className="w-[80%] mx-auto px-4 h-16 flex items-center gap-8">
                {/* Logo / Brand */}
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded bg-primary-400 flex items-center justify-center text-black font-extrabold text-2xl shadow-[0_0_10px_rgba(255,230,0,0.3)]">
                        Z
                    </div>
                    <span className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">
                        Z<span className="text-primary-600 dark:text-primary-400">Vote</span>
                    </span>
                </div>

                {/* Navigation */}
                <nav className="hidden md:flex items-center gap-1">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`px-6 py-2 rounded-md text-sm font-semibold transition-all duration-200 ${
                                activeTab === tab.id
                                    ? 'bg-primary-400 text-black shadow-sm'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-gray-50 dark:hover:bg-zama-card'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>

                {/* Right Actions */}
                <div className="flex items-center gap-4 ml-auto">
                    <a
                        href="https://faucet.circle.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-6 py-2 rounded-md text-sm font-semibold bg-[#2E2E2E] text-white border border-gray-300 dark:border-zama-border"
                    >
                        Faucet
                    </a>
                    <button
                        onClick={toggleTheme}
                        className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-zama-card transition-colors"
                        aria-label="Toggle Theme"
                    >
                        {darkMode ? (
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                        ) : (
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                            </svg>
                        )}
                    </button>
                    
                    {/* RainbowKit ConnectButton */}
                    <ConnectButton />
                </div>
            </div>
            
            {/* Mobile Nav */}
            <div className="md:hidden border-t border-gray-200 dark:border-zama-border bg-[#F9FAFB] dark:bg-zama-base p-2 flex justify-around">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-4 py-2 rounded-lg text-sm font-bold transition-all duration-200 ${
                            activeTab === tab.id
                                ? 'text-black bg-primary-400'
                                : 'text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-zama-card hover:bg-gray-200 dark:hover:bg-zama-base'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>
        </header>
    );
};

export default Header;

