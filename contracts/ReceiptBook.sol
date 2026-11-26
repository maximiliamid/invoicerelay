// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;
import "./Omni.sol";

contract ReceiptBook is GasPayer {
    uint256 public immutable originChain;
    address public immutable originBook;
    address public immutable reactor;
    mapping(bytes32 => PaymentReceipt) public receipts;
    mapping(bytes32 => bytes32) public fingerprints;
    error InvalidReceipt();
    event ReceiptRecorded(bytes32 indexed invoiceId,bytes32 indexed sourceTx,uint256 sourceLog,address merchant,uint256 amount);
    constructor(uint256 chain,address book,address proxy,address authorizedReactor) payable GasPayer(proxy) {
        require(chain != 0 && book != address(0) && authorizedReactor != address(0));
        originChain=chain; originBook=book; reactor=authorizedReactor;
    }
    function recordReceipt(address injectedReactor,PaymentReceipt calldata item) external {
        if(msg.sender != serviceProvider || injectedReactor != reactor) revert Unauthorized();
        if(item.sourceChain != originChain || item.sourceBook != originBook || item.merchant == address(0) || item.payer == address(0) || item.amount == 0 || item.paidAt == 0) revert InvalidReceipt();
        bytes32 fingerprint=keccak256(abi.encode(item));
        bytes32 previous=fingerprints[item.invoiceId];
        if(previous != bytes32(0)) { if(previous != fingerprint) revert InvalidReceipt(); return; }
        fingerprints[item.invoiceId]=fingerprint;
        receipts[item.invoiceId]=item;
        emit ReceiptRecorded(item.invoiceId,item.sourceTx,item.sourceLog,item.merchant,item.amount);
    }
}
