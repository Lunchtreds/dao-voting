import { useState, useCallback, useRef } from 'react';
import { BrowserProvider, Contract, Interface } from 'ethers';
import { createEncryptedInput8, publicDecrypt, handleToHex } from '../utils/fhevm';
import { useFhevm } from '../components/FhevmProvider';
import VotingContract_ABI from '../abi/VotingContract.json';
import StakingContract_ABI from '../abi/StakingContract.json';

const VOTING_ADDRESS = VotingContract_ABI.address;
const STAKING_ADDRESS = StakingContract_ABI.address;

export const useVoting = () => {
    const { account, isInitialized } = useFhevm();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    // Cache provider and contract instances
    const providerRef = useRef<BrowserProvider | null>(null);
    const contractRef = useRef<Contract | null>(null);
    const signerContractRef = useRef<Contract | null>(null);
    
    // Cache for hasVoted results
    const hasVotedCacheRef = useRef<Map<string, boolean>>(new Map());
    
    // Cache for decrypt results (key: sessionId-handle1-handle2-handle3)
    const decryptCacheRef = useRef<Map<string, { yes: number; no: number; abstain: number }>>(new Map());

    // Get cached provider
    const getProvider = useCallback((): BrowserProvider => {
        if (!window.ethereum) throw new Error('Ethereum provider not found');
        if (!providerRef.current) {
            providerRef.current = new BrowserProvider(window.ethereum);
        }
        return providerRef.current;
    }, []);

    // Get cached read-only contract
    const getContract = useCallback((): Contract => {
        if (!contractRef.current) {
            const provider = getProvider();
            contractRef.current = new Contract(VOTING_ADDRESS, VotingContract_ABI.abi, provider);
        }
        return contractRef.current;
    }, [getProvider]);

    // Get cached contract with signer
    const getContractWithSigner = useCallback(async (): Promise<Contract> => {
        if (!signerContractRef.current) {
            const provider = getProvider();
            const signer = await provider.getSigner();
            signerContractRef.current = new Contract(VOTING_ADDRESS, VotingContract_ABI.abi, signer);
        }
        return signerContractRef.current;
    }, [getProvider]);

    // Get contract owner address
    const getOwner = useCallback(async (): Promise<string | null> => {
        if (!window.ethereum) return null;
        try {
            const votingContract = getContract();
            const owner = await votingContract.owner();
            return owner;
        } catch (err: any) {
            console.error('Error getting owner:', err);
            return null;
        }
    }, [getContract]);

    // Check if current account is owner
    const isOwner = useCallback(async (): Promise<boolean> => {
        if (!account) return false;
        try {
            const owner = await getOwner();
            if (!owner) return false;
            // Compare addresses (case-insensitive)
            return owner.toLowerCase() === account.toLowerCase();
        } catch (err: any) {
            console.error('Error checking owner:', err);
            return false;
        }
    }, [account, getOwner]);

    // Get staking contract address from VotingContract (for debugging)
    const getStakingAddress = useCallback(async (): Promise<string | null> => {
        if (!window.ethereum) return null;
        try {
            const votingContract = getContract();
            const stakingAddress = await votingContract.staking();
            return stakingAddress;
        } catch (err: any) {
            console.error('Error getting staking address from VotingContract:', err);
            return null;
        }
    }, [getContract]);

    // Check if VotingContract is using the correct StakingContract address
    const checkStakingAddress = useCallback(async (): Promise<boolean> => {
        try {
            const votingStakingAddress = await getStakingAddress();
            if (!votingStakingAddress) return false;
            
            const isCorrect = votingStakingAddress.toLowerCase() === STAKING_ADDRESS.toLowerCase();
            
            if (!isCorrect) {
                console.error('❌ STAKING ADDRESS MISMATCH!');
                console.error('VotingContract.staking:', votingStakingAddress);
                console.error('Expected StakingContract address:', STAKING_ADDRESS);
                console.error('This is why voting fails with "Not staked" error!');
            } else {
                console.log('✅ Staking address matches:', STAKING_ADDRESS);
            }
            
            return isCorrect;
        } catch (err: any) {
            console.error('Error checking staking address:', err);
            return false;
        }
    }, [getStakingAddress]);

    // Get current session ID
    const getSessionId = useCallback(async (): Promise<bigint | null> => {
        if (!window.ethereum) return null;
        try {
            const votingContract = getContract();
            const sessionId = await votingContract.sessionId();
            return sessionId;
        } catch (err: any) {
            console.error('Error getting session ID:', err);
            setError(err.message);
            return null;
        }
    }, [getContract]);

    // Check if user has voted
    // Note: Contract doesn't have public getter for voted mapping, so we try to simulate a vote
    // and catch "already voted" error. This is not ideal but works without contract changes.
    // Cached to avoid repeated expensive operations
    const hasVoted = useCallback(async (sessionId: number, skipCache = false): Promise<boolean> => {
        if (!window.ethereum || !account || !isInitialized) return false;
        
        const cacheKey = `${account}-${sessionId}`;
        if (!skipCache && hasVotedCacheRef.current.has(cacheKey)) {
            return hasVotedCacheRef.current.get(cacheKey)!;
        }
        
        try {
            const votingContract = getContract();
            
            // Try to estimate gas for a vote transaction
            // If user has already voted, it will revert with "already voted" error
            try {
                // Create a dummy encrypted input (choice = 0 = abstain)
                const { handles, inputProof } = await createEncryptedInput8(VOTING_ADDRESS, account, 0);
                const handleHex = handleToHex(handles[0]);
                
                // Try to estimate gas - if it fails with "already voted", user has voted
                await votingContract.vote.estimateGas(sessionId, handleHex, inputProof);
                // If estimate succeeds, user hasn't voted yet
                hasVotedCacheRef.current.set(cacheKey, false);
                return false;
            } catch (err: any) {
                // Check if error message contains "already voted"
                const errorMsg = err.message || err.reason || '';
                const voted = errorMsg.includes('already voted');
                hasVotedCacheRef.current.set(cacheKey, voted);
                return voted;
            }
        } catch (err: any) {
            console.error('Error checking vote status:', err);
            return false;
        }
    }, [account, isInitialized, getContract]);

    // Get voting session info
    const getSession = useCallback(async (sessionId: number, skipVoteCheck = false) => {
        if (!window.ethereum) return null;
        try {
            const votingContract = getContract();
            const session = await votingContract.sessions(sessionId);
            
            // Check if user has voted (can be skipped for faster loading)
            let userVoted = false;
            if (account && !skipVoteCheck) {
                userVoted = await hasVoted(sessionId);
            }
            
            return {
                id: sessionId,
                question: session.question,
                startTime: session.startTime,
                endTime: session.endTime,
                active: session.active,
                yesTotalHandle: session.yesTotal,
                noTotalHandle: session.noTotal,
                abstainTotalHandle: session.abstainTotal,
                userVoted,
            };
        } catch (err: any) {
            console.error('Error getting session:', err);
            setError(err.message);
            return null;
        }
    }, [account, hasVoted, getContract]);

    // Create voting session (owner only)
    const createVoting = useCallback(async (
        question: string,
        startTime: number,
        endTime: number
    ): Promise<boolean> => {
        if (!window.ethereum || !account) {
            setError('Wallet not connected');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            const votingContract = await getContractWithSigner();
            const tx = await votingContract.createVoting(question, startTime, endTime);
            await tx.wait();
            return true;
        } catch (err: any) {
            console.error('Error creating voting:', err);
            setError(err.message);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account, getContractWithSigner]);

    // Vote (choice: 0=abstain, 1=yes, 2=no)
    const vote = useCallback(async (sessionId: number, choice: 0 | 1 | 2): Promise<boolean> => {
        if (!window.ethereum || !account || !isInitialized) {
            setError('Wallet not connected or FHEVM not initialized');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            const votingContract = await getContractWithSigner();

            // Debug: Check staking address before voting
            try {
                const stakingAddr = await votingContract.staking();
                console.log('🔍 VotingContract.staking address:', stakingAddr);
                console.log('🔍 Expected StakingContract address:', STAKING_ADDRESS);
                console.log('🔍 Match:', stakingAddr.toLowerCase() === STAKING_ADDRESS.toLowerCase());
                
                if (stakingAddr.toLowerCase() !== STAKING_ADDRESS.toLowerCase()) {
                    console.error('❌ STAKING ADDRESS MISMATCH! This will cause "Not staked" error!');
                    setError(`Staking address mismatch! VotingContract uses ${stakingAddr}, but expected ${STAKING_ADDRESS}. Please redeploy VotingContract.`);
                    return false;
                }
            } catch (checkErr) {
                console.warn('Could not check staking address:', checkErr);
            }

            // Create encrypted input for vote choice (euint8)
            const { handles, inputProof } = await createEncryptedInput8(VOTING_ADDRESS, account, choice);

            // Convert handle from byte array to hex string (bytes32)
            const handleHex = handleToHex(handles[0]);

            // Vote
            const tx = await votingContract.vote(sessionId, handleHex, inputProof);
            await tx.wait();
            
            // Invalidate cache for this session
            const cacheKey = `${account}-${sessionId}`;
            hasVotedCacheRef.current.set(cacheKey, true);
            
            return true;
        } catch (err: any) {
            console.error('Error voting:', err);
            console.error('Error details:', {
                data: err.data,
                reason: err.reason,
                code: err.code,
                message: err.message,
                transaction: err.transaction
            });
            
            // Try to decode error
            let errorMessage = 'Failed to vote';
            
            if (err.data) {
                try {
                    const errorData = err.data;
                    const errorSelector = errorData.length >= 10 ? errorData.slice(0, 10) : null;
                    console.log('🔍 Error selector:', errorSelector);
                    console.log('🔍 Full error data:', errorData);
                    
                    // Known error selectors
                    const errorSelectors: { [key: string]: string } = {
                        '0x08c379a0': 'Error(string)', // Standard Solidity error
                        '0x4e487b71': 'Panic(uint256)', // Solidity panic
                    };
                    
                    if (errorSelector && errorSelectors[errorSelector]) {
                        console.log('🔍 Known error type:', errorSelectors[errorSelector]);
                    }
                    
                    // Try to decode from VotingContract
                    try {
                        const votingInterface = new Interface(VotingContract_ABI.abi);
                        const decodedError = votingInterface.parseError(errorData);
                        
                        if (decodedError) {
                            console.log('✅ Decoded VotingContract error:', decodedError.name, decodedError.args);
                            errorMessage = `VotingContract error: ${decodedError.name}`;
                            if (decodedError.args && decodedError.args.length > 0) {
                                errorMessage += `(${decodedError.args.join(', ')})`;
                            }
                        }
                    } catch (e) {
                        console.log('⚠️  Not a VotingContract error, trying StakingContract...');
                    }
                    
                    // Try to decode from StakingContract
                    if (errorMessage === 'Failed to vote') {
                        try {
                            const stakingInterface = new Interface(StakingContract_ABI.abi);
                            const stakingError = stakingInterface.parseError(errorData);
                            
                            if (stakingError) {
                                console.log('✅ Decoded StakingContract error:', stakingError.name, stakingError.args);
                                errorMessage = `StakingContract error: ${stakingError.name}`;
                                if (stakingError.args && stakingError.args.length > 0) {
                                    errorMessage += ` - ${stakingError.args[0]}`;
                                }
                            }
                        } catch (e) {
                            console.log('⚠️  Not a StakingContract error');
                        }
                    }
                    
                    // Check for ERC7984UnauthorizedSpender error (0x9de3392c)
                    if (errorSelector === '0x9de3392c') {
                        errorMessage = 'ERC7984UnauthorizedSpender: VotingContract does not have permission to use encrypted voting power. Please ensure VotingContract address is set in StakingContract using setVotingContract().';
                        console.error('❌ ERC7984UnauthorizedSpender detected!');
                        console.error('This means VotingContract cannot access encrypted voting power from StakingContract.');
                        console.error('Solution: Run set-voting-contract.ts script to set VotingContract address in StakingContract.');
                    }
                    // If still unknown, check if it's a FHEVM error
                    else if (errorMessage === 'Failed to vote' && errorSelector) {
                        // Check if error data contains handle-like data
                        if (errorData.length > 74) {
                            const possibleHandle = errorData.slice(10, 74);
                            const possibleAddress = '0x' + errorData.slice(-40);
                            console.log('🔍 Possible handle in error:', possibleHandle);
                            console.log('🔍 Possible address in error:', possibleAddress);
                            
                            // This might be a FHEVM/FHE error
                            if (possibleAddress.toLowerCase() === VOTING_ADDRESS.toLowerCase()) {
                                errorMessage = 'FHEVM error: Invalid encrypted input or proof. The encrypted choice might be invalid or the proof might be incorrect.';
                                console.error('❌ FHEVM error detected - likely invalid proof or encrypted input');
                            }
                        }
                    }
                } catch (parseErr) {
                    console.error('❌ Failed to parse error:', parseErr);
                }
            }
            
            // Fallback to reason or message
            if (errorMessage === 'Failed to vote') {
                if (err.reason) {
                    errorMessage = err.reason;
                } else if (err.message) {
                    errorMessage = err.message;
                }
            }
            
            setError(errorMessage);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account, isInitialized, getContractWithSigner]);

    // End voting (owner only) - makes results publicly decryptable
    const endVoting = useCallback(async (sessionId: number): Promise<boolean> => {
        if (!window.ethereum || !account) {
            setError('Wallet not connected');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            // Debug: Check if user is owner before ending
            const owner = await getOwner();
            console.log('🔍 Current account:', account);
            console.log('🔍 Contract owner:', owner);
            console.log('🔍 Is owner:', owner?.toLowerCase() === account?.toLowerCase());
            
            if (!owner || owner.toLowerCase() !== account?.toLowerCase()) {
                setError('Only the contract owner can end voting sessions.');
                return false;
            }
            
            // Check if session has ended (endTime has passed)
            // IMPORTANT: Use blockchain timestamp, not JS timestamp
            const provider = getProvider();
            const votingContract = getContract();
            const session = await votingContract.sessions(sessionId);
            
            // Get blockchain timestamp (this is what the contract uses)
            const latestBlock = await provider.getBlock('latest');
            const blockchainTime = latestBlock?.timestamp || 0;
            const endTime = Number(session.endTime);
            
            console.log('🔍 JS time (Date.now()):', Math.floor(Date.now() / 1000));
            console.log('🔍 Blockchain time (block.timestamp):', blockchainTime);
            console.log('🔍 End time:', endTime);
            console.log('🔍 Has ended (blockchain):', blockchainTime >= endTime);
            console.log('🔍 Session active:', session.active);
            
            if (!session.active) {
                setError('This voting session is not active.');
                return false;
            }
            
            if (blockchainTime < endTime) {
                const remainingSeconds = endTime - blockchainTime;
                const remainingMinutes = Math.floor(remainingSeconds / 60);
                setError(`Voting session has not ended yet. Please wait ${remainingMinutes} more minute(s) (blockchain time: ${blockchainTime}, end time: ${endTime}).`);
                return false;
            }
            
            const signerContract = await getContractWithSigner();
            const tx = await signerContract.endVoting(sessionId);
            await tx.wait();
            return true;
        } catch (err: any) {
            console.error('Error ending voting:', err);
            console.error('Error details:', {
                data: err.data,
                reason: err.reason,
                code: err.code,
                message: err.message,
                transaction: err.transaction
            });
            
            // Try to decode error
            let errorMessage = 'Failed to end voting';
            
            if (err.data) {
                try {
                    const errorData = err.data;
                    const errorSelector = errorData.length >= 10 ? errorData.slice(0, 10) : null;
                    console.log('🔍 Error selector:', errorSelector);
                    
                    // Try to decode from VotingContract
                    try {
                        const votingInterface = new Interface(VotingContract_ABI.abi);
                        const decodedError = votingInterface.parseError(errorData);
                        
                        if (decodedError) {
                            console.log('✅ Decoded VotingContract error:', decodedError.name, decodedError.args);
                            errorMessage = `VotingContract error: ${decodedError.name}`;
                            if (decodedError.args && decodedError.args.length > 0) {
                                errorMessage += `(${decodedError.args.join(', ')})`;
                            }
                            
                            // User-friendly messages
                            if (decodedError.name === 'Error' && decodedError.args[0] === 'not owner') {
                                errorMessage = 'Only the contract owner can end voting sessions.';
                            } else if (decodedError.name === 'Error' && decodedError.args[0] === 'not active') {
                                errorMessage = 'This voting session is not active.';
                            } else if (decodedError.name === 'Error' && decodedError.args[0] === 'not ended') {
                                errorMessage = 'Voting session has not ended yet. Please wait until the end time.';
                            }
                        }
                    } catch (e) {
                        console.log('⚠️  Could not decode VotingContract error:', e);
                        
                        // Check for known error selectors
                        if (errorSelector === '0xd0d25976') {
                            // This might be a FHEVM error related to makePubliclyDecryptable
                            const possibleAddress = '0x' + errorData.slice(-40);
                            console.log('🔍 Possible address in error:', possibleAddress);
                            
                            if (possibleAddress.toLowerCase() === VOTING_ADDRESS.toLowerCase()) {
                                errorMessage = 'FHEVM error: Cannot make results publicly decryptable. This might be because the voting session has no votes yet, or there is an issue with the encrypted handles.';
                            } else {
                                errorMessage = 'FHEVM error: Unknown error occurred while ending voting session.';
                            }
                        }
                    }
                } catch (parseErr) {
                    console.error('❌ Failed to parse error:', parseErr);
                }
            }
            
            // Fallback to reason or message
            if (errorMessage === 'Failed to end voting') {
                if (err.reason) {
                    errorMessage = err.reason;
                } else if (err.message) {
                    errorMessage = err.message;
                }
            }
            
            setError(errorMessage);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account, getContractWithSigner]);

    // Decrypt voting results (after endVoting)
    // Cached to avoid repeated expensive decrypt operations
    const decryptResults = useCallback(async (
        yesTotalHandle: bigint | string,
        noTotalHandle: bigint | string,
        abstainTotalHandle: bigint | string,
        sessionId?: number,
        skipCache = false
    ): Promise<{ yes: number; no: number; abstain: number } | null> => {
        if (!isInitialized) return null;
        try {
            // Helper to convert handle to bigint
            const handleToBigInt = (handle: bigint | string): bigint => {
                if (typeof handle === 'string') {
                    // Remove 0x prefix if present
                    const cleanHex = handle.startsWith('0x') ? handle.slice(2) : handle;
                    // Check if all zeros
                    if (/^0+$/.test(cleanHex)) return 0n;
                    return BigInt('0x' + cleanHex.padStart(64, '0'));
                }
                return handle;
            };

            // Convert handles to bigint
            const yesHandle = handleToBigInt(yesTotalHandle);
            const noHandle = handleToBigInt(noTotalHandle);
            const abstainHandle = handleToBigInt(abstainTotalHandle);

            // Check cache if sessionId provided
            if (sessionId !== undefined && !skipCache) {
                const cacheKey = `${sessionId}-${yesHandle}-${noHandle}-${abstainHandle}`;
                if (decryptCacheRef.current.has(cacheKey)) {
                    return decryptCacheRef.current.get(cacheKey)!;
                }
            }

            // Decode abiEncodedClearValues (uint64) - it's hex-encoded bytes
            // For uint64, it's 8 bytes (16 hex chars) at the end
            const decodeUint64 = (hexValue: string): number => {
                // Remove 0x prefix if present
                const cleanHex = hexValue.startsWith('0x') ? hexValue.slice(2) : hexValue;
                // Pad to 64 chars (32 bytes), then take last 16 chars (8 bytes for uint64)
                const padded = cleanHex.padStart(64, '0');
                const uint64Hex = padded.slice(-16);
                return Number(BigInt('0x' + uint64Hex));
            };

            // Only decrypt non-zero handles
            const [yesResult, noResult, abstainResult] = await Promise.all([
                yesHandle === 0n ? Promise.resolve({ abiEncodedClearValues: '0x' + '0'.repeat(64) }) : publicDecrypt(yesHandle),
                noHandle === 0n ? Promise.resolve({ abiEncodedClearValues: '0x' + '0'.repeat(64) }) : publicDecrypt(noHandle),
                abstainHandle === 0n ? Promise.resolve({ abiEncodedClearValues: '0x' + '0'.repeat(64) }) : publicDecrypt(abstainHandle)
            ]);

            const yes = decodeUint64(yesResult.abiEncodedClearValues);
            const no = decodeUint64(noResult.abiEncodedClearValues);
            const abstain = decodeUint64(abstainResult.abiEncodedClearValues);

            const result = { yes, no, abstain };
            
            // Cache result if sessionId provided
            if (sessionId !== undefined) {
                const cacheKey = `${sessionId}-${yesHandle}-${noHandle}-${abstainHandle}`;
                decryptCacheRef.current.set(cacheKey, result);
            }

            return result;
        } catch (err: any) {
            console.error('Error decrypting results:', err);
            setError(err.message);
            return null;
        }
    }, [isInitialized]);

    // Get all sessions (iterate from 1 to current sessionId)
    // Optimized: fetch all sessions in parallel with batching to avoid overwhelming the RPC
    const getSessions = useCallback(async (): Promise<any[]> => {
        if (!window.ethereum) return [];
        try {
            const votingContract = getContract();
            const currentSessionId = await votingContract.sessionId();
            const sessionCount = Number(currentSessionId);
            
            if (sessionCount === 0) return [];
            
            // Batch requests to avoid overwhelming RPC (max 50 at a time)
            const BATCH_SIZE = 50;
            const sessions: any[] = [];
            
            for (let batchStart = 1; batchStart <= sessionCount; batchStart += BATCH_SIZE) {
                const batchEnd = Math.min(batchStart + BATCH_SIZE - 1, sessionCount);
                const batchPromises = Array.from({ length: batchEnd - batchStart + 1 }, (_, i) => {
                    const sessionId = batchStart + i;
                    return votingContract.sessions(sessionId)
                        .then(session => ({
                            id: sessionId,
                            question: session.question,
                            startTime: session.startTime,
                            endTime: session.endTime,
                            active: session.active,
                            userVoted: false, // Will be checked lazily in getSession()
                        }))
                        .catch(() => {
                            // Skip invalid session IDs
                            return null;
                        });
                });
                
                const batchResults = await Promise.all(batchPromises);
                sessions.push(...batchResults.filter((session): session is any => session !== null));
            }
            
            return sessions;
        } catch (err: any) {
            console.error('Error getting sessions:', err);
            setError(err.message);
            return [];
        }
    }, [getContract]);

    return {
        loading,
        error,
        getSessionId,
        getSession,
        getSessions,
        hasVoted,
        createVoting,
        vote,
        endVoting,
        decryptResults,
        getOwner,
        isOwner,
        getStakingAddress,
        checkStakingAddress,
        contractAddress: VOTING_ADDRESS,
    };
};

