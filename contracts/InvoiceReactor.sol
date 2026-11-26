// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;
import "./Omni.sol";
import "./ReceiptBook.sol";

contract InvoiceReactor is GasPayer {
    address public constant SYSTEM=0x8888888888888888888888888888888888888888;
    uint256 public constant ANY=0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad;
    uint256 public constant PAID_TOPIC=uint256(keccak256("InvoicePaid(bytes32,address,address,uint256,uint64,bytes32)"));
    address public immutable owner;
    uint256 public immutable originChain;
    address public immutable originBook;
    uint256 public immutable destinationChain;
    address public recipient;
    uint64 public callbackGas=700000;
    mapping(bytes32 => bytes) public pendingPayloads;
    mapping(bytes32 => bytes32) public deliveryInvoices;
    error InvalidConfiguration();
    error UnknownDelivery();
    event DeliveryRequested(bytes32 indexed deliveryId,bytes32 indexed invoiceId,bool retry);
    event DeliveryDeferred(bytes32 indexed deliveryId,bytes32 indexed invoiceId);
    constructor(uint256 sourceChain,address sourceBook,uint256 targetChain) payable GasPayer(SYSTEM) {
        require(sourceChain != 0 && sourceBook != address(0) && targetChain != 0);
        owner=msg.sender; originChain=sourceChain; originBook=sourceBook; destinationChain=targetChain;
        IOmni(SYSTEM).subscribe(sourceChain,sourceBook,PAID_TOPIC,ANY,ANY,ANY);
    }
    modifier onlyOwner() { if(msg.sender != owner) revert Unauthorized(); _; }
    function configureRecipient(address target) external onlyOwner {
        if(target == address(0) || recipient != address(0)) revert InvalidConfiguration();
        recipient=target;
    }
    function setCallbackGas(uint64 amount) external onlyOwner {
        if(amount < 200000 || amount > 2000000) revert InvalidConfiguration();
        callbackGas=amount;
    }
    function react(LogRecord calldata log) external {
        if(msg.sender != SYSTEM) revert Unauthorized();
        if(log.chainId != originChain || log.contractAddress != originBook || log.topic0 != PAID_TOPIC || log.opCode != 3 || log.data.length != 128 || log.topic2 >> 160 != 0) return;
        (address merchant,uint256 amount,uint64 paidAt,bytes32 referenceHash)=abi.decode(log.data,(address,uint256,uint64,bytes32));
        address payer=address(uint160(log.topic2));
        if(merchant == address(0) || payer == address(0) || amount == 0 || paidAt == 0) return;
        bytes32 deliveryId=keccak256(abi.encode(log.txHash,log.logIndex));
        if(pendingPayloads[deliveryId].length != 0) return;
        PaymentReceipt memory item=PaymentReceipt(originChain,originBook,bytes32(log.topic1),payer,merchant,amount,paidAt,referenceHash,bytes32(log.txHash),log.logIndex);
        bytes memory payload=abi.encodeCall(ReceiptBook.recordReceipt,(address(0),item));
        pendingPayloads[deliveryId]=payload;
        deliveryInvoices[deliveryId]=item.invoiceId;
        if(recipient == address(0)) { emit DeliveryDeferred(deliveryId,item.invoiceId); return; }
        try IOmni(SYSTEM).requestCallbackV_1_0(CallbackConfig(destinationChain,recipient,callbackGas,payload)) {
            emit DeliveryRequested(deliveryId,item.invoiceId,false);
        } catch { emit DeliveryDeferred(deliveryId,item.invoiceId); }
    }
    function retry(bytes32 deliveryId) external onlyOwner {
        bytes memory payload=pendingPayloads[deliveryId];
        if(payload.length == 0) revert UnknownDelivery();
        _request(payload);
        emit DeliveryRequested(deliveryId,deliveryInvoices[deliveryId],true);
    }
    function _request(bytes memory payload) private {
        if(recipient == address(0)) revert InvalidConfiguration();
        IOmni(SYSTEM).requestCallbackV_1_0(CallbackConfig(destinationChain,recipient,callbackGas,payload));
    }
}
