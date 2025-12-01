export const formatTimestamp = (timestamp: bigint | null): string => {
    if (!timestamp) return 'N/A';
    const date = new Date(Number(timestamp) * 1000);
    return date.toLocaleString();
};

