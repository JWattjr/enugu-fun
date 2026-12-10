// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {EnuguFun} from "../EnuguFun.sol";
import {EnuguFunTestBase} from "./EnuguFun.Base.t.sol";
import {ReentrantOperator, RejectingOperator} from "../test-helpers/EnuguFunHelpers.sol";

/// @dev Receipts, redemption, reviews and withdrawals (incl. malicious operators).
contract EnuguFunLifecycleTest is EnuguFunTestBase {
    uint256 internal tid; // ticket 1: alice @ O1 (venue 1)

    function setUp() public override {
        super.setUp();
        tid = _buy(alice, O1);
    }

    // ---------------------------------------------------------------- issueReceipt
    function test_IssueReceipt_EmitsAndStores() public {
        vm.expectEmit(true, false, false, true, address(c));
        emit EnuguFun.ReceiptIssued(tid, RCPT, RCPT_HASH);
        vm.prank(op1);
        c.issueReceipt(tid, RCPT, RCPT_HASH);

        EnuguFun.Ticket memory t = c.getTicket(tid);
        assertEq(t.receiptBlobId, RCPT);
        assertEq(t.receiptHash, RCPT_HASH);
        assertEq(uint8(t.status), uint8(EnuguFun.Status.Paid)); // independent of redemption
    }

    function test_IssueReceipt_ZeroHashAllowedAndWorksAfterRedeem() public {
        vm.prank(op1);
        c.redeem(tid);
        vm.prank(op1);
        c.issueReceipt(tid, RCPT, bytes32(0));
        assertEq(c.getTicket(tid).receiptBlobId, RCPT);
    }

    function test_RevertWhen_IssueReceiptByStranger() public {
        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.issueReceipt(tid, RCPT, RCPT_HASH);

        vm.prank(alice); // the buyer is not the operator
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.issueReceipt(tid, RCPT, RCPT_HASH);

        vm.prank(op2); // other venue's operator
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.issueReceipt(tid, RCPT, RCPT_HASH);
    }

    function test_RevertWhen_IssueReceiptTwice() public {
        vm.prank(op1);
        c.issueReceipt(tid, RCPT, RCPT_HASH);
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.ReceiptAlreadyIssued.selector, tid));
        c.issueReceipt(tid, keccak256("other"), RCPT_HASH);
        assertEq(c.getTicket(tid).receiptBlobId, RCPT);
    }

    function test_RevertWhen_IssueReceiptUnknownTicket() public {
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownTicket.selector, 99));
        c.issueReceipt(99, RCPT, RCPT_HASH);
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownTicket.selector, 0));
        c.issueReceipt(0, RCPT, RCPT_HASH);
    }

    function test_RevertWhen_IssueReceiptZeroBlobId() public {
        vm.prank(op1);
        vm.expectRevert(EnuguFun.ZeroReceiptBlobId.selector);
        c.issueReceipt(tid, bytes32(0), RCPT_HASH);
    }

    // ---------------------------------------------------------------- redeem
    function test_Redeem_EmitsAndSetsStatus() public {
        vm.expectEmit(true, false, false, true, address(c));
        emit EnuguFun.TicketRedeemed(tid);
        vm.prank(op1);
        c.redeem(tid);
        assertEq(uint8(c.getTicket(tid).status), uint8(EnuguFun.Status.Redeemed));
    }

    function test_RevertWhen_RedeemByStranger() public {
        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.redeem(tid);

        vm.prank(alice);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.redeem(tid);

        vm.prank(op2);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.redeem(tid);
        assertEq(uint8(c.getTicket(tid).status), uint8(EnuguFun.Status.Paid));
    }

    function test_RevertWhen_RedeemTwice() public {
        vm.prank(op1);
        c.redeem(tid);
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.InvalidTicketStatus.selector, tid, EnuguFun.Status.Redeemed));
        c.redeem(tid);
    }

    function test_RevertWhen_RedeemUnknownTicket() public {
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownTicket.selector, 99));
        c.redeem(99);
    }

    // ---------------------------------------------------------------- attachReview
    function test_AttachReview_EmitsAndStores() public {
        vm.prank(op1);
        c.redeem(tid);

        vm.expectEmit(true, false, false, true, address(c));
        emit EnuguFun.ReviewAttached(tid, REV, REV_HASH);
        vm.prank(alice);
        c.attachReview(tid, REV, REV_HASH);

        EnuguFun.Ticket memory t = c.getTicket(tid);
        assertEq(t.reviewBlobId, REV);
        assertEq(t.reviewHash, REV_HASH);
    }

    function test_AttachReview_ZeroHashAllowed() public {
        vm.prank(op1);
        c.redeem(tid);
        vm.prank(alice);
        c.attachReview(tid, REV, bytes32(0));
        assertEq(c.getTicket(tid).reviewBlobId, REV);
    }

    function test_RevertWhen_AttachReviewBeforeRedeem() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.InvalidTicketStatus.selector, tid, EnuguFun.Status.Paid));
        c.attachReview(tid, REV, REV_HASH);
    }

    function test_RevertWhen_AttachReviewByStranger() public {
        vm.prank(op1);
        c.redeem(tid);

        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.attachReview(tid, REV, REV_HASH);

        vm.prank(bob);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.attachReview(tid, REV, REV_HASH);

        vm.prank(op1); // operator is not the ticket owner
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.attachReview(tid, REV, REV_HASH);
    }

    function test_RevertWhen_AttachReviewTwice() public {
        vm.prank(op1);
        c.redeem(tid);
        vm.prank(alice);
        c.attachReview(tid, REV, REV_HASH);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.ReviewAlreadyAttached.selector, tid));
        c.attachReview(tid, keccak256("again"), REV_HASH);
        assertEq(c.getTicket(tid).reviewBlobId, REV);
    }

    function test_RevertWhen_AttachReviewZeroBlobId() public {
        vm.prank(op1);
        c.redeem(tid);
        vm.prank(alice);
        vm.expectRevert(EnuguFun.ZeroReviewBlobId.selector);
        c.attachReview(tid, bytes32(0), REV_HASH);
    }

    function test_RevertWhen_AttachReviewUnknownTicket() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownTicket.selector, 99));
        c.attachReview(99, REV, REV_HASH);
    }

    // ---------------------------------------------------------------- withdraw
    function test_Withdraw_PaysOperatorOnceAndEmits() public {
        uint256 before = op1.balance;
        vm.expectEmit(true, true, false, true, address(c));
        emit EnuguFun.Withdrawn(V1, op1, P1);
        vm.prank(op1);
        c.withdraw(V1);
        assertEq(op1.balance, before + P1);
        assertEq(c.getVenue(V1).balance, 0);
        assertEq(address(c).balance, 0);

        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.ZeroBalance.selector, V1));
        c.withdraw(V1);
    }

    function test_RevertWhen_WithdrawByStranger() public {
        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.withdraw(V1);

        vm.prank(op2);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.withdraw(V1);

        vm.prank(admin);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.withdraw(V1);
        assertEq(c.getVenue(V1).balance, P1);
    }

    function test_RevertWhen_WithdrawZeroBalance() public {
        vm.prank(op2);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.ZeroBalance.selector, V2));
        c.withdraw(V2);
    }

    function test_RevertWhen_WithdrawUnknownVenue() public {
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownVenue.selector, 99));
        c.withdraw(99);
    }

    // ---- malicious operators
    function _addContractVenue(uint256 venueId, address operator, uint256 offerId) internal {
        vm.prank(admin);
        c.addVenue(venueId, operator);
        if (operator == address(0)) return;
    }

    function _reentrantSetup(ReentrantOperator.Mode mode) internal returns (ReentrantOperator rop) {
        rop = new ReentrantOperator();
        _addContractVenue(3, address(rop), 30);
        rop.configure(c, 3, 30, mode);
        rop.callSetOffer(30, keccak256("rop"), 1 ether, true);
        vm.prank(alice);
        c.purchase{value: 1 ether}(30);
        assertEq(c.getVenue(3).balance, 1 ether);
    }

    function test_Reentrancy_InnerWithdrawBlocked_NoDoublePay() public {
        ReentrantOperator rop = _reentrantSetup(ReentrantOperator.Mode.ReenterWithdrawSwallow);
        uint256 contractBefore = address(c).balance; // P1 (venue 1) + 1 ether (venue 3)
        assertEq(contractBefore, P1 + 1 ether);

        vm.expectEmit(true, true, false, true, address(c));
        emit EnuguFun.Withdrawn(3, address(rop), 1 ether);
        rop.callWithdraw();

        assertEq(rop.receiveCount(), 1);
        assertFalse(rop.innerWithdrawOk());
        assertEq(rop.innerWithdrawErr(), abi.encodeWithSelector(EnuguFun.ReentrantCall.selector));
        assertEq(address(rop).balance, 1 ether); // paid exactly once
        assertEq(c.getVenue(3).balance, 0);
        assertEq(address(c).balance, P1); // venue 1 funds untouched
        assertEq(c.getVenue(V1).balance, P1);
    }

    function test_Reentrancy_BubbledInnerRevertMakesOuterWithdrawFail() public {
        ReentrantOperator rop = _reentrantSetup(ReentrantOperator.Mode.ReenterWithdrawBubble);

        vm.expectRevert(abi.encodeWithSelector(EnuguFun.TransferFailed.selector, 3, address(rop), 1 ether));
        rop.callWithdraw();

        assertEq(address(rop).balance, 0);
        assertEq(c.getVenue(3).balance, 1 ether); // balance intact
        assertEq(address(c).balance, P1 + 1 ether);
    }

    function test_Reentrancy_GuardResetsAfterWithdraw() public {
        ReentrantOperator rop = _reentrantSetup(ReentrantOperator.Mode.ReenterWithdrawSwallow);
        rop.callWithdraw();
        // a later legitimate withdraw by another venue is not blocked by a stuck guard
        vm.prank(op1);
        c.withdraw(V1);
        assertEq(address(c).balance, 0);
    }

    function test_Reentrancy_InnerPurchaseKeepsAccountingConsistent() public {
        ReentrantOperator rop = _reentrantSetup(ReentrantOperator.Mode.ReenterPurchaseSwallow);
        rop.callWithdraw();

        // the operator spent its payout on a ticket; funds are not duplicated
        assertTrue(rop.innerPurchaseOk());
        assertEq(address(rop).balance, 0);
        assertEq(c.ticketCountOf(address(rop)), 1);
        assertEq(c.getVenue(3).balance, 1 ether);
        assertEq(address(c).balance, c.getVenue(V1).balance + c.getVenue(3).balance);
    }

    function test_TransferFailed_RejectingOperatorKeepsBalance() public {
        RejectingOperator rej = new RejectingOperator();
        _addContractVenue(4, address(rej), 40);
        // the rejecting operator cannot call setOffer itself (no code), so impersonate it
        vm.prank(address(rej));
        c.setOffer(40, 4, keccak256("rej"), 3 ether, true);
        vm.prank(bob);
        c.purchase{value: 3 ether}(40);

        vm.prank(address(rej));
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.TransferFailed.selector, 4, address(rej), 3 ether));
        c.withdraw(4);

        assertEq(c.getVenue(4).balance, 3 ether);
        assertEq(address(rej).balance, 0);
        assertEq(address(c).balance, P1 + 3 ether);
    }
}
