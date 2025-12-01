import { useState, useEffect } from 'react';
import { useStaking } from '../hooks/useStaking';
import { useFhevm } from './FhevmProvider';
import { formatBalance, formatTimestamp } from '../utils';

const StakingTest = () => {
    const { account, isInitialized } = useFhevm();
    const {
        loading,
        error,
        decryptVotingPower,
        getStakeInfo,
        setOperator,
        isOperator,
        stake,
    } = useStaking();

    const [votingPowerHandle, setVotingPowerHandle] = useState<bigint | null>(null);
    const [decryptedVotingPower, setDecryptedVotingPower] = useState<number | null>(null);
    const [stakeInfo, setStakeInfo] = useState<any>(null);
    const [operatorStatus, setOperatorStatus] = useState<boolean | null>(null);
    const [stakeAmount, setStakeAmount] = useState<string>('');
    const [lockMonths, setLockMonths] = useState<1 | 3 | 6>(1);

    // Standard Styles
    const inputClass = "w-full h-12 px-4 rounded-xl border border-gray-300 dark:border-zama-border bg-white dark:bg-zama-base text-gray-900 dark:text-white focus:ring-1 focus:ring-primary-400 focus:border-transparent outline-none transition-all placeholder-gray-400 dark:placeholder-gray-600";
    const btnPrimaryClass = "h-12 px-6 bg-primary-400 hover:bg-primary-500 text-black font-bold rounded-xl transition-colors shadow-lg shadow-primary-400/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center";
    const btnSecondaryClass = "h-12 px-6 bg-gray-900 hover:bg-black dark:bg-white dark:hover:bg-gray-200 text-white dark:text-black font-bold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center";

    useEffect(() => {
        if (isInitialized && account) {
            refreshData();
        }
    }, [isInitialized, account]);

    const refreshData = async () => {
        if (!account) return;
        
        const info = await getStakeInfo();
        setStakeInfo(info);
        
        if (info?.votingPowerHandle && info.votingPowerHandle !== BigInt(0)) {
            setVotingPowerHandle(info.votingPowerHandle);
        } else {
            setVotingPowerHandle(null);
        }

        const isOp = await isOperator();
        setOperatorStatus(isOp);
    };

    const handleSetOperator = async () => {
        const success = await setOperator();
        if (success) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            await refreshData();
        }
    };

    const handleStake = async () => {
        if (!stakeAmount) return;
        
        let isOp = await isOperator();
        if (!isOp) {
            alert('❌ Please set operator first');
            return;
        }
        
        try {
            const amount = Number(stakeAmount);
            const success = await stake(amount, lockMonths);
            if (success) {
                setStakeAmount('');
                await refreshData();
            }
        } catch (err: any) {
            alert('Error: ' + err.message);
        }
    };

    const handleDecryptVotingPower = async () => {
        if (!votingPowerHandle || votingPowerHandle === BigInt(0)) return;
        try {
            const decrypted = await decryptVotingPower(votingPowerHandle);
            setDecryptedVotingPower(decrypted);
        } catch (err: any) {
            alert('Error decrypting: ' + err.message);
        }
    };

    if (!isInitialized) {
        return (
            <div className="flex flex-col items-center justify-center h-96 text-center p-6">
                <div className="bg-white dark:bg-zama-card border border-gray-200 dark:border-zama-border p-8 rounded-2xl max-w-md w-full shadow-lg">
                    <h2 className="text-2xl font-bold mb-3 text-gray-900 dark:text-white">Wallet Not Connected</h2>
                    <p className="text-gray-500 dark:text-gray-400">Please connect your wallet to access staking.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 p-4 rounded-xl">
                    {error}
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Operator Status */}
                <div className="bg-white dark:bg-zama-card p-8 rounded-xl border border-gray-200 dark:border-zama-border shadow-xl transition-colors duration-200">
                    <h3 className="font-bold text-lg mb-6 flex items-center gap-3 text-gray-900 dark:text-white">
                        <span className="p-2 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg text-indigo-600 dark:text-indigo-400">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                            </svg>
                        </span>
                        Operator Status
                    </h3>
                    <div className="flex items-center justify-between mb-6">
                        <span className="text-gray-600 dark:text-gray-400 font-medium">Status</span>
                        <span className={`px-4 py-1.5 rounded-full text-sm font-bold uppercase tracking-wide ${operatorStatus ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'}`}>
                            {operatorStatus ? 'Authorized' : 'Not Authorized'}
                        </span>
                    </div>
                    {operatorStatus === false && (
                        <button 
                            onClick={handleSetOperator} 
                            disabled={loading}
                            className={`${btnSecondaryClass} w-full`}
                        >
                            {loading ? 'Processing...' : 'Set Operator'}
                        </button>
                    )}
                    {operatorStatus && (
                        <p className="text-sm text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/10 p-4 rounded-lg border border-green-100 dark:border-green-900/20">
                            Operator set. You can now stake safely.
                        </p>
                    )}
                </div>

                {/* Info Card */}
                <div className="bg-white dark:bg-zama-card p-8 rounded-xl border border-gray-200 dark:border-zama-border shadow-xl transition-colors duration-200">
                    <div className="mb-6">
                        <h3 className="font-bold text-lg flex items-center gap-3 text-gray-900 dark:text-white">
                            <span className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded-lg text-blue-600 dark:text-blue-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            </span>
                            Your Stake
                        </h3>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-zama-border">
                            <span className="text-gray-500 dark:text-gray-400 font-medium">Staked?</span>
                            <span className="font-bold text-gray-900 dark:text-white">{stakeInfo?.hasStaked ? 'Yes' : 'No'}</span>
                        </div>
                        <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-zama-border">
                            <span className="text-gray-500 dark:text-gray-400 font-medium">Lock End</span>
                            <span className="font-bold text-gray-900 dark:text-white">{formatTimestamp(stakeInfo?.lockEnd)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-2">
                            <span className="text-gray-500 dark:text-gray-400 font-medium">Voting Power</span>
                            <div className="flex items-center gap-3">
                                <div className="font-mono font-bold text-xl text-primary-600 dark:text-primary-400">
                                    {decryptedVotingPower !== null ? formatBalance(decryptedVotingPower, 6) : '****'}
                                </div>
                                {votingPowerHandle !== null && votingPowerHandle !== BigInt(0) && (
                                    <button 
                                        onClick={handleDecryptVotingPower}
                                        disabled={loading}
                                        className="px-3 py-1.5 text-xs font-bold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-zama-base hover:bg-gray-200 dark:hover:bg-zama-border rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        Decrypt
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Staking Form */}
            {!stakeInfo?.hasStaked ? (
                <div className="bg-white dark:bg-zama-card p-8 rounded-xl border border-gray-200 dark:border-zama-border shadow-xl transition-colors duration-200">
                    <h3 className="font-bold text-xl mb-2 text-gray-900 dark:text-white">Stake wUSDC</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-8 max-w-2xl">Stake your confidential wUSDC to gain voting power. Higher lock periods grant more power. The amount remains confidential.</p>
                    <div className="flex flex-col md:flex-row gap-6 items-end">
                        <div className="flex-1 w-full">
                            <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Amount (wUSDC)</label>
                            <input
                                type="number"
                                step="any"
                                placeholder="0.00"
                                value={stakeAmount}
                                onChange={(e) => setStakeAmount(e.target.value)}
                                disabled={loading}
                                className={inputClass}
                            />
                        </div>
                        <div className="w-full md:w-56">
                            <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Lock Duration</label>
                            <select
                                value={lockMonths}
                                onChange={(e) => setLockMonths(Number(e.target.value) as 1 | 3 | 6)}
                                disabled={loading}
                                className={inputClass}
                            >
                                <option value={1}>1 Month (1x)</option>
                                <option value={3}>3 Months (1.5x)</option>
                                <option value={6}>6 Months (2x)</option>
                            </select>
                        </div>
                        <button
                            onClick={handleStake}
                            disabled={loading || !stakeAmount || operatorStatus === false}
                            className={`${btnPrimaryClass} w-full md:w-auto whitespace-nowrap`}
                        >
                            {loading ? 'Wait...' : 'Stake Tokens'}
                        </button>
                    </div>
                </div>
            ) : (
                <div className="bg-white dark:bg-zama-card border border-gray-200 dark:border-zama-border rounded-xl p-8 text-center shadow-xl">
                    <div className="w-16 h-16 bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Staking Active</h3>
                    <p className="text-gray-600 dark:text-gray-300">You have successfully staked tokens. You can now participate in voting.</p>
                </div>
            )}
        </div>
    );
};

export default StakingTest;

