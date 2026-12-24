// Run several contract calls (e.g. approve then lock). A passkey wallet batches them into one user operation;
// other wallets send them one at a time, and a failed call stops the rest. Resolves to the last tx hash.
export async function sendCalls({ connector, calls, writeOne, waitOne }) {
  if (connector.id === "circlePasskey") {
    const provider = await connector.getProvider();
    return provider.request({ method: "flashtap_sendCalls", params: [calls] });
  }
  let hash;
  for (const call of calls) {
    hash = await writeOne(call);
    const receipt = await waitOne(hash);
    if (receipt.status === "reverted") throw new Error("Transaction reverted");
  }
  return hash;
}
