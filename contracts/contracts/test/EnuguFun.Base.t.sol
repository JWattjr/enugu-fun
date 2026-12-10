// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {EnuguFun} from "../EnuguFun.sol";

/// @dev Shared fixture. Venue 1 (op1): offers 10 (active, 1 ether) and 11 (inactive, 0.5 ether).
///      Venue 2 (op2): offer 20 (active, 2 ether).
abstract contract EnuguFunTestBase is Test {
    EnuguFun internal c;

    address internal admin = makeAddr("admin");
    address internal op1 = makeAddr("op1");
    address internal op2 = makeAddr("op2");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal stranger = makeAddr("stranger");

    uint256 internal constant V1 = 1;
    uint256 internal constant V2 = 2;
    uint256 internal constant O1 = 10;
    uint256 internal constant O1_OFF = 11;
    uint256 internal constant O2 = 20;
    uint256 internal constant P1 = 1 ether;
    uint256 internal constant P1_OFF = 0.5 ether;
    uint256 internal constant P2 = 2 ether;

    bytes32 internal constant MANIFEST1 = keccak256("manifest1");
    bytes32 internal constant BLOB1 = keccak256("blob1");
    bytes32 internal constant BLOB1_OFF = keccak256("blob1off");
    bytes32 internal constant BLOB2 = keccak256("blob2");
    bytes32 internal constant RCPT = keccak256("receiptBlob");
    bytes32 internal constant RCPT_HASH = keccak256("receiptHash");
    bytes32 internal constant REV = keccak256("reviewBlob");
    bytes32 internal constant REV_HASH = keccak256("reviewHash");

    function setUp() public virtual {
        vm.prank(admin);
        c = new EnuguFun();

        vm.startPrank(admin);
        c.addVenue(V1, op1);
        c.addVenue(V2, op2);
        vm.stopPrank();

        vm.startPrank(op1);
        c.setOffer(O1, V1, BLOB1, P1, true);
        c.setOffer(O1_OFF, V1, BLOB1_OFF, P1_OFF, false);
        vm.stopPrank();

        vm.prank(op2);
        c.setOffer(O2, V2, BLOB2, P2, true);

        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
    }

    function _buy(address buyer, uint256 offerId) internal returns (uint256 ticketId) {
        uint256 price = c.getOffer(offerId).price;
        vm.prank(buyer);
        ticketId = c.purchase{value: price}(offerId);
    }
}
