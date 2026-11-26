// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;
import "../InvoiceReactor.sol";
import "../InvoiceBook.sol";
contract MockOmni {
    CallbackConfig private latest;
    uint256 public requests;
    bool public rejectRequests;
    function setRejectRequests(bool reject) external { rejectRequests=reject; }
    uint256 public subscriptionChain;
    address public subscriptionBook;
    uint256 public subscriptionTopic;
    receive() external payable {}
    function subscribe(uint256 c,address b,uint256 t,uint256,uint256,uint256) external {subscriptionChain=c;subscriptionBook=b;subscriptionTopic=t;}
    function requestCallbackV_1_0(CallbackConfig calldata c) external {require(!rejectRequests);latest=c;requests++;}
    function last() external view returns(CallbackConfig memory) {return latest;}
    function deliver(address target,LogRecord calldata log) external {InvoiceReactor(payable(target)).react(log);}
    function bill(address target,uint256 amount) external {GasPayer(payable(target)).pay(amount);}
    function debt(address) external pure returns(uint256) {return 0;}
}
contract MockProxy {
    receive() external payable {}
    function relay(address target,address reactor,bytes memory payload) external {
        assembly { mstore(add(payload,36),reactor) }
        (bool ok,bytes memory result)=target.call(payload);
        if(!ok) assembly {revert(add(result,32),mload(result))}
    }
    function bill(address target,uint256 amount) external {GasPayer(payable(target)).pay(amount);}
    function debt(address) external pure returns(uint256) {return 0;}
}
contract ReentrantMerchant {
    InvoiceBook public book;
    bool public blocked;
    constructor(address target) {book=InvoiceBook(target);}
    function create(bytes32 salt,uint256 amount,uint64 dueAt,bytes32 ref) external returns(bytes32) {return book.createInvoice(salt,amount,dueAt,ref);}
    function collect() external {book.withdraw();}
    receive() external payable {(bool ok,)=address(book).call(abi.encodeCall(book.withdraw,()));blocked=!ok;}
}
