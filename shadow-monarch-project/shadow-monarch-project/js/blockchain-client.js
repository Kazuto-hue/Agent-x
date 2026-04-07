/* ============================================================
   SHADOW MONARCH — Blockchain Client
   Handles interaction with the Algorand Smart Contract using the ARC-4 ABI.
   ============================================================ */

const SHADOW_MONARCH_APP_ID = 402001; // Example App ID synchronized with SwyftPay

document.addEventListener('DOMContentLoaded', () => {
    const algodClient = new window.algosdk.Algodv2('', 'https://testnet-api.algonode.cloud', '');
    const abiContract = new window.algosdk.ABIContract(window.SHADOW_MONARCH_ABI);

    // UI Elements for Blockchain Actions
    const btnActivate = document.getElementById('btn-activate-system');
    const statusLog = document.getElementById('blockchain-status-log');

    if (btnActivate) {
        btnActivate.addEventListener('click', async () => {
            const address = localStorage.getItem('algorand_address');
            if (!address) {
                alert("Please connect your Algorand wallet first.");
                return;
            }

            logStatus("Initializing System Activation Sequence...");

            try {
                // Here we would normally use a Signer (PeraWallet/Defly)
                // Since this is a Vanilla JS env with manual address entry, 
                // we will simulate the transaction construction.
                
                const atc = new window.algosdk.AtomicTransactionComposer();
                const params = await algodClient.getTransactionParams().do();

                // Call 'activateSystem' method from ABI
                atc.addMethodCall({
                    appID: SHADOW_MONARCH_APP_ID,
                    method: abiContract.getMethodByName('activateSystem'),
                    methodArgs: ["system-node-01", 100],
                    sender: address,
                    suggestedParams: params,
                    signer: async (group) => {
                        // Mock Signer: In a real app, this would trigger a PeraWallet popup
                        console.log("Signing group:", group);
                        throw new Error("Local signing not available. Please use a wallet provider.");
                    }
                });

                logStatus("Awaiting signature from connected wallet...");
                // await atc.execute(algodClient, 4);
                
            } catch (err) {
                if (err.message.includes("Local signing")) {
                    logStatus("Manual Transaction Required: Copying AppCall data...", "warning");
                    // Guide user to use a tool like Lute or Algorand Dispenser for testing
                } else {
                    console.error(err);
                    logStatus("Activation Failed: " + err.message, "error");
                }
            }
        });
    }

    function logStatus(msg, type = "info") {
        console.log(`[Blockchain] [${type.toUpperCase()}] ${msg}`);
        if (statusLog) {
            const entry = document.createElement('div');
            entry.className = `status-entry ${type}`;
            entry.textContent = `> ${msg}`;
            statusLog.prepend(entry);
        }
    }

    // SwyftPay 402 Integration Placeholder
    window.SwyftPay = {
        checkBalanceAndPay: async (amountMicroAlgos) => {
            logStatus(`SwyftPay: Checking 402 balance for ${amountMicroAlgos / 1e6} ALGO...`);
            // Simulated 402 logic
            return true;
        }
    };
});
