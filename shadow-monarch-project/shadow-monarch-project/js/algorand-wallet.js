/* ============================================================
   SHADOW MONARCH — Algorand Wallet Integration
   Uses AlgoSDK for Balance Fetching and Prompt for Address
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
    // Setup AlgoSDK Client for TestNet (via AlgoNode)
    const algodClient = new window.algosdk.Algodv2('', 'https://testnet-api.algonode.cloud', '');

    // UI Elements
    const btnConnect = document.getElementById('btn-connect');
    const btnAddFunds = document.getElementById('btn-add-funds');
    const algoBalanceDisplay = document.getElementById('algo-balance');
    const addressDisplay = document.getElementById('algo-address-disp');

    let currentAccount = null;

    // Check if there is already a connected session on page load
    const savedAddress = localStorage.getItem('algorand_address');
    if (savedAddress && window.algosdk.isValidAddress(savedAddress)) {
        handleConnection(savedAddress);
    }

    // Handle Connect / Disconnect button clicks
    btnConnect.addEventListener('click', () => {
        if (currentAccount) {
            // Disconnect
            handleDisconnection();
        } else {
            // Connect via prompt
            const address = prompt("Please enter your Algorand Public Address:\n(e.g., AABC...)\n\nNote: For security reasons, we are not connecting via PeraWallet directly. This allows us to fetch your public balance without the risk of transaction signing.");

            if (address && address.trim() !== '') {
                // Validate address if algosdk allows it, or just pass it to handleConnection
                const trimmedAddress = address.trim();

                try {
                    // This will throw if invalid format
                    window.algosdk.isValidAddress(trimmedAddress);
                    if (!window.algosdk.isValidAddress(trimmedAddress)) {
                        alert("Invalid Algorand Address format. Please try again.");
                        return;
                    }
                    handleConnection(trimmedAddress);
                } catch (e) {
                    alert("Invalid Algorand Address format. Please try again.");
                }
            }
        }
    });

    // Handle Add Funds
    btnAddFunds.addEventListener('click', async () => {
        if (!currentAccount) return;

        // Since we cannot securely sign out-going transactions directly from the browser 
        // without a wallet extension or app connected via WalletConnect, we will guide 
        // the user to the TestNet faucet to get test ALGO.
        const confirmFaucet = confirm("To add test currency to this address, we will redirect you to the Algorand TestNet Faucet.\n\nYour address has been copied to your clipboard. Do you want to proceed?");

        if (confirmFaucet) {
            try {
                await navigator.clipboard.writeText(currentAccount);
            } catch (err) {
                console.warn("Clipboard copy failed, proceeding anyway", err);
            }
            window.open('https://bank.testnet.algorand.network/', '_blank');
        }
    });

    function handleConnection(address) {
        currentAccount = address;

        // Save to localStorage so it persists on page refresh
        localStorage.setItem('algorand_address', address);

        // Update UI
        btnConnect.innerHTML = `<svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg> Disconnect`;
        btnAddFunds.style.display = 'flex';

        // Show truncated address
        const truncAddr = address.substring(0, 6) + '...' + address.substring(address.length - 4);
        addressDisplay.innerHTML = `<span style="color:var(--void); background:var(--primary); padding:2px 6px; border-radius:4px; font-weight:bold;">${truncAddr}</span>`;

        fetchAndDisplayBalance(currentAccount);
    }

    function handleDisconnection() {
        currentAccount = null;
        localStorage.removeItem('algorand_address');

        btnConnect.innerHTML = `<svg viewBox="0 0 24 24"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v2M3 10v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/></svg> Connect Wallet`;
        btnAddFunds.style.display = 'none';

        addressDisplay.innerHTML = `Not Connected`;
        algoBalanceDisplay.textContent = "0.00";
    }

    async function fetchAndDisplayBalance(address) {
        try {
            const accountInfo = await algodClient.accountInformation(address).do();
            const microAlgos = accountInfo.amount;
            const algos = microAlgos / 1000000;

            // Format to 2 decimal places
            algoBalanceDisplay.textContent = algos.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });
        } catch (err) {
            console.error("Failed to fetch balance:", err);
            algoBalanceDisplay.textContent = "Error";
            // If the account does not exist on testnet or couldn't be loaded
            if (err.message && err.message.includes("does not exist")) {
                algoBalanceDisplay.textContent = "0.00";
            }
        }
    }
});
