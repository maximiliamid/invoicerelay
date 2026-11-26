# InvoiceRelay architecture

The source contract does not depend on Reactive to release payment. It records a paid invoice and credits only its merchant's withdrawable balance. A merchant can withdraw even if destination delivery is delayed.

Reactive Omni processes the source log through the system contract at 0x8888888888888888888888888888888888888888. InvoiceReactor authenticates the caller, source chain, source address, event signature, topic count and payload length. Duplicate transaction/log identifiers do not generate additional requests. Authorized retry reuses the stored payload.

ReceiptBook trusts the configured Reactive network and proxy. Both proxy caller and injected reactor are checked; the receipt also binds origin chain and InvoiceBook. Identical redelivery is harmless; conflicting data for an existing invoice reverts.

The reactor owner may configure the recipient once, adjust callback gas within bounded limits and retry known deliveries. Ownership is fixed to the deployer. The owner cannot edit invoices, withdraw merchant funds or change receipt authentication.

Reactor and receipt gas accounts are isolated from InvoiceBook. Each has a provider-only pay method and a permissionless coverDebt method that can only pay the configured provider's reported debt.

The UI uses public RPC reads and the user's injected wallet for writes. It has no backend signer. The local walkthrough never calls a wallet or RPC for payments. Its IDs start with sample: and cannot be confused with hexadecimal transaction hashes.

Protocol references:
- https://dev.reactive.network/reactive-contracts
- https://dev.reactive.network/callback-contracts
- https://dev.reactive.network/reactive-mainnet

Solidity tests install a mock system's runtime at the system address in Ganache. This is a local test fixture, not a claim about live network delivery.
