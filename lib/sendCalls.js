// Run several contract calls (e.g. approve then lock). A passkey wallet batches them into one user operation;
// other wallets send them one at a time, and a failed call stops the rest. Resolves to the last tx hash: for other
// wallets the mined one, which differs from the sent one when the wallet sped the transaction up.
export async function sendCalls({ connector, calls, writeOne, waitOne }) {
  if (!calls.length) throw new Error("No calls to send");
  if (connector.id === "circlePasskey") {
    const provider = await connector.getProvider();
    return provider.request({ method: "flashtap_sendCalls", params: [calls] });
  }
  let hash;
  for (const call of calls) {
    const receipt = await waitOne(await writeOne(call));
    if (receipt.status === "reverted") throw new Error("Transaction reverted");
    hash = receipt.transactionHash;
  }
  return hash;
}
