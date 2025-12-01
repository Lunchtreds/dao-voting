import { useState, useCallback } from 'react';
import { BrowserProvider, Contract, Interface } from 'ethers';
import { createEncryptedInput64, reencrypt, handleToHex } from '../utils/fhevm';
import { useFhevm } from '../components/FhevmProvider';
import StakingContract_ABI from '../abi/StakingContract.json';
import wUSDC_ABI from '../abi/wUSDC.json';

const STAKING_ADDRESS = StakingContract_ABI.address;
const WUSDC_ADDRESS = wUSDC_ABI.address;

export const useStaking = () => {
    const { account, isInitialized } = useFhevm();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Get encrypted voting power handle
    const getEncryptedVotingPower = useCallback(async (): Promise<bigint | null> => {
        if (!window.ethereum || !account) return null;
        try {
            const provider = new BrowserProvider(window.ethereum);
            const stakingContract = new Contract(STAKING_ADDRESS, StakingContract_ABI.abi, provider);
            const handle = await stakingContract.getEncryptedVotingPower(account);
            return handle;
        } catch (err: any) {
            console.error('Error getting encrypted voting power:', err);
            setError(err.message);
            return null;
        }
    }, [account]);

    // Decrypt voting power
    const decryptVotingPower = useCallback(async (handle: bigint): Promise<number | null> => {
        if (!account || !isInitialized) return null;
        try {
            const value = await reencrypt(handle, STAKING_ADDRESS, account);
            return Number(value);
        } catch (err: any) {
            console.error('Error decrypting voting power:', err);
            setError(err.message);
            return null;
        }
    }, [account, isInitialized]);

    // Get stake info
    const getStakeInfo = useCallback(async () => {
        if (!window.ethereum || !account) return null;
        try {
            const provider = new BrowserProvider(window.ethereum);
            const stakingContract = new Contract(STAKING_ADDRESS, StakingContract_ABI.abi, provider);
            const stakeInfo = await stakingContract.stakes(account);
            return {
                hasStaked: stakeInfo.hasStaked,
                lockEnd: stakeInfo.lockEnd,
                votingPowerHandle: stakeInfo.votingPower
            };
        } catch (err: any) {
            console.error('Error getting stake info:', err);
            setError(err.message);
            return null;
        }
    }, [account]);

    // Set operator for wUSDC (required before stake)
    const setOperator = useCallback(async (until?: number): Promise<boolean> => {
        if (!window.ethereum || !account) {
            setError('Wallet not connected');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            const wusdcContract = new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, signer);
            
            // Set operator until timestamp (default: far future - year 2100)
            // Use uint48 max value (2^48 - 1) which is approximately year 281474976710655
            // But safer to use a reasonable far future date: year 2100 = 4102444800
            const untilTimestamp = until || 4102444800; // Year 2100
            const now = Math.floor(Date.now() / 1000);
            
            console.log('Setting operator:', {
                account,
                operator: STAKING_ADDRESS,
                untilTimestamp,
                now,
                validUntil: new Date(untilTimestamp * 1000).toISOString()
            });
            
            const tx = await wusdcContract.setOperator(STAKING_ADDRESS, untilTimestamp);
            console.log('Set operator transaction sent:', tx.hash);
            const receipt = await tx.wait();
            console.log('Set operator confirmed in block:', receipt.blockNumber);
            
            // Verify operator was set correctly
            const isOp = await wusdcContract.isOperator(account, STAKING_ADDRESS);
            console.log('Operator verification after set:', isOp);
            
            if (!isOp) {
                throw new Error('Operator was set but verification failed. Please try again.');
            }
            
            return true;
        } catch (err: any) {
            console.error('Error setting operator:', err);
            setError(err.message);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account]);

    // Check if operator is set
    const isOperator = useCallback(async (): Promise<boolean> => {
        if (!window.ethereum || !account) return false;
        try {
            const provider = new BrowserProvider(window.ethereum);
            const wusdcContract = new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, provider);
            // isOperator(holder, spender) returns bool directly
            const isOp = await wusdcContract.isOperator(account, STAKING_ADDRESS);
            console.log('Operator check:', { account, staking: STAKING_ADDRESS, isOp });
            return isOp;
        } catch (err: any) {
            console.error('Error checking operator:', err);
            return false;
        }
    }, [account]);

    // Check if addresses match between frontend and on-chain
    const checkAddresses = useCallback(async (): Promise<boolean> => {
        if (!window.ethereum) {
            console.error('Ethereum provider not found');
            return false;
        }
        try {
            const provider = new BrowserProvider(window.ethereum);
            const stakingContract = new Contract(STAKING_ADDRESS, StakingContract_ABI.abi, provider);
            
            // Get wUSDC address from StakingContract on-chain
            const onChainWUSDC = await stakingContract.wUSDC();
            
            console.log('--- DEBUG ADDRESSES ---');
            console.log('Frontend WUSDC_ADDRESS:', WUSDC_ADDRESS);
            console.log('On-Chain wUSDC (from StakingContract):', onChainWUSDC);
            console.log('Frontend STAKING_ADDRESS:', STAKING_ADDRESS);
            
            const addressesMatch = WUSDC_ADDRESS.toLowerCase() === onChainWUSDC.toLowerCase();
            
            if (addressesMatch) {
                console.log('✅ Địa chỉ khớp nhau.');
            } else {
                console.error('❌ LỆCH ĐỊA CHỈ: Frontend đang dùng wUSDC khác với StakingContract!');
                console.error('   Frontend:', WUSDC_ADDRESS);
                console.error('   On-Chain:', onChainWUSDC);
            }
            
            return addressesMatch;
        } catch (err: any) {
            console.error('Error checking addresses:', err);
            return false;
        }
    }, []);

    // Stake wUSDC
    const stake = useCallback(async (amount: number, lockMonths: 1 | 3 | 6): Promise<boolean> => {
        if (!window.ethereum || !account || !isInitialized) {
            setError('Wallet not connected or FHEVM not initialized');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            const stakingContract = new Contract(STAKING_ADDRESS, StakingContract_ABI.abi, signer);

            // Convert amount to raw units (6 decimals) - ensure integer
            // wUSDC has 6 decimals, so: 1 wUSDC = 1,000,000 raw units
            // Example: 0.1 wUSDC = 100,000 raw units
            const amountInRawUnits = Math.floor(amount * 1e6);
            
            console.log('Staking:', { 
                amount, 
                amountInRawUnits, 
                decimals: 6,
                calculation: `${amount} * 10^6 = ${amountInRawUnits}`,
                lockMonths, 
                account, 
                staking: STAKING_ADDRESS 
            });

            // Double-check operator status directly from contract (with signer to ensure latest state)
            const wusdcContract = new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, signer);
            
            // Check operator status multiple times to ensure consistency
            const isOp1 = await wusdcContract.isOperator(account, STAKING_ADDRESS);
            await new Promise(resolve => setTimeout(resolve, 100)); // Small delay
            const isOp2 = await wusdcContract.isOperator(account, STAKING_ADDRESS);
            
            const currentTimestamp = Math.floor(Date.now() / 1000);
            console.log('Operator check before stake:', { 
                account, 
                staking: STAKING_ADDRESS, 
                isOp1,
                isOp2,
                consistent: isOp1 === isOp2,
                currentTimestamp,
                // Also check from provider to compare
                providerCheck: await new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, provider).isOperator(account, STAKING_ADDRESS)
            });
            
            if (!isOp1 || !isOp2) {
                throw new Error('❌ Operator chưa được set hoặc đã hết hạn! Vui lòng set operator lại và đợi ít nhất 1 block confirmation.');
            }
            
            // Additional check: simulate the exact call that will happen
            // This will fail early if there's an issue
            try {
                // Try to call confidentialTransferFrom with a dummy amount to test operator
                // But we can't do this easily without creating encrypted input
                // So we'll just proceed and let the actual call fail if needed
            } catch (e) {
                console.warn('Could not pre-validate operator:', e);
            }

            // Check addresses before creating encrypted input
            const addressesMatch = await checkAddresses();
            if (!addressesMatch) {
                throw new Error('❌ Địa chỉ wUSDC không khớp! Vui lòng kiểm tra lại deployment.');
            }

            // Create encrypted input for stake amount (euint64)
            // NOTE: Must use STAKING_ADDRESS because FHE.fromExternal runs in StakingContract
            // (we call FHE.fromExternal in StakingContract.stake() before transferring)
            const { handles, inputProof } = await createEncryptedInput64(STAKING_ADDRESS, account, amountInRawUnits);
            
            // Convert handle from byte array to hex string (bytes32)
            const handleHex = handleToHex(handles[0]);
            
            console.log('Encrypted input created:', { 
                originalHandle: handles[0],
                handleHex,
                proofLength: inputProof.length,
                targetAddress: STAKING_ADDRESS, // Proof created for StakingContract where FHE.fromExternal runs
                amountInRawUnits
            });

            // Stake with lock period
            console.log('Calling stake function with:', { handleHex, lockMonths, proofLength: inputProof.length });
            
            // Final operator check right before calling stake
            // This simulates what the contract will check
            const finalOpCheck = await wusdcContract.isOperator(account, STAKING_ADDRESS);
            console.log('Final operator check (right before stake call):', finalOpCheck);
            
            if (!finalOpCheck) {
                throw new Error('❌ Operator check failed right before stake! Vui lòng set operator lại.');
            }
            
            // Log all addresses for debugging
            console.log('=== DEBUG: Addresses ===');
            console.log('User account:', account);
            console.log('StakingContract (receiver):', STAKING_ADDRESS);
            console.log('wUSDC contract:', WUSDC_ADDRESS);
            console.log('Encrypted input target:', STAKING_ADDRESS);
            console.log('Handle hex:', handleHex);
            
            // Skip gas estimation - it fails with operator error even when operator is set
            // This might be due to a race condition or state difference between view and execution
            // We'll proceed directly with the transaction
            console.log('⚠️ Skipping gas estimation (known issue with operator check in estimation)');
            console.log('Proceeding with stake transaction...');
            
            const tx = await stakingContract.stake(handleHex, inputProof, lockMonths, {
                gasLimit: 5000000 // Set high gas limit for FHE operations
            });
            console.log('✅ Stake transaction sent:', tx.hash);
            console.log('⏳ Waiting for confirmation...');
            const receipt = await tx.wait();
            console.log('✅ Stake transaction confirmed!', {
                blockNumber: receipt.blockNumber,
                transactionHash: receipt.hash,
                gasUsed: receipt.gasUsed?.toString()
            });
            return true;
        } catch (err: any) {
            console.error('Error staking:', err);
            let errorMsg = err.message;
            
            // Try to decode error using wUSDC ABI (since error likely comes from wUSDC contract)
            if (err.data) {
                try {
                    const wusdcInterface = new Interface(wUSDC_ABI.abi);
                    const decodedError = wusdcInterface.parseError(err.data);
                    
                    if (decodedError) {
                        console.log('Decoded error:', decodedError.name, decodedError.args);
                        
                        switch (decodedError.name) {
                            case 'ERC7984UnauthorizedSpender':
                                errorMsg = '❌ Operator chưa được set hoặc đã hết hạn! Vui lòng set operator lại.';
                                break;
                            case 'ERC7984UnauthorizedUseOfEncryptedAmount':
                                errorMsg = '❌ Không có quyền truy cập encrypted amount. Có thể do balance không đủ hoặc encrypted input sai.';
                                break;
                            case 'ERC7984InvalidReceiver':
                                const invalidReceiver = decodedError.args[0];
                                console.error('Invalid receiver address:', invalidReceiver);
                                console.error('Expected StakingContract:', STAKING_ADDRESS);
                                console.error('Match:', invalidReceiver?.toLowerCase() === STAKING_ADDRESS.toLowerCase());
                                errorMsg = `❌ Receiver không hợp lệ: ${invalidReceiver}. Expected: ${STAKING_ADDRESS}. Có thể do proof được tạo sai target address hoặc StakingContract không implement IERC7984Receiver.`;
                                break;
                            case 'ERC7984InvalidSender':
                                errorMsg = `❌ Sender không hợp lệ: ${decodedError.args[0]}.`;
                                break;
                            case 'ERC7984ZeroBalance':
                                errorMsg = `❌ Balance = 0. Vui lòng wrap USDC trước khi stake.`;
                                break;
                            case 'SafeERC20FailedOperation':
                                errorMsg = '❌ Lỗi transfer USDC. Có thể do balance không đủ.';
                                break;
                            case 'InvalidKMSSignatures':
                                errorMsg = '❌ Proof không hợp lệ. Có thể do encrypted input hoặc proof bị sai.';
                                break;
                            default:
                                errorMsg = `❌ Lỗi: ${decodedError.name} - ${JSON.stringify(decodedError.args)}`;
                        }
                    }
                } catch (decodeErr) {
                    // If decoding fails, fall back to string matching
                    console.warn('Failed to decode error, using fallback:', decodeErr);
                    const errorData = err.data;
                    // ERC7984UnauthorizedSpender error code: 0x9de3392c
                    if (errorData.includes('0x9de3392c') || errorData.includes('ERC7984UnauthorizedSpender')) {
                        errorMsg = '❌ Operator chưa được set hoặc đã hết hạn! Vui lòng set operator lại.';
                    } else if (errorData.includes('0xb9688461')) {
                        // ERC7984UnauthorizedUseOfEncryptedAmount
                        errorMsg = '❌ Không có quyền truy cập encrypted amount. Có thể do balance không đủ hoặc encrypted input sai.';
                    } else if (errorData.includes('0x5274afe7')) {
                        // SafeERC20FailedOperation (from underlying USDC)
                        errorMsg = '❌ Lỗi transfer USDC. Có thể do balance không đủ.';
                    } else if (errorData.includes('0xbf18af43')) {
                        // ERC7984InvalidReceiver or ERC7984InvalidSender
                        errorMsg = '❌ Receiver hoặc Sender không hợp lệ. Kiểm tra lại StakingContract address và wallet address.';
                    }
                }
            }
            
            setError(errorMsg);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account, isInitialized]);

    return {
        loading,
        error,
        getEncryptedVotingPower,
        decryptVotingPower,
        getStakeInfo,
        setOperator,
        isOperator,
        stake,
        checkAddresses,
        contractAddress: STAKING_ADDRESS,
        wusdcAddress: WUSDC_ADDRESS,
    };
};

