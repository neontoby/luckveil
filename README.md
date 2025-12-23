# LuckVeil: Encrypted Lottery on FHEVM

LuckVeil is a fully encrypted, on-chain lottery built with Zama FHEVM. Players submit seven numbers (1-9) encrypted on
the client, the contract generates seven encrypted random numbers, and rewards are calculated without ever revealing the
inputs or results on-chain. Points remain encrypted until the player chooses to decrypt them locally.

This repository contains:
- A Solidity smart contract that handles encrypted ticket storage, encrypted draws, and encrypted rewards.
- A React + Vite frontend that encrypts user inputs, submits transactions, and decrypts points on demand.
- Hardhat tasks and tests for local development and Sepolia verification.

## Project Goals
- Preserve player privacy: ticket numbers, draw numbers, and points are never stored in plaintext on-chain.
- Keep the game verifiable: all logic is on-chain and deterministic given encrypted inputs.
- Provide a smooth UX: one-click wallet connection, fast input validation, and clear state updates.
- Demonstrate FHEVM patterns: encrypted storage, encrypted RNG, and user-side decryption flow.

## Problem This Solves
Traditional on-chain lotteries leak sensitive data:
- Players expose their chosen numbers, enabling front-running or social inference.
- Rewards are calculated publicly, revealing a player's luck and balance.
- Even if randomness is fair, transparency can harm privacy.

LuckVeil solves this by applying Fully Homomorphic Encryption (FHE). Every sensitive value is encrypted end-to-end, yet
the smart contract can still compute matches and rewards. Players can prove game outcomes on-chain without exposing their
inputs.

## Key Advantages
- End-to-end privacy for player choices and rewards.
- On-chain reward logic with no plaintext leakage.
- Simple, fixed ticket price and clear payout tiers.
- Client-side decryption with explicit user consent.
- Clean separation between reads (viem) and writes (ethers) in the frontend.

## Core Features
- Buy a ticket for 0.001 ETH with seven encrypted numbers (1-9).
- Trigger a draw that generates seven encrypted random numbers.
- Award encrypted points based on match count:
  - 1 match: 100 points
  - 2 matches: 1,000 points
  - 3 or more matches: 10,000 points
- View encrypted ticket numbers, draw numbers, and points.
- Decrypt points locally using the Zama relayer flow.

## Tech Stack
- Solidity + Hardhat for contract development
- Zama FHEVM (fhevm/solidity) for encrypted data types and operations
- React + Vite for frontend UI
- RainbowKit + wagmi for wallet connection
- viem for contract reads
- ethers for contract writes
- Plain CSS (no Tailwind)

## Architecture Overview
1. User inputs seven numbers (1-9) in the UI.
2. The frontend encrypts those numbers with the Zama relayer client.
3. The encrypted ticket is submitted to the contract with 0.001 ETH.
4. When the user starts the draw, the contract generates encrypted random numbers and counts matches.
5. Rewards are computed as encrypted points and stored per user.
6. The UI reads encrypted values via viem and only decrypts points on demand.

## Repository Structure
```
.
├── contracts/                Smart contracts
│   └── LuckyLottery.sol      Encrypted lottery logic
├── deploy/                   Deployment scripts
├── tasks/                    Hardhat tasks (buy ticket, start draw, decrypt points)
├── test/                     Tests (local and Sepolia)
├── home/                     React frontend (Vite)
│   ├── src/
│   └── package.json
├── hardhat.config.ts
└── README.md
```

## Requirements
- Node.js 20+
- npm
- A funded Sepolia account for deployment and frontend testing

## Install Dependencies
From the repository root:
```bash
npm install
```

Frontend dependencies (inside `home/`):
```bash
cd home
npm install
```

## Environment Variables (Contracts Only)
Create a `.env` file in the repository root with:
```
INFURA_API_KEY=your_infura_key
PRIVATE_KEY=your_private_key
ETHERSCAN_API_KEY=optional_etherscan_key
```
Notes:
- Deployments use a private key, not a mnemonic.
- The frontend does not use environment variables.

## Contract Workflow
Compile:
```bash
npm run compile
```

Run tests:
```bash
npm run test
```

Start a local FHEVM-compatible node:
```bash
npx hardhat node
```

Deploy locally:
```bash
npx hardhat deploy --network localhost
```

Deploy to Sepolia:
```bash
npx hardhat deploy --network sepolia
```

Verify on Sepolia (optional):
```bash
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
```

## Hardhat Tasks
Print accounts:
```bash
npx hardhat accounts
```

Print deployed contract address:
```bash
npx hardhat --network sepolia task:address
```

Buy a ticket (CLI):
```bash
npx hardhat --network sepolia task:buy-ticket --numbers 1,2,3,4,5,6,7
```

Start a draw (CLI):
```bash
npx hardhat --network sepolia task:start-draw
```

Decrypt points (CLI):
```bash
npx hardhat --network sepolia task:decrypt-points
```

## Frontend Setup
1. Ensure the contract is deployed on Sepolia.
2. Copy the generated ABI from `deployments/sepolia` into `home/src/config/contracts.ts`.
3. Update the deployed contract address in `home/src/config/contracts.ts`.
4. Start the app:
```bash
cd home
npm run dev
```

The frontend is configured for Sepolia and relies on Zama relayer flows for encryption/decryption.

## User Flow
1. Connect your wallet (Sepolia).
2. Enter seven digits between 1 and 9.
3. Purchase a ticket (0.001 ETH).
4. Start the draw to generate encrypted numbers and compute rewards.
5. View encrypted handles for ticket, draw, and points.
6. Decrypt points locally to reveal the clear value.

## Design and Data Guarantees
- Ticket numbers are encrypted before leaving the browser.
- Draw numbers are generated and stored as encrypted values.
- Points remain encrypted on-chain and only the owner can decrypt them.
- The contract exposes view functions that accept explicit player addresses.

## Future Roadmap
- Multi-round history and pagination for draws.
- Additional reward tiers and configurable rules.
- Batch ticket purchases and multi-draw modes.
- Better UX for decryption status and error recovery.
- On-chain event indexing for faster UI refresh.
- Expanded test coverage for edge cases and failure paths.

## License
BSD-3-Clause-Clear. See `LICENSE`.
