import { createPublicClient, http } from 'viem';
import { sepolia } from 'viem/chains';

const SEPOLIA_RPC_URL = 'https://rpc.ankr.com/eth_sepolia';

export const publicClient = createPublicClient({
  chain: sepolia,
  transport: http(SEPOLIA_RPC_URL),
});
