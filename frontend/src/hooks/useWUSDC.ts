import { useState, useCallback } from 'react';
import { BrowserProvider, Contract } from 'ethers';
import { createEncryptedInput64, reencrypt, publicDecrypt, handleToHex } from '../utils/fhevm';
import { useFhevm } from '../components/FhevmProvider';
import wUSDC_ABI from '../abi/wUSDC.json';

// USDC Token address on Sepolia (from contract constructor)
// Contract: 0x1c7d4b196cb0c7b01d743fbc6116a902379c7238 (6 decimals)
const USDC_ADDRESS = '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238';
const WUSDC_ADDRESS = wUSDC_ABI.address;

// Standard ERC20 ABI for approve, balanceOf, etc.
const ERC20_ABI = [
    'function approve(address spender, uint256 amount) returns (bool)',
    'function balanceOf(address account) view returns (uint256)',
    'function allowance(address owner, address spender) view returns (uint256)',
    'function decimals() view returns (uint8)',
];

export const useWUSDC = () => {
    const { account, isInitialized } = useFhevm();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Get USDC balance
    const getUSDCBalance = useCallback(async (): Promise<bigint | null> => {
        if (!window.ethereum || !account) return null;
        try {
            const provider = new BrowserProvider(window.ethereum);
            const usdcContract = new Contract(USDC_ADDRESS, ERC20_ABI, provider);
            const balance = await usdcContract.balanceOf(account);
            return balance;
        } catch (err: any) {
            console.error('Error getting USDC balance:', err);
            setError(err.message);
            return null;
        }
    }, [account]);

    // Get wUSDC encrypted balance handle
    const getEncryptedBalance = useCallback(async (): Promise<bigint | null> => {
        if (!window.ethereum || !account) return null;
        try {
            const provider = new BrowserProvider(window.ethereum);
            const wusdcContract = new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, provider);
            const handle = await wusdcContract.confidentialBalanceOf(account);
            return handle;
        } catch (err: any) {
            console.error('Error getting encrypted balance:', err);
            setError(err.message);
            return null;
        }
    }, [account]);

    // Decrypt wUSDC balance
    const decryptBalance = useCallback(async (handle: bigint): Promise<number | null> => {
        if (!account || !isInitialized) return null;
        try {
            const value = await reencrypt(handle, WUSDC_ADDRESS, account);
            return Number(value);
        } catch (err: any) {
            console.error('Error decrypting balance:', err);
            setError(err.message);
            return null;
        }
    }, [account, isInitialized]);

    // Check USDC allowance
    const getAllowance = useCallback(async (): Promise<bigint | null> => {
        if (!window.ethereum || !account) return null;
        try {
            const provider = new BrowserProvider(window.ethereum);
            const usdcContract = new Contract(USDC_ADDRESS, ERC20_ABI, provider);
            const allowance = await usdcContract.allowance(account, WUSDC_ADDRESS);
            return allowance;
        } catch (err: any) {
            // USDC faucet contract may not implement allowance
            // Return 0 as default (no allowance)
            console.warn('Allowance not available (contract may not support it):', err.message);
            return BigInt(0);
        }
    }, [account]);

    // Approve USDC for wUSDC contract
    const approve = useCallback(async (amount: bigint): Promise<boolean> => {
        if (!window.ethereum || !account) {
            setError('Wallet not connected');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            const usdcContract = new Contract(USDC_ADDRESS, ERC20_ABI, signer);
            const tx = await usdcContract.approve(WUSDC_ADDRESS, amount);
            await tx.wait();
            return true;
        } catch (err: any) {
            console.error('Error approving USDC:', err);
            setError(err.message);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account]);

    // Wrap USDC to wUSDC
    const wrap = useCallback(async (amount: bigint): Promise<boolean> => {
        if (!window.ethereum || !account || !isInitialized) {
            setError('Wallet not connected or FHEVM not initialized');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            const wusdcContract = new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, signer);
            
            // Try to check allowance, but don't fail if contract doesn't support it
            try {
                const usdcContract = new Contract(USDC_ADDRESS, ERC20_ABI, provider);
                const allowance = await usdcContract.allowance(account, WUSDC_ADDRESS);
                
                if (allowance < amount) {
                    setError(`Insufficient allowance. Please approve first. Current: ${allowance.toString()}, Required: ${amount.toString()}`);
                    setLoading(false);
                    return false;
                }
            } catch (allowanceErr: any) {
                // Allowance check failed - contract may not support it
                // Continue with wrap attempt (some contracts handle approval differently)
                console.warn('Could not check allowance, proceeding with wrap:', allowanceErr.message);
            }

            const tx = await wusdcContract.wrap(account, amount);
            await tx.wait();
            return true;
        } catch (err: any) {
            console.error('Error wrapping USDC:', err);
            setError(err.message);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account, isInitialized]);

    // Unwrap wUSDC to USDC (step 1: create unwrap request)
    const unwrap = useCallback(async (amount: number): Promise<bigint | null> => {
        if (!window.ethereum || !account || !isInitialized) {
            setError('Wallet not connected or FHEVM not initialized');
            return null;
        }
        setLoading(true);
        setError(null);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            const wusdcContract = new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, signer);

            // Create encrypted input for unwrap amount (use add64 for euint64)
            const { handles, inputProof } = await createEncryptedInput64(WUSDC_ADDRESS, account, amount);

            // Convert handle from byte array to hex string (bytes32)
            const handleHex = handleToHex(handles[0]);

            // Specify the exact function signature to avoid ambiguity
            // unwrap(address,address,externalEuint64,bytes)
            const tx = await wusdcContract["unwrap(address,address,bytes32,bytes)"](account, account, handleHex, inputProof);
            const receipt = await tx.wait();

            // Get the burntAmount from UnwrapRequested event
            const unwrapRequestedEvent = receipt.logs.find((log: any) => {
                try {
                    const parsed = wusdcContract.interface.parseLog(log);
                    return parsed && parsed.name === 'UnwrapRequested';
                } catch {
                    return false;
                }
            });

            if (!unwrapRequestedEvent) {
                throw new Error('UnwrapRequested event not found');
            }

            const parsed = wusdcContract.interface.parseLog(unwrapRequestedEvent);
            if (!parsed) {
                throw new Error('Failed to parse UnwrapRequested event');
            }
            const burntAmount = parsed.args[1]; // euint64 burntAmount
            return burntAmount;
        } catch (err: any) {
            console.error('Error unwrapping wUSDC:', err);
            setError(err.message);
            return null;
        } finally {
            setLoading(false);
        }
    }, [account, isInitialized]);

    // Finalize unwrap (step 2: get USDC back)
    const finalizeUnwrap = useCallback(async (burntAmount: bigint): Promise<boolean> => {
        if (!window.ethereum || !account || !isInitialized) {
            setError('Wallet not connected or FHEVM not initialized');
            return false;
        }
        setLoading(true);
        setError(null);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            const wusdcContract = new Contract(WUSDC_ADDRESS, wUSDC_ABI.abi, signer);

            // Public decrypt to get decryption proof
            const { abiEncodedClearValues, decryptionProof } = await publicDecrypt(burntAmount);

            // Decode the cleartext amount from abiEncodedClearValues (uint64)
            // abiEncodedClearValues is hex-encoded bytes, decode it
            const cleartextAmount = BigInt(abiEncodedClearValues);

            // Finalize unwrap
            const tx = await wusdcContract.finalizeUnwrap(burntAmount, cleartextAmount, decryptionProof);
            await tx.wait();
            return true;
        } catch (err: any) {
            console.error('Error finalizing unwrap:', err);
            setError(err.message);
            return false;
        } finally {
            setLoading(false);
        }
    }, [account, isInitialized]);

    return {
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
        contractAddress: WUSDC_ADDRESS,
        usdcAddress: USDC_ADDRESS,
    };
};

