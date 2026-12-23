// A sample request and a real paid receipt, so anyone can try FlashTap with no wallet.
export const SAMPLE_TO = "0x0326474Ab143A24fE658180e777385BCfCbFFeB2";

export const sampleRequest = () => ({ network: "testnet", to: SAMPLE_TO, amount: 1_000_000n, id: "0x5a3b1e01", note: "Flat white", name: "Corner Café" });

// A $1 FlashTap payment on Arc Testnet (direct transfer, tagged with its request id).
export const SAMPLE_RECEIPT = "/receipt?net=testnet&tx=0xbd37b7faba21a1a24aadf007fc2acd0e1e31fedba6429ff016bc4be2e2942139";
