// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {EnuguFun} from "../EnuguFun.sol";
import {EnuguFunTestBase} from "./EnuguFun.Base.t.sol";

/// @dev Purchases, ticket snapshots, balances, plain transfers and ticket views.
contract EnuguFunPurchaseTest is EnuguFunTestBase {
    // ---------------------------------------------------------------- purchase
    function test_Purchase_FirstTicketIdIsOneAndEmits() public {
        vm.expectEmit(true, true, true, true, address(c));
        emit EnuguFun.TicketPurchased(1, alice, O1, V1, P1, BLOB1);
        vm.prank(alice);
        uint256 id = c.purchase{value: P1}(O1);

        assertEq(id, 1);
        assertEq(c.lastTicketId(), 1);

        EnuguFun.Ticket memory t = c.getTicket(1);
        assertEq(t.owner, alice);
        assertEq(t.offerId, O1);
        assertEq(t.venueId, V1);
        assertEq(t.offerBlobId, BLOB1);
        assertEq(t.amount, P1);
        assertEq(uint8(t.status), uint8(EnuguFun.Status.Paid));
        assertEq(t.receiptBlobId, bytes32(0));
        assertEq(t.reviewBlobId, bytes32(0));
        assertEq(c.getVenue(V1).balance, P1);
        assertEq(address(c).balance, P1);
    }

    function test_Purchase_IdsIncrementAcrossBuyersAndOffers() public {
        assertEq(_buy(alice, O1), 1);
        assertEq(_buy(bob, O2), 2);
        assertEq(_buy(alice, O1), 3);
        assertEq(c.lastTicketId(), 3);
        assertEq(c.getTicket(2).venueId, V2);
        assertEq(c.getTicket(2).owner, bob);
    }

    function test_Purchase_TicketSnapshotsOfferAndAmount() public {
        uint256 id = _buy(alice, O1);

        bytes32 newBlob = keccak256("newBlob");
        vm.prank(op1);
        c.setOffer(O1, V1, newBlob, 5 ether, true);

        EnuguFun.Ticket memory t = c.getTicket(id);
        assertEq(t.offerBlobId, BLOB1);
        assertEq(t.amount, P1);

        // new purchases use the new terms
        vm.prank(bob);
        uint256 id2 = c.purchase{value: 5 ether}(O1);
        assertEq(c.getTicket(id2).offerBlobId, newBlob);
        assertEq(c.getTicket(id2).amount, 5 ether);
        assertEq(c.getTicket(id).amount, P1);
        assertEq(c.getVenue(V1).balance, P1 + 5 ether);
    }

    function test_RevertWhen_PurchaseUnknownOffer() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownOffer.selector, 999));
        c.purchase{value: 1 ether}(999);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownOffer.selector, 0));
        c.purchase{value: 1 ether}(0);
    }

    function test_RevertWhen_PurchaseInactiveOffer() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.InactiveOffer.selector, O1_OFF));
        c.purchase{value: P1_OFF}(O1_OFF);
    }

    function test_RevertWhen_PurchaseAfterDeactivation() public {
        vm.prank(op1);
        c.setOffer(O1, V1, BLOB1, P1, false);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.InactiveOffer.selector, O1));
        c.purchase{value: P1}(O1);
    }

    function test_RevertWhen_PurchaseOneWeiTooLow() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.IncorrectPayment.selector, P1, P1 - 1));
        c.purchase{value: P1 - 1}(O1);
    }

    function test_RevertWhen_PurchaseOneWeiTooHigh() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.IncorrectPayment.selector, P1, P1 + 1));
        c.purchase{value: P1 + 1}(O1);
    }

    function test_RevertWhen_PurchaseWithZeroValue() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.IncorrectPayment.selector, P1, 0));
        c.purchase(O1);
    }

    function test_Purchase_RevertLeavesNoState() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.IncorrectPayment.selector, P1, P1 + 1));
        c.purchase{value: P1 + 1}(O1);
        assertEq(c.lastTicketId(), 0);
        assertEq(c.ticketCountOf(alice), 0);
        assertEq(address(c).balance, 0);
        assertEq(alice.balance, 100 ether);
    }

    // ---------------------------------------------------------------- plain transfers
    function test_PlainTransferRejected() public {
        (bool ok,) = address(c).call{value: 1 ether}("");
        assertFalse(ok);
        assertEq(address(c).balance, 0);
    }

    function test_TransferWithCalldataRejected() public {
        (bool ok,) = address(c).call{value: 1 ether}(hex"deadbeef");
        assertFalse(ok);
        (bool ok2,) = address(c).call{value: 1 ether}(abi.encodeWithSignature("nonexistent()"));
        assertFalse(ok2);
        assertEq(address(c).balance, 0);
    }

    function test_ZeroValueCallWithoutMatchingFunctionRejected() public {
        (bool ok,) = address(c).call("");
        assertFalse(ok);
        (bool ok2,) = address(c).call(hex"deadbeef");
        assertFalse(ok2);
    }

    // ---------------------------------------------------------------- balances
    function test_Balances_AfterSeveralPurchasesAndWithdraw() public {
        _buy(alice, O1);
        _buy(bob, O1);
        _buy(alice, O1);
        _buy(bob, O2);

        assertEq(c.getVenue(V1).balance, 3 * P1);
        assertEq(c.getVenue(V2).balance, P2);
        assertEq(address(c).balance, 3 * P1 + P2);
        assertEq(alice.balance, 100 ether - 2 * P1);
        assertEq(bob.balance, 100 ether - P1 - P2);

        uint256 opBefore = op1.balance;
        vm.expectEmit(true, true, false, true, address(c));
        emit EnuguFun.Withdrawn(V1, op1, 3 * P1);
        vm.prank(op1);
        c.withdraw(V1);

        assertEq(op1.balance, opBefore + 3 * P1);
        assertEq(c.getVenue(V1).balance, 0);
        assertEq(c.getVenue(V2).balance, P2); // second venue unaffected
        assertEq(address(c).balance, P2);
        assertEq(op2.balance, 0);

        // further purchases accrue again
        _buy(alice, O1);
        assertEq(c.getVenue(V1).balance, P1);
        assertEq(address(c).balance, P1 + P2);
    }

    // ---------------------------------------------------------------- ticket views
    function test_TicketsOf_TwoBuyers() public {
        _buy(alice, O1); // 1
        _buy(bob, O2); // 2
        _buy(alice, O2); // 3
        _buy(bob, O1); // 4
        _buy(bob, O1); // 5

        uint256[] memory a = c.ticketsOf(alice);
        uint256[] memory b = c.ticketsOf(bob);
        assertEq(a.length, 2);
        assertEq(a[0], 1);
        assertEq(a[1], 3);
        assertEq(b.length, 3);
        assertEq(b[0], 2);
        assertEq(b[1], 4);
        assertEq(b[2], 5);
        assertEq(c.ticketCountOf(alice), 2);
        assertEq(c.ticketCountOf(bob), 3);
        assertEq(c.ticketCountOf(stranger), 0);
        assertEq(c.ticketsOf(stranger).length, 0);
    }

    function _buyFive() internal {
        for (uint256 i; i < 5; ++i) {
            _buy(alice, O1);
        }
    }

    function test_TicketsOfPage_NormalPages() public {
        _buyFive();
        uint256[] memory p = c.ticketsOfPage(alice, 1, 2);
        assertEq(p.length, 2);
        assertEq(p[0], 2);
        assertEq(p[1], 3);

        p = c.ticketsOfPage(alice, 0, 5);
        assertEq(p.length, 5);
        assertEq(p[4], 5);
    }

    function test_TicketsOfPage_LimitZeroIsEmpty() public {
        _buyFive();
        assertEq(c.ticketsOfPage(alice, 0, 0).length, 0);
        assertEq(c.ticketsOfPage(alice, 2, 0).length, 0);
    }

    function test_TicketsOfPage_LimitClampedToRemaining() public {
        _buyFive();
        uint256[] memory p = c.ticketsOfPage(alice, 3, 100);
        assertEq(p.length, 2);
        assertEq(p[0], 4);
        assertEq(p[1], 5);
    }

    function test_TicketsOfPage_HugeLimit() public {
        _buyFive();
        uint256[] memory p = c.ticketsOfPage(alice, 0, type(uint256).max);
        assertEq(p.length, 5);
        assertEq(p[0], 1);
        assertEq(p[4], 5);

        p = c.ticketsOfPage(alice, 4, type(uint256).max);
        assertEq(p.length, 1);
        assertEq(p[0], 5);
    }

    function test_TicketsOfPage_OffsetAtOrBeyondLengthIsEmpty() public {
        _buyFive();
        assertEq(c.ticketsOfPage(alice, 5, 10).length, 0);
        assertEq(c.ticketsOfPage(alice, 6, 10).length, 0);
        assertEq(c.ticketsOfPage(alice, 1000, type(uint256).max).length, 0);
        assertEq(c.ticketsOfPage(alice, type(uint256).max, type(uint256).max).length, 0);
        assertEq(c.ticketsOfPage(alice, type(uint256).max, 1).length, 0);
    }

    function test_TicketsOfPage_UnknownOwnerIsEmpty() public view {
        assertEq(c.ticketsOfPage(stranger, 0, 10).length, 0);
        assertEq(c.ticketsOfPage(stranger, 0, type(uint256).max).length, 0);
    }
}
