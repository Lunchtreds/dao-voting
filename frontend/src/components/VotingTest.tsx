import { useState, useEffect, useMemo, useCallback } from 'react';
import { useVoting } from '../hooks/useVoting';
import { useStaking } from '../hooks/useStaking';
import { useFhevm } from './FhevmProvider';
import { formatBalance, formatTimestamp } from '../utils';

type TabStatus = 'active' | 'upcoming' | 'ended';

const VotingTest = () => {
    const { account, isInitialized } = useFhevm();
    const {
        loading,
        error,
        getSessions,
        getSession,
        createVoting,
        vote,
        endVoting,
        decryptResults,
        isOwner,
    } = useVoting();
    const { getStakeInfo } = useStaking();

    // Show error message if there's an error
    useEffect(() => {
        if (error) {
            console.error('Voting error:', error);
        }
    }, [error]);

    // Navigation State
    const [view, setView] = useState<'list' | 'detail'>('list');
    const [activeTab, setActiveTab] = useState<TabStatus>('active');
    const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    // Data State
    const [sessions, setSessions] = useState<any[]>([]);
    const [currentSession, setCurrentSession] = useState<any>(null);
    const [results, setResults] = useState<{ yes: number; no: number; abstain: number } | null>(null);
    const [userIsOwner, setUserIsOwner] = useState<boolean>(false);
    const [hasStaked, setHasStaked] = useState<boolean>(false);

    // Form State
    const [title, setTitle] = useState('');
    const [question, setQuestion] = useState('');
    const [startTime, setStartTime] = useState('');
    const [endTime, setEndTime] = useState('');

    // Helper function to extract title from question (title is before \n\n)
    const getTitle = (question: string): string => {
        const parts = question.split('\n\n');
        return parts[0] || question;
    };

    // Helper function to extract question content (after \n\n)
    const getQuestionContent = (question: string): string => {
        const parts = question.split('\n\n');
        return parts.length > 1 ? parts.slice(1).join('\n\n') : '';
    };

    // Standard Styles
    const inputClass = "w-full h-12 px-4 rounded-xl border border-gray-300 dark:border-zama-border bg-white dark:bg-zama-base text-gray-900 dark:text-white focus:ring-1 focus:ring-primary-400 focus:border-transparent outline-none transition-all placeholder-gray-400 dark:placeholder-gray-600";
    const btnPrimaryClass = "h-12 px-6 bg-primary-400 hover:bg-primary-500 text-black font-bold rounded-xl transition-colors shadow-lg shadow-primary-400/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center";

    const refreshList = useCallback(async () => {
        const list = await getSessions();
        setSessions(list);
    }, [getSessions]);

    useEffect(() => {
        if (isInitialized && account) {
            refreshList();
            // Check if user is owner (don't include isOwner in deps to avoid hook order issues)
            isOwner().then(owner => setUserIsOwner(owner)).catch(console.error);
            // Check if user has staked
            getStakeInfo().then(stakeInfo => {
                setHasStaked(stakeInfo?.hasStaked || false);
            }).catch(console.error);
        } else {
            setUserIsOwner(false);
            setHasStaked(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isInitialized, account, refreshList]);

    // Filter Logic - Memoized to prevent recalculation on every render
    const filteredSessions = useMemo(() => {
        return sessions.filter(session => {
            const now = Math.floor(Date.now() / 1000);
            const start = Number(session.startTime);
            const end = Number(session.endTime);
            if (activeTab === 'active') {
                return now >= start && now <= end && session.active;
            } else if (activeTab === 'upcoming') {
                return now < start;
            } else {
                // Ended
                return now > end || !session.active;
            }
        });
    }, [sessions, activeTab]);

    const handleOpenSession = useCallback(async (id: number) => {
        // Load session quickly without vote check - only check when user tries to vote
        const session = await getSession(id, true); // skipVoteCheck = true for faster loading
        if (session) {
            setCurrentSession(session);
            setResults(null); // Reset results
            setSelectedSessionId(id);
            setView('detail');
            // Don't check vote status here - it's too slow. Check only when needed.
        }
    }, [getSession]);

    const handleBackToList = useCallback(() => {
        setView('list');
        setCurrentSession(null);
        setSelectedSessionId(null);
        refreshList();
    }, [refreshList]);

    const handleCreateVoting = useCallback(async () => {
        if (!question || !startTime || !endTime) {
            alert('Please fill in all information');
            return;
        }
        try {
            const start = Math.floor(new Date(startTime).getTime() / 1000);
            const end = Math.floor(new Date(endTime).getTime() / 1000);
            // Combine title and question for the proposal
            const fullQuestion = title ? `${title}\n\n${question}` : question;
            const success = await createVoting(fullQuestion, start, end);
            if (success) {
                setTitle('');
                setQuestion('');
                setStartTime('');
                setEndTime('');
                setIsModalOpen(false);
                await refreshList();
                // Switch to the appropriate tab based on start time
                const now = Math.floor(Date.now() / 1000);
                if (start > now) setActiveTab('upcoming');
                else setActiveTab('active');
            }
        } catch (err: any) {
            alert('Error: ' + err.message);
        }
    }, [question, startTime, endTime, createVoting, refreshList]);

    const handleVote = useCallback(async (choice: 0 | 1 | 2) => {
        if (!currentSession) return;
        
        // Check if user has staked before voting
        if (!hasStaked) {
            alert('You need to stake tokens before voting. Please go to the Staking tab to stake your tokens first.');
            return;
        }
        
        try {
            const success = await vote(currentSession.id, choice);
            if (success) {
                // Update current session optimistically (userVoted = true)
                setCurrentSession((prev: any) => prev ? { ...prev, userVoted: true } : null);
                // Don't refresh - optimistic update is enough
                // Only refresh list if needed (non-blocking)
                refreshList().catch(console.error);
            } else {
                // Show error if vote failed
                if (error) {
                    alert(`Vote failed: ${error}`);
                } else {
                    alert('Vote failed. Please check console for details.');
                }
            }
        } catch (err: any) {
            console.error('Error in handleVote:', err);
            const errorMsg = err.message || 'Unknown error';
            // Show user-friendly error message
            if (errorMsg.includes('Not staked')) {
                alert('You need to stake tokens before voting. Please go to the Staking tab to stake your tokens first.');
            } else {
                alert(`Error voting: ${errorMsg}`);
            }
        }
    }, [currentSession, vote, refreshList, error, hasStaked]);

    const handleDecryptResults = useCallback(async (sessionData?: any) => {
        const data = sessionData || currentSession;
        if (!data?.yesTotalHandle) return;
        const decrypted = await decryptResults(
            data.yesTotalHandle,
            data.noTotalHandle,
            data.abstainTotalHandle,
            data.id // Pass sessionId for caching
        );
        if (decrypted) {
            setResults(decrypted);
        }
    }, [currentSession, decryptResults]);

    const handleEndVoting = useCallback(async () => {
        if (!currentSession) return;
        const success = await endVoting(currentSession.id);
        if (success) {
            // Update session optimistically
            setCurrentSession((prev: any) => prev ? { ...prev, active: false } : null);
            // Refresh session and decrypt in background
            getSession(currentSession.id).then(updated => {
                if (updated) {
                    setCurrentSession(updated);
                    // Auto-decrypt results - call decryptResults directly to avoid circular dependency
                    if (updated.yesTotalHandle) {
                        decryptResults(
                            updated.yesTotalHandle,
                            updated.noTotalHandle,
                            updated.abstainTotalHandle,
                            updated.id
                        ).then(decrypted => {
                            if (decrypted) {
                                setResults(decrypted);
                            }
                        }).catch(console.error);
                    }
                }
            }).catch(console.error);
        }
    }, [currentSession, endVoting, getSession, decryptResults]);

    if (!isInitialized) {
        return (
            <div className="flex flex-col items-center justify-center h-96 text-center p-6">
                <div className="bg-white dark:bg-zama-card border border-gray-200 dark:border-zama-border p-8 rounded-2xl max-w-md w-full shadow-lg">
                    <h2 className="text-2xl font-bold mb-3 text-gray-900 dark:text-white">Wallet Not Connected</h2>
                    <p className="text-gray-500 dark:text-gray-400">Please connect your wallet to access the voting interface.</p>
                </div>
            </div>
        );
    }

    /* ================= DETAIL VIEW ================= */
    if (view === 'detail' && currentSession) {
        const isEnded = !currentSession.active || (Number(currentSession.endTime) < Math.floor(Date.now() / 1000));
        const userVoted = currentSession.userVoted || false;

        return (
            <div className="max-w-4xl mx-auto animate-fade-in">
                {/* Back Button */}
                <button 
                    onClick={handleBackToList}
                    className="flex items-center gap-2 text-gray-500 hover:text-black dark:text-gray-400 dark:hover:text-white mb-6 transition-colors font-medium"
                >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                    </svg>
                    Back to Dashboard
                </button>

                <div className="bg-white dark:bg-zama-card rounded-xl border border-gray-200 dark:border-zama-border overflow-hidden shadow-xl transition-colors duration-200">
                    {/* Header */}
                    <div className="p-8 border-b border-gray-100 dark:border-zama-border bg-gray-50/50 dark:bg-zama-card">
                        <div className="flex flex-wrap items-center gap-4 mb-4 text-sm">
                            <span className="text-xs font-mono text-gray-400 dark:text-gray-500">ID: #{currentSession.id || selectedSessionId}</span>
                            <span className={`px-2.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider ${
                                currentSession.active 
                                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' 
                                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                            }`}>
                                {currentSession.active ? 'Active' : 'Ended'}
                            </span>
                            <span className="text-gray-500 dark:text-gray-400">Start Date:</span>
                            <span className="font-medium text-gray-900 dark:text-white">{formatTimestamp(currentSession.startTime)}</span>
                            <span className="text-gray-500 dark:text-gray-400">End Date:</span>
                            <span className="font-medium text-gray-900 dark:text-white">{formatTimestamp(currentSession.endTime)}</span>
                        </div>
                        <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white leading-tight mb-3">
                            {getTitle(currentSession.question)}
                        </h1>
                        {getQuestionContent(currentSession.question) && (
                            <p className="text-base text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                                {getQuestionContent(currentSession.question)}
                            </p>
                        )}
                    </div>

                    <div className="p-8">

                        {/* Voting Actions */}
                        {currentSession.active && !isEnded ? (
                            !userVoted ? (
                                <div>
                                    <h3 className="font-bold text-lg mb-4 text-gray-900 dark:text-white">Cast your vote</h3>
                                    {!hasStaked && (
                                        <div className="mb-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-300 rounded-xl">
                                            <p className="text-sm font-medium">⚠️ You need to stake tokens before voting. Please go to the Staking tab to stake your tokens first.</p>
                                        </div>
                                    )}
                                    {error && (
                                        <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 rounded-xl">
                                            <p className="text-sm font-medium">{error}</p>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        <button 
                                            onClick={() => handleVote(1)} 
                                            disabled={loading || !hasStaked} 
                                            className="group relative overflow-hidden rounded-lg border-2 border-green-500/20 bg-green-50 dark:bg-green-900/10 p-3 text-center hover:border-green-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                                        >
                                            <div className="font-bold text-base text-green-700 dark:text-green-400">Yes</div>
                                            {loading && (
                                                <div className="absolute inset-0 flex items-center justify-center bg-green-50/80 dark:bg-green-900/20">
                                                    <div className="w-4 h-4 border-2 border-green-600 border-t-transparent rounded-full animate-spin"></div>
                                                </div>
                                            )}
                                        </button>
                                        <button 
                                            onClick={() => handleVote(2)} 
                                            disabled={loading || !hasStaked} 
                                            className="group relative overflow-hidden rounded-lg border-2 border-red-500/20 bg-red-50 dark:bg-red-900/10 p-3 text-center hover:border-red-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                                        >
                                            <div className="font-bold text-base text-red-700 dark:text-red-400">No</div>
                                            {loading && (
                                                <div className="absolute inset-0 flex items-center justify-center bg-red-50/80 dark:bg-red-900/20">
                                                    <div className="w-4 h-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin"></div>
                                                </div>
                                            )}
                                        </button>
                                        <button 
                                            onClick={() => handleVote(0)} 
                                            disabled={loading || !hasStaked} 
                                            className="group relative overflow-hidden rounded-lg border-2 border-gray-300/30 bg-gray-50 dark:bg-zama-base p-3 text-center hover:border-gray-400 dark:hover:border-gray-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                                        >
                                            <div className="font-bold text-base text-gray-700 dark:text-gray-300">Abstain</div>
                                            {loading && (
                                                <div className="absolute inset-0 flex items-center justify-center bg-gray-50/80 dark:bg-zama-base/80">
                                                    <div className="w-4 h-4 border-2 border-gray-600 border-t-transparent rounded-full animate-spin"></div>
                                                </div>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-6 bg-primary-50 dark:bg-primary-900/10 border border-primary-200 dark:border-primary-900/20 rounded-xl flex items-center gap-4">
                                    <div className="w-12 h-12 bg-primary-400 rounded-full flex items-center justify-center text-black shadow-lg shadow-primary-400/20">
                                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                        </svg>
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-lg text-gray-900 dark:text-white">Vote Submitted</h3>
                                        <p className="text-gray-600 dark:text-gray-300">Your encrypted vote has been recorded on-chain.</p>
                                    </div>
                                </div>
                            )
                        ) : null}

                        {/* Admin Actions - Only show if user is owner */}
                        {currentSession.active && userIsOwner && (
                            <div className="mt-10 pt-6 border-t border-gray-100 dark:border-zama-border">
                                <button 
                                    onClick={handleEndVoting} 
                                    disabled={loading}
                                    className="text-sm font-bold text-red-600 hover:text-red-700 dark:text-red-500 dark:hover:text-red-400 flex items-center gap-2 px-4 py-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                    </svg>
                                    End Voting (Admin)
                                </button>
                            </div>
                        )}

                        {/* Results Section */}
                        {(!currentSession.active || isEnded) && (
                            <div className="mt-8">
                                <h3 className="font-bold text-xl mb-4 text-gray-900 dark:text-white">Results</h3>
                                {!results ? (
                                    <div className="p-6 bg-gray-50 dark:bg-zama-base rounded-xl border border-gray-200 dark:border-zama-border flex flex-col sm:flex-row items-center justify-between gap-4">
                                        <p className="text-gray-600 dark:text-gray-300">The voting session has ended. Results are encrypted on-chain.</p>
                                        <button 
                                            onClick={() => handleDecryptResults()} 
                                            disabled={loading}
                                            className={btnPrimaryClass}
                                        >
                                            Decrypt & View Results
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-6">
                                        {[
                                            { label: 'Yes', value: results.yes, color: 'bg-green-500', text: 'text-green-600' },
                                            { label: 'No', value: results.no, color: 'bg-red-500', text: 'text-red-600' },
                                            { label: 'Abstain', value: results.abstain, color: 'bg-gray-400', text: 'text-gray-500' }
                                        ].map((item) => {
                                            const total = results.yes + results.no + results.abstain;
                                            const percentage = total > 0 ? (item.value / total) * 100 : 0;
                                            return (
                                                <div key={item.label}>
                                                    <div className="flex justify-between text-sm mb-2 font-bold">
                                                        <span className="text-gray-900 dark:text-white">{item.label}</span>
                                                        <span className={item.text}>{percentage.toFixed(1)}%</span>
                                                    </div>
                                                    <div className="w-full bg-gray-100 dark:bg-zama-base rounded-full h-4 overflow-hidden">
                                                        <div className={`${item.color} h-full transition-all duration-1000 ease-out`} style={{ width: `${percentage}%` }}></div>
                                                    </div>
                                                    <div className="text-right text-xs text-gray-400 mt-1 font-mono">
                                                        {formatBalance(item.value, 6)} wUSDC
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        <div className="pt-4 border-t border-gray-100 dark:border-zama-border text-center">
                                            <p className="text-sm text-gray-500 dark:text-gray-400">Total Voting Power</p>
                                            <p className="text-xl font-bold text-gray-900 dark:text-white">{formatBalance(results.yes + results.no + results.abstain, 6)} wUSDC</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    /* ================= LIST VIEW (DASHBOARD) ================= */
    return (
        <div className="w-[60%] mx-auto space-y-8">
            {/* Navigation Tabs with Create Button */}
            <div>
                <div className="flex items-baseline gap-8">
                    {(['active', 'upcoming', 'ended'] as TabStatus[]).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`text-sm font-bold uppercase tracking-wider transition-colors underline underline-offset-4 ${
                                activeTab === tab 
                                ? 'underline decoration-primary-400 decoration-2 text-gray-900 dark:text-white' 
                                : 'no-underline text-gray-500 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                            }`}
                        >
                            {tab}
                        </button>
                    ))}
                    <button 
                        onClick={() => setIsModalOpen(true)}
                        className="h-9 px-4 bg-primary-400 hover:bg-primary-500 text-black font-bold rounded-xl transition-colors shadow-lg shadow-primary-400/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center text-sm ml-auto mb-0.5"
                    >
                        <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Create
                    </button>
                </div>
            </div>

            {/* Grid Content */}
            {filteredSessions.length === 0 ? (
                <div className="text-center py-20 bg-gray-50 dark:bg-zama-card rounded-xl border-2 border-dashed border-gray-200 dark:border-zama-border">
                    <p className="text-gray-500 dark:text-gray-400 font-medium">No {activeTab} voting sessions found.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredSessions.map((s) => (
                        <div 
                            key={s.id} 
                            onClick={() => handleOpenSession(s.id)}
                            className="group bg-white dark:bg-zama-card border border-gray-200 dark:border-zama-border rounded-xl p-4 shadow-xl hover:shadow-2xl transition-all cursor-pointer flex flex-col h-full"
                        >
                            <div className="flex justify-between items-start mb-4">
                                <span className="text-xs font-mono text-gray-400 dark:text-gray-500">ID #{s.id}</span>
                                {s.userVoted && (
                                    <span className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 text-[10px] font-bold px-2 py-0.5 rounded uppercase">Voted</span>
                                )}
                            </div>
                            
                            <h3 className="font-bold text-lg text-gray-900 dark:text-white mb-4 line-clamp-2 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                                {getTitle(s.question)}
                            </h3>
                            <div className="mt-auto pt-4 space-y-2 border-t border-gray-100 dark:border-zama-border">
                                <div className="flex justify-between text-xs">
                                    <span className="text-gray-500 dark:text-gray-400">End Time</span>
                                    <span className="font-medium text-gray-900 dark:text-white">{formatTimestamp(s.endTime).split(',')[0]}</span>
                                </div>
                                <div className="w-full mt-4">
                                    <button className={`w-full h-9 rounded-lg font-bold text-sm transition-all ${
                                        activeTab === 'ended' 
                                            ? 'bg-primary-400 hover:bg-primary-500 text-black shadow-lg shadow-primary-400/20 hover:shadow-xl hover:shadow-primary-400/30 hover:scale-[1.02]' 
                                            : 'bg-gray-100 dark:bg-zama-base text-gray-900 dark:text-white group-hover:bg-primary-400 group-hover:text-black hover:shadow-lg hover:scale-[1.02]'
                                    }`}>
                                        {activeTab === 'ended' ? 'View Results' : (s.userVoted ? 'View Vote' : 'Vote Now')}
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create Session Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}></div>
                    <div className="relative bg-white dark:bg-zama-card w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-zama-border animate-fade-in-up">
                        <div className="p-6 border-b border-gray-100 dark:border-zama-border bg-gray-50 dark:bg-zama-card flex justify-between items-center">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white">Create New Session</h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-black dark:hover:text-white">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <div className="p-8 space-y-5">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Title</label>
                                <input
                                    type="text"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Enter vote title..."
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Question</label>
                                <textarea
                                    value={question}
                                    onChange={(e) => setQuestion(e.target.value)}
                                    placeholder="Enter your proposal..."
                                    rows={2}
                                    className="w-full min-h-[80px] px-4 py-3 rounded-xl border border-gray-300 dark:border-zama-border bg-white dark:bg-zama-base text-gray-900 dark:text-white focus:ring-1 focus:ring-primary-400 focus:border-transparent outline-none transition-all placeholder-gray-400 dark:placeholder-gray-600 resize-y"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Start Time</label>
                                    <input
                                        type="datetime-local"
                                        value={startTime}
                                        onChange={(e) => setStartTime(e.target.value)}
                                        className={`${inputClass} [color-scheme:light] dark:[color-scheme:dark]`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">End Time</label>
                                    <input
                                        type="datetime-local"
                                        value={endTime}
                                        onChange={(e) => setEndTime(e.target.value)}
                                        className={`${inputClass} [color-scheme:light] dark:[color-scheme:dark]`}
                                    />
                                </div>
                            </div>
                            <div className="pt-4">
                                <button
                                    onClick={handleCreateVoting}
                                    disabled={loading || !question || !startTime || !endTime}
                                    className={`${btnPrimaryClass} w-full`}
                                >
                                    {loading ? 'Creating...' : 'Launch Session'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default VotingTest;

