// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

struct LogRecord {
    uint256 chainId;
    address contractAddress;
    uint256 topic0;
    uint256 topic1;
    uint256 topic2;
    uint256 topic3;
    bytes data;
    uint256 blockNumber;
    uint256 opCode;
    uint256 blockHash;
    uint256 txHash;
    uint256 logIndex;
}
struct CallbackConfig { uint256 chainId; address recipient; uint64 gasLimit; bytes payload; }
struct PaymentReceipt {
    uint256 sourceChain;
    address sourceBook;
    bytes32 invoiceId;
    address payer;
    address merchant;
    uint256 amount;
    uint64 paidAt;
    bytes32 referenceHash;
    bytes32 sourceTx;
    uint256 sourceLog;
}
interface IOmni {
    function subscribe(uint256,address,uint256,uint256,uint256,uint256) external;
    function requestCallbackV_1_0(CallbackConfig calldata) external;
    function debt(address) external view returns (uint256);
}
abstract contract GasPayer {
    address public immutable serviceProvider;
    error Unauthorized();
    error TransferFailed();
    error InsufficientGasFunds();
    constructor(address provider) { require(provider != address(0)); serviceProvider = provider; }
    receive() external payable {}
    function pay(uint256 amount) external {
        if (msg.sender != serviceProvider) revert Unauthorized();
        _settle(amount);
    }
    function coverDebt() external { _settle(IOmni(serviceProvider).debt(address(this))); }
    function _settle(uint256 amount) private {
        if (address(this).balance < amount) revert InsufficientGasFunds();
        if (amount == 0) return;
        (bool ok,) = payable(serviceProvider).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
