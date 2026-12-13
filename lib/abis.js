export { erc20Abi } from "viem";

export const gatewayWalletAbi = [
  {
    type: "function",
    name: "deposit",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "value", type: "uint256" },
    ],
    outputs: [],
  },
];

export const gatewayMinterAbi = [
  {
    type: "function",
    name: "gatewayMint",
    stateMutability: "nonpayable",
    inputs: [
      { name: "attestationPayload", type: "bytes" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "event",
    name: "AttestationUsed",
    inputs: [
      { name: "token", type: "address", indexed: true },
      { name: "recipient", type: "address", indexed: true },
      { name: "transferSpecHash", type: "bytes32", indexed: true },
      { name: "sourceDomain", type: "uint32", indexed: false },
      { name: "sourceDepositor", type: "bytes32", indexed: false },
      { name: "sourceSigner", type: "bytes32", indexed: false },
      { name: "value", type: "uint256", indexed: false },
    ],
  },
];
