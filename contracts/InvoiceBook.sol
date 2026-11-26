// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

contract InvoiceBook {
    struct Invoice { address merchant; uint256 amount; uint64 dueAt; uint64 paidAt; address payer; bytes32 referenceHash; }
    mapping(bytes32 => Invoice) public invoices;
    mapping(address => uint256) public available;
    bool private withdrawing;
    error InvalidInvoice();
    error AlreadyExists();
    error NotPayable();
    error WrongAmount();
    error NothingToWithdraw();
    error ReentrantCall();
    error TransferFailed();
    event InvoiceCreated(bytes32 indexed invoiceId,address indexed merchant,uint256 amount,uint64 dueAt,bytes32 referenceHash);
    event InvoicePaid(bytes32 indexed invoiceId,address indexed payer,address merchant,uint256 amount,uint64 paidAt,bytes32 referenceHash);
    event Withdrawn(address indexed merchant,uint256 amount);

    function createInvoice(bytes32 salt,uint256 amount,uint64 dueAt,bytes32 referenceHash) external returns(bytes32 id) {
        if (amount == 0 || dueAt <= block.timestamp || referenceHash == bytes32(0)) revert InvalidInvoice();
        id = keccak256(abi.encode(msg.sender,salt));
        if (invoices[id].merchant != address(0)) revert AlreadyExists();
        invoices[id] = Invoice(msg.sender,amount,dueAt,0,address(0),referenceHash);
        emit InvoiceCreated(id,msg.sender,amount,dueAt,referenceHash);
    }
    function payInvoice(bytes32 id) external payable {
        Invoice storage item = invoices[id];
        if(item.merchant == address(0) || item.paidAt != 0 || block.timestamp > item.dueAt) revert NotPayable();
        if(msg.value != item.amount) revert WrongAmount();
        item.paidAt = uint64(block.timestamp);
        item.payer = msg.sender;
        available[item.merchant] += msg.value;
        emit InvoicePaid(id,msg.sender,item.merchant,msg.value,item.paidAt,item.referenceHash);
    }
    function withdraw() external {
        if (withdrawing) revert ReentrantCall();
        uint256 amount = available[msg.sender];
        if(amount == 0) revert NothingToWithdraw();
        withdrawing = true;
        available[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value:amount}("");
        if(!ok) revert TransferFailed();
        withdrawing = false;
        emit Withdrawn(msg.sender,amount);
    }
}
