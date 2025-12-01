export const formatBalance = (balance: bigint | number | null, decimals: number = 6): string => {
    if (balance === null) return 'Loading...';
    
    // Handle both bigint and number
    if (typeof balance === 'number') {
        const divisor = 10 ** decimals;
        const whole = Math.floor(balance / divisor);
        const fraction = Math.floor(balance % divisor);
        return `${whole.toString()}.${fraction.toString().padStart(decimals, '0')}`;
    }
    
    // Handle bigint
    const divisor = BigInt(10 ** decimals);
    const whole = balance / divisor;
    const fraction = balance % divisor;
    return `${whole.toString()}.${fraction.toString().padStart(decimals, '0')}`;
};

