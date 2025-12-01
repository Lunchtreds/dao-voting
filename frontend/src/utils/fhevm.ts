import { BrowserProvider, getAddress, hexlify } from "ethers";

let fheInstance: any = null;

export const initializeFheInstance = async () => {
    if (fheInstance) return fheInstance;

    if (typeof window === 'undefined' || !window.ethereum) {
        throw new Error('Ethereum provider not found');
    }

    // @ts-ignore
    const sdk = window.RelayerSDK || window.relayerSDK;
    if (!sdk) {
        throw new Error('RelayerSDK not loaded');
    }

    const { initSDK, createInstance, SepoliaConfig } = sdk;

    await initSDK();

    const config = { ...SepoliaConfig, network: window.ethereum };

    try {
        fheInstance = await createInstance(config);
        return fheInstance;
    } catch (err) {
        console.error('FHEVM initialization failed:', err);
        throw err;
    }
};

export const getFheInstance = () => fheInstance;

export const createEncryptedInput = async (contractAddress: string, userAddress: string, value: number) => {
    const instance = await initializeFheInstance();
    const inputHandle = instance.createEncryptedInput(contractAddress, userAddress);
    inputHandle.add32(value);
    return await inputHandle.encrypt();
};

// Create encrypted input for euint64 (64-bit) - used for unwrap and stake
export const createEncryptedInput64 = async (contractAddress: string, userAddress: string, value: number) => {
    const instance = await initializeFheInstance();
    const inputHandle = instance.createEncryptedInput(contractAddress, userAddress);
    inputHandle.add64(value);
    return await inputHandle.encrypt();
};

// Create encrypted input for euint8 (8-bit) - used for vote choice
export const createEncryptedInput8 = async (contractAddress: string, userAddress: string, value: number) => {
    const instance = await initializeFheInstance();
    const inputHandle = instance.createEncryptedInput(contractAddress, userAddress);
    inputHandle.add8(value);
    return await inputHandle.encrypt();
};

/**
 * Convert handle from SDK format (byte array) to hex string (bytes32) for contract calls
 * SDK returns handles as byte array, but contract needs hex string
 */
export const handleToHex = (handle: any): string => {
    if (Array.isArray(handle)) {
        // Convert byte array to hex string
        return hexlify(Uint8Array.from(handle));
    } else if (typeof handle === 'string' && handle.startsWith('0x')) {
        // Already hex string
        return handle;
    } else {
        // Try to convert bigint or number to hex
        return hexlify(handle);
    }
};

export const reencrypt = async (handle: bigint, contractAddress: string, userAddress: string) => {
    const instance = await initializeFheInstance();

    // Ensure addresses are checksummed
    const checksummedContractAddress = getAddress(contractAddress);
    const checksummedUserAddress = getAddress(userAddress);

    // Generate a temporary keypair for re-encryption
    const keypair = instance.generateKeypair();
    const handleStr = handle.toString();

    const handleContractPairs = [
        {
            handle: handleStr,
            contractAddress: checksummedContractAddress,
        },
    ];

    const startTimeStamp = Math.floor(Date.now() / 1000).toString();
    const durationDays = "10";
    const contractAddresses = [checksummedContractAddress];

    // Create EIP-712 signature for authorization
    const eip712 = instance.createEIP712(
        keypair.publicKey,
        contractAddresses,
        startTimeStamp,
        durationDays
    );

    // Request user signature via Metamask
    const provider = new BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message
    );

    // Perform re-encryption using userDecrypt
    const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace("0x", ""),
        contractAddresses,
        checksummedUserAddress,
        startTimeStamp,
        durationDays
    );

    return result[handleStr];
};

// Public decrypt for unwrap finalization
// Returns abiEncodedClearValues and decryptionProof for finalizeUnwrap
export const publicDecrypt = async (handle: bigint, timeoutMs: number = 120000) => {
    const instance = await initializeFheInstance();
    
    // Convert bigint handle to 64 hex chars (no 0x prefix) for publicDecrypt
    const handleHex = handle.toString(16).padStart(64, '0');
    
    try {
        const decryptPromise = instance.publicDecrypt([handleHex]);
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => {
                reject(new Error(`publicDecrypt timeout after ${timeoutMs}ms`));
            }, timeoutMs);
        });
        
        const result = await Promise.race([decryptPromise, timeoutPromise]);
        
        // SDK v0.9 format: { abiEncodedClearValues, decryptionProof }
        if (result.abiEncodedClearValues && result.decryptionProof) {
            return {
                abiEncodedClearValues: result.abiEncodedClearValues,
                decryptionProof: result.decryptionProof
            };
        }
        
        // Fallback: try to extract from other formats
        throw new Error(`Invalid publicDecrypt response format: ${JSON.stringify(result)}`);
    } catch (error) {
        console.error("❌ publicDecrypt failed:", error);
        throw error;
    }
};
