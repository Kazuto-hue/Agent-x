import algosdk from 'algosdk';
import fs from 'fs';

const account = algosdk.generateAccount();
const mnemonic = algosdk.secretKeyToMnemonic(account.sk);
const privateKeyBase64 = Buffer.from(account.sk).toString('base64');

const envContent = `
DEPLOYER_MNEMONIC="${mnemonic}"
AVM_PRIVATE_KEY=${privateKeyBase64}
AVM_ADDRESS=${account.addr}
ALGOD_TESTNET_URL=https://testnet-api.algonode.cloud
ALGOD_TOKEN=
FACILITATOR_URL=https://facilitator.goplausible.xyz
RESOURCE_PAY_TO=${account.addr}
PORT=4021
`;

fs.writeFileSync('.env', envContent.trim());
console.log('Environment setup complete.');
