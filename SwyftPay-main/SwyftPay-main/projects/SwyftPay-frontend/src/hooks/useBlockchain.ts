import { useState } from 'react';
import algosdk from 'algosdk';
import { algodClient } from '../lib/algorand';
import ABI from '../contracts/contract-abi.json';

// Configure the Smart Contract Application ID
const SHADOW_MONARCH_APP_ID = 0; // Replace with actual TestNet ID

export const useBlockchain = () => {
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState<string | null>(null);

    /**
     * Activates the system by calling the 'activateSystem' method on the smart contract.
     * @param address User's wallet address
     */
    const activateSystem = async (address: string) => {
        setLoading(true);
        setStatus("Initializing System Activation Sequence...");

        try {
            const abiContract = new algosdk.ABIContract(ABI);
            const atc = new algosdk.AtomicTransactionComposer();
            const params = await algodClient.getTransactionParams().do();

            atc.addMethodCall({
                appID: SHADOW_MONARCH_APP_ID,
                method: abiContract.getMethodByName('activateSystem'),
                methodArgs: ["system-node-01", 100],
                sender: address,
                suggestedParams: params,
                signer: async (group) => {
                    // This is a placeholder for wallet signing logic
                    // In a real application, integration with PeraWallet or Defly would go here.
                    console.log("Requested to sign group:", group);
                    return group.map(() => new Uint8Array(0)); // Mock empty signature
                }
            });

            setStatus("Awaiting signature from connected wallet...");
            // await atc.execute(algodClient, 4); // Execute if signed

        } catch (err: any) {
            console.error("Blockchain error:", err);
            setStatus(`Error: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    return {
        activateSystem,
        loading,
        status,
    };
};
