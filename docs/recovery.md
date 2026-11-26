# Delayed receipt recovery

1. Confirm the origin InvoicePaid transaction succeeded. Never pay the invoice again to repair a receipt.
2. Inspect the reactor's DeliveryRequested or DeliveryDeferred event and pendingPayloads delivery ID. The ID is keccak256(abi.encode(uint256(sourceTxHash), sourceLogIndex)). A missing recipient or reverted request leaves the payload stored for retry.
3. Inspect native balances and service-provider debt for the reactor on Lasna and ReceiptBook on Sepolia. Top up with testnet tokens and call coverDebt if debt exists.
4. Check recipient configuration and the destination's immutable reactor/proxy. These must match the public manifest.
5. As reactor owner, call retry(deliveryId). If callback gas is insufficient, increase setCallbackGas within 200,000 to 2,000,000 before retry.
6. Confirm ReceiptRecorded on destination and compare sourceTx/sourceLog/amount/merchant with the origin payment.

Retries consume gas; failed callbacks can also be billed. Identical receipt redelivery cannot duplicate payment or overwrite a receipt. An incorrectly configured immutable receipt contract requires redeployment.

Observed on 26 November 2026: a 700,000 callback gas limit emitted CallbackFailure. The actual Sepolia receipt write estimated 1,246,583 gas. Setting 1,800,000 and retrying the original payload succeeded without a second payment; the next invoice delivered automatically. Deployment also exceeded an old fixed 4,000,000 limit, so the script now estimates exact creation calldata and adds 20%. Both failures and successful transactions remain in public/live-evidence.json.

Prepaid native gas funds in the reactor and receipt contracts cannot be withdrawn by the owner. Fund these testnet-only contracts in small amounts. This does not affect merchants' InvoiceBook withdrawals.

Deployment progress is under .local/deployment-progress.json. Pending hashes are saved before waiting. On timeout, rerun to await the same hash rather than send another deployment. If a transaction reverted, inspect it and preserve its evidence before repairing the corresponding progress entry. Never blindly delete progress while an old transaction is pending.

If a transaction is absent after repeated timeouts, check a second RPC and inspect the deployer's confirmed and pending nonces before assuming it was dropped. Preserve the original hash and nonce. Resubmit a replacement at the same nonce, or clear that pending entry only after confirming it can no longer be mined. A reverted configuration transaction similarly needs its saved configureTransaction cleared after the cause is fixed. Never clear a pending hash solely because one RPC timed out.

The same rule applies to callbackGasTransaction. If changing the desired gas constant or reactor for a future deployment, verify the recorded transaction has finalized and archive its hash before clearing this entry; a hash for a different target value cannot configure the new value. Current mismatches fail closed.
