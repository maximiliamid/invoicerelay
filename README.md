# InvoiceRelay

Create an invoice on Base Sepolia. Receive the payment there. Let Reactive Omni record its receipt on Ethereum Sepolia.

The merchant's funds stay on the origin chain. The destination receipt is a payment record, not an asset bridge or proof that work was delivered.

Public app: https://invoicerelay.vercel.app

Source: https://github.com/maximiliamid/invoicerelay

[Watch the 61-second live demo](https://invoicerelay.vercel.app/demo.mp4), [open its invoice](https://invoicerelay.vercel.app/?invoice=0x9c03eba4dc473c239bfff301b1e68fc00d2e69ad8cdaaa546556c1e7b09c79be), or inspect the [transaction evidence](public/live-evidence.json).

## Verified testnet deployment

| Contract | Network | Address |
| --- | --- | --- |
| InvoiceBook | Base Sepolia (84532) | `0xd0cf5cae70b16ca337f70a1d877a018ae871e544` |
| InvoiceReactor | Reactive Lasna (5318007) | `0xd0cf5cae70b16ca337f70a1d877a018ae871e544` |
| ReceiptBook | Ethereum Sepolia (11155111) | `0xec79e016ccb1ec5bfac96f1815d71e9b2f1186e1` |

The same origin and reactor address is expected: the deployer used the same nonce on different chains. Contract code and immutable links were checked on each network.

The recorded UI flow used two locally controlled testnet wallets: [payment](https://sepolia.basescan.org/tx/0xba5c59a23ba84012598c3c35d5d93a4c985b5be7d914259702c13fe75d08bd36), [Reactive request](https://lasna.reactscan.net/tx/0x22dd7b4f89626b84d5ad618b2fcc60b7f9e806bc5fd68fcf5e8870089217a0ef), [receipt](https://sepolia.etherscan.io/tx/0x8f1b54515af8ebc00a6b65c0f906ffb976f4fcff09fb3ebe7973c2f6dbfec368), and [merchant withdrawal](https://sepolia.basescan.org/tx/0x3d97d3f405a575bbbf230940b0016e80e569ca877101fdc23e407ff7c4df3c00) all succeeded. The source and receipt block timestamps differ by three seconds in this run; this is not a benchmark or delivery guarantee.

## Run

Node.js 24 recommended.

```sh
npm ci
npm run contracts:compile
npm run dev
```

Open http://127.0.0.1:3210. Live writes remain disabled until public/deployments.json contains verified contracts. The **Local walkthrough** runs entirely in the browser and is explicitly marked as a simulation.

## Check

```sh
node scripts/check-contracts.mjs
node scripts/check-web.mjs
```

The contract check compiles Solidity 0.8.29 targeting Shanghai and deploys actual bytecode in Ganache. Tests cover invoice lifecycle, invalid payments, expiry, withdrawal reentrancy, event filters, replay, callback authentication, retry and gas billing authorization. Mocks simulate Omni delivery; local success is not evidence of a live network callback.

## Deploy to testnets

Use a fresh testnet-only account. Provide DEPLOYER_FILE (ignored local JSON containing privateKey) or DEPLOYER_KEY through the environment. Never commit keys or pass them in CLI arguments.

```sh
node scripts/deploy.mjs
```

The script checks chain IDs before any writes: Base Sepolia 84532, Lasna 5318007, Ethereum Sepolia 11155111. It verifies protocol code, checks funding, estimates deployment gas with a 20% reserve, deploys origin/reactor/receipt, configures the recipient and checks its immutable links. It sets callback gas to 1,800,000 after the Sepolia receipt path was measured at approximately 1.25 million gas. Progress and pending transaction hashes are saved under ignored .local; rerunning resumes from that state. The public manifest is written only after configuration succeeds.

Initial budgets checked: 0.001 Base Sepolia ETH, 1.1 Lasna lREACT, 0.006 Sepolia ETH. These are minimum checks, not guaranteed deployment estimates. The reactor starts funded with 1 lREACT and destination with 0.005 ETH. Top up as needed.

## Contract flow

- InvoiceBook locks the merchant, amount, reference hash and deadline at creation. Exact payment only; merchant pull-withdrawal.
- InvoiceReactor accepts events only from Omni system, checks the subscribed source and event shape, and calls requestCallbackV_1_0.
- ReceiptBook checks both the callback proxy and injected reactor, validates the source, and stores an idempotent receipt.

See [architecture](docs/architecture.md), [recovery](docs/recovery.md), and [demo steps](docs/demo.md). No audit or mainnet readiness is claimed. The checked-in manifest contains the verified testnet deployments above; evidence includes the initial failed gas limits and successful recovery.

The [UI verification report](docs/ui-check.md) documents browser checks and their limits.

## Privacy

Onchain addresses, amounts and hashes are public. Reference hashes are not encryption. Do not use names or private information as invoice references. The browser remembers invoice IDs and local samples in local storage. Live share links contain the invoice ID only.

Readable live references last for the current page session; after reloading, invoices display their ID. The workspace automatically loads the latest 30 saved IDs, while retaining older IDs in storage. Use Find invoice for an older payment link. A temporary RPC error does not delete saved IDs.

## License

MIT for original code in this repository. Minimal Omni ABI interfaces were written for interoperability; the UNLICENSED Reactive SDK is not vendored.
