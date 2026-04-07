/**
 * Shadow Monarch System — Blockchain Service
 * Simple wrapper for Algorand wallet interactions (Pera / Defly / Mock)
 */

const blockchain = {
    async connectWallet() {
        console.log("Connecting Algorand wallet...");
        // In a real app, integrate with PeraWallet or Defly here.
        // For this demo, we'll return a mock address or use one from Puter if available.
        const mockAddress = "THOMAS_FINANCE_NODE_X402_ADDR_MOCK";
        localStorage.setItem('wallet_address', mockAddress);
        return mockAddress;
    },

    async getBalance(address) {
        try {
            const data = await window.SysteApi.dashboard.getFinance(address);
            return data.wallet ? data.wallet.balanceAlgo : 0;
        } catch (err) {
            console.error("Failed to fetch balance:", err);
            return 0;
        }
    },

    async executeActivationSequence(address) {
        console.log("Triggering x402 Activation Sequence for:", address);
        // This would call the backend /api/payment/execute or similar
        return new Promise((resolve) => {
            setTimeout(() => {
                resolve({
                    txId: "TX_" + Math.random().toString(36).substring(7).toUpperCase(),
                    status: "Confirmed"
                });
            }, 2000);
        });
    }
};

window.Blockchain = blockchain;
