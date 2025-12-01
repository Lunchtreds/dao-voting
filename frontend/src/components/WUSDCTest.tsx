import { useState, useEffect } from 'react';
import { useWUSDC } from '../hooks/useWUSDC';
import { useFhevm } from './FhevmProvider';
import { formatBalance } from '../utils/formatBalance';

const WUSDCTest = () => {
    const { account, isInitialized } = useFhevm();
    const {
        loading,
        error,
        getUSDCBalance,
        getEncryptedBalance,
        decryptBalance,
        getAllowance,
        approve,
        wrap,
        unwrap,
        finalizeUnwrap,
    } = useWUSDC();

    const [usdcBalance, setUsdcBalance] = useState<bigint | null>(null);
    const [encryptedBalanceHandle, setEncryptedBalanceHandle] = useState<bigint | null>(null);
    const [decryptedBalance, setDecryptedBalance] = useState<number | null>(null);
    const [allowance, setAllowance] = useState<bigint | null>(null);
    const [wrapAmount, setWrapAmount] = useState<string>('');
    const [unwrapAmount, setUnwrapAmount] = useState<string>('');
    const [isApproved, setIsApproved] = useState<boolean>(false);

    // Standard Styles
    const inputClass = "w-full h-12 px-4 rounded-xl border border-gray-300 dark:border-zama-border bg-white dark:bg-zama-base text-gray-900 dark:text-white focus:ring-1 focus:ring-primary-400 focus:border-transparent outline-none transition-all placeholder-gray-400 dark:placeholder-gray-600";
    const btnPrimaryClass = "h-12 px-6 bg-primary-400 hover:bg-primary-500 text-black font-bold rounded-xl transition-colors shadow-lg shadow-primary-400/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center";
    const btnWarningClass = "h-12 px-6 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl transition-colors shadow-lg shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center";

    // Refresh balances on mount and when account changes
    useEffect(() => {
        if (isInitialized && account) {
            refreshBalances();
        }
    }, [isInitialized, account]);

    const refreshBalances = async () => {
        if (!account) return;
        
        try {
            const usdc = await getUSDCBalance();
            setUsdcBalance(usdc);

            const handle = await getEncryptedBalance();
            setEncryptedBalanceHandle(handle);

            const allow = await getAllowance();
            setAllowance(allow);
        } catch (err: any) {
            console.error('Error refreshing balances:', err);
        }
    };

    const handleRefresh = async () => {
        await refreshBalances();
        setDecryptedBalance(null);
    };

    const handleDecryptBalance = async () => {
        if (!encryptedBalanceHandle) return;
        const decrypted = await decryptBalance(encryptedBalanceHandle);
        setDecryptedBalance(decrypted);
    };

    const handleApproveAndWrap = async () => {
        if (!wrapAmount) return;
        const amount = BigInt(Math.floor(Number(wrapAmount) * 1000000));
        
        // If already approved, just wrap
        if (isApproved) {
            const wrapSuccess = await wrap(amount);
            if (wrapSuccess) {
                setWrapAmount('');
                setIsApproved(false);
                await refreshBalances();
            }
            return;
        }
        
        // Step 1: Approve
        const approveSuccess = await approve(amount);
        if (!approveSuccess) {
            return;
        }
        
        // Set approved state after successful approval - button will change to "Wrap"
        setIsApproved(true);
        await refreshBalances();
    };

    const handleUnwrap = async () => {
        if (!unwrapAmount) return;
        const amountInRawUnits = Number(unwrapAmount) * 1e6;
        const burntAmount = await unwrap(amountInRawUnits);
        if (burntAmount) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            const finalized = await finalizeUnwrap(burntAmount);
            if (finalized) {
                setUnwrapAmount('');
                await refreshBalances();
            }
        }
    };

    if (!isInitialized) {
        return (
            <div className="flex flex-col items-center justify-center h-96 text-center p-6">
                <div className="bg-white dark:bg-zama-card border border-gray-200 dark:border-zama-border p-8 rounded-2xl max-w-md w-full shadow-lg">
                    <h2 className="text-2xl font-bold mb-3 text-gray-900 dark:text-white">Wallet Not Connected</h2>
                    <p className="text-gray-500 dark:text-gray-400">Please connect your wallet to wrap or unwrap tokens.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            {error && <div className="p-4 bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 rounded-lg border border-red-200 dark:border-red-800">{error}</div>}

            {/* Balances Card */}
            <div className="bg-white dark:bg-zama-card rounded-2xl shadow-xl p-8 relative overflow-hidden border border-gray-200 dark:border-zama-border transition-colors duration-200">
                {/* Yellow Glow Effect */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-primary-400 opacity-20 rounded-full -mr-20 -mt-20 blur-3xl"></div>
                
                <div className="flex justify-between items-start mb-8 relative z-10">
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white">Asset Overview</h3>
                    <button onClick={handleRefresh} disabled={loading} className="p-2 hover:bg-gray-100 dark:hover:bg-zama-base rounded-full transition-colors text-gray-500 dark:text-gray-400">
                        <svg className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10 relative z-10">
                    <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-gray-300 dark:bg-gray-700 rounded-full"></div>
                        <div className="pl-6">
                            <p className="text-gray-500 dark:text-gray-400 text-sm font-medium mb-1 uppercase tracking-wide">Public USDC</p>
                            <div className="flex items-baseline gap-3 mb-2">
                                <p className="text-4xl font-bold text-gray-900 dark:text-white">{formatBalance(usdcBalance, 6)}</p>
                            </div>
                            <p className="text-gray-400 dark:text-gray-500 text-xs font-mono">Allowance: {allowance !== null ? formatBalance(allowance, 6) : 'N/A'}</p>
                        </div>
                    </div>
                    <div className="relative">
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary-400 rounded-full shadow-[0_0_10px_#ffe600]"></div>
                        <div className="pl-6">
                            <p className="text-primary-600 dark:text-primary-400 text-sm font-medium mb-1 uppercase tracking-wide">Private wUSDC</p>
                            <div className="flex items-baseline gap-2 mb-2">
                                <p className="text-4xl font-bold text-primary-600 dark:text-primary-400">
                                    {decryptedBalance !== null ? formatBalance(BigInt(decryptedBalance), 6) : '******'}
                                </p>
                            </div>
                            <button 
                                onClick={handleDecryptBalance} 
                                disabled={loading || !encryptedBalanceHandle}
                                className="text-xs font-bold text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 uppercase tracking-wider flex items-center gap-1"
                            >
                                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                                {decryptedBalance !== null ? 'Refresh' : 'Decrypt View'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Wrap / Approve Card */}
                <div className="bg-white dark:bg-zama-card rounded-xl border border-gray-200 dark:border-zama-border p-8 shadow-xl transition-colors duration-200">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="p-2 bg-gray-100 dark:bg-zama-base rounded-lg text-gray-900 dark:text-white">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                        </div>
                        <h3 className="font-bold text-xl text-gray-900 dark:text-white">Wrap <span className="text-gray-400 text-base font-normal">(Public → Private)</span></h3>
                    </div>
                    
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
                        Convert your public USDC to confidential wUSDC. <br/>
                        <span className="text-primary-600 dark:text-primary-400 text-xs font-bold bg-primary-50 dark:bg-primary-900/20 px-2 py-0.5 rounded">Note</span> Your balance will be encrypted on-chain.
                    </p>
                    <div>
                        <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-3">Amount</label>
                        <div className="flex gap-3">
                            <input
                                type="number"
                                placeholder="Amount"
                                value={wrapAmount}
                                onChange={(e) => {
                                    setWrapAmount(e.target.value);
                                    setIsApproved(false); // Reset approved state when amount changes
                                }}
                                disabled={loading}
                                className={inputClass}
                            />
                            <button 
                                onClick={handleApproveAndWrap}
                                disabled={loading || !wrapAmount}
                                className={btnPrimaryClass}
                            >
                                {loading ? 'Processing...' : (!wrapAmount ? 'Wrap' : (isApproved ? 'Wrap' : 'Approve'))}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Unwrap Card */}
                <div className="bg-white dark:bg-zama-card rounded-xl border border-gray-200 dark:border-zama-border p-8 shadow-xl transition-colors duration-200">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="p-2 bg-orange-50 dark:bg-orange-900/10 rounded-lg text-orange-600 dark:text-orange-500">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                            </svg>
                        </div>
                        <h3 className="font-bold text-xl text-gray-900 dark:text-white">Unwrap <span className="text-gray-400 text-base font-normal">(Private → Public)</span></h3>
                    </div>
                    
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
                        Convert your confidential wUSDC back to public USDC. <br/>
                        <span className="text-orange-600 dark:text-orange-400 text-xs font-bold bg-orange-50 dark:bg-orange-900/20 px-2 py-0.5 rounded">Warning</span> This reveals the amount.
                    </p>
                    <div>
                        <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-3">Amount to Unwrap</label>
                        <div className="flex gap-3">
                            <input
                                type="number"
                                placeholder="Amount"
                                value={unwrapAmount}
                                onChange={(e) => setUnwrapAmount(e.target.value)}
                                disabled={loading}
                                className={inputClass}
                            />
                            <button 
                                onClick={handleUnwrap}
                                disabled={loading || !unwrapAmount}
                                className={btnWarningClass}
                            >
                                Unwrap
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default WUSDCTest;

