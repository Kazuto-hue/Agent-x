/* ============================================================
   SHADOW MONARCH — Smart Contract ABI
   This ARC-4 ABI allows the application to construct AppCalls to the Algorand Blockchain.
   It acts as a global definition because no bundler is used in this environment.
   Source: SwyftPay-main/SwyftPay-main/projects/SwyftPay-frontend/src/contracts/contract-abi.json
   ============================================================ */
window.SHADOW_MONARCH_ABI = {
    "name": "ShadowMonarchContract",
    "description": "Smart contract ABI for the Shadow Monarch system.",
    "methods": [
        {
            "name": "activateSystem",
            "args": [
                { "type": "string", "name": "userId" },
                { "type": "uint64", "name": "accessLevel" }
            ],
            "returns": { "type": "string" },
            "desc": "Activates user system access within the shadow monarch hierarchy."
        },
        {
            "name": "transferFunds",
            "args": [
                { "type": "address", "name": "recipient" },
                { "type": "uint64", "name": "amount" }
            ],
            "returns": { "type": "void" },
            "desc": "Transfers algos associated with the contract to a recipient address in connection with SwyftPay logic."
        }
    ]
};

