// wagmi remembers the chain a wallet was on, but some wallets change chain (in their own UI, or while signing) without
// telling the app. Ask the wallet itself and switch if it is not on `target`, so a send never hits "chain mismatch".
export async function ensureChain(connector, target, known, switchChain) {
  let actual = known;
  try {
    if (connector?.getChainId) actual = await connector.getChainId();
  } catch {
    // keep the app's record
  }
  if (actual !== target) await switchChain({ chainId: target });
}
