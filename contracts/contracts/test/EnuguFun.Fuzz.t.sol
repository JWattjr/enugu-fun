// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {EnuguFun} from "../EnuguFun.sol";
import {EnuguFunTestBase} from "./EnuguFun.Base.t.sol";
import {EnuguFunHandler} from "../test-helpers/EnuguFunHelpers.sol";

/// @dev Fuzz tests and the balance-conservation invariant.
contract EnuguFunFuzzTest is EnuguFunTestBase {
    EnuguFunHandler internal handler;

    function setUp() public override {
        super.setUp();

        // third venue so the invariant covers several venues
        address op3 = makeAddr("op3");
        vm.prank(admin);
        c.addVenue(3, op3);
        vm.prank(op3);
        c.setOffer(30, 3, keccak256("o30"), 0.3 ether, true);

        address[] memory ops = new address[](3);
        ops[0] = op1;
        ops[1] = op2;
        ops[2] = op3;
        address[] memory buyers = new address[](3);
        buyers[0] = alice;
        buyers[1] = bob;
        buyers[2] = stranger;
        uint256[] memory offers = new uint256[](3);
        offers[0] = O1;
        offers[1] = O2;
        offers[2] = 30;

        handler = new EnuguFunHandler(c, ops, buyers, offers);
        targetContract(address(handler));
    }

    // ---------------------------------------------------------------- fuzz
    function testFuzz_PurchaseExactPrice(uint256 price, address buyer) public {
        price = bound(price, 1, 1e27);
        vm.assume(buyer.code.length == 0 && buyer != address(0) && buyer != address(c));
        vm.prank(op1);
        c.setOffer(77, V1, BLOB1, price, true);
        vm.deal(buyer, price);

        uint256 id = c.lastTicketId() + 1;
        vm.expectEmit(true, true, true, true, address(c));
        emit EnuguFun.TicketPurchased(id, buyer, 77, V1, price, BLOB1);
        vm.prank(buyer);
        assertEq(c.purchase{value: price}(77), id);

        assertEq(c.getTicket(id).amount, price);
        assertEq(c.getVenue(V1).balance, price);
        assertEq(address(c).balance, price);
        assertEq(buyer.balance, 0);
    }

    function testFuzz_WrongValueAlwaysReverts(uint256 price, uint256 value) public {
        price = bound(price, 1, 1e27);
        value = bound(value, 0, 2e27);
        vm.assume(value != price);
        vm.prank(op1);
        c.setOffer(77, V1, BLOB1, price, true);
        vm.deal(alice, value);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.IncorrectPayment.selector, price, value));
        c.purchase{value: value}(77);
        assertEq(c.lastTicketId(), 0);
        assertEq(address(c).balance, 0);
    }

    function testFuzz_RepricingNeverChangesExistingTicket(uint256 newPrice) public {
        newPrice = bound(newPrice, 1, 1e27);
        uint256 id = _buy(alice, O1);
        vm.prank(op1);
        c.setOffer(O1, V1, keccak256("changed"), newPrice, true);
        assertEq(c.getTicket(id).amount, P1);
        assertEq(c.getTicket(id).offerBlobId, BLOB1);
    }

    function testFuzz_TicketsOfPageMatchesSlice(uint8 count, uint256 offset, uint256 limit) public {
        count = uint8(bound(count, 0, 12));
        for (uint256 i; i < count; ++i) {
            _buy(alice, O1);
        }
        uint256[] memory page = c.ticketsOfPage(alice, offset, limit);

        uint256 expectedLen = 0;
        if (offset < count) {
            uint256 remaining = uint256(count) - offset;
            expectedLen = limit < remaining ? limit : remaining;
        }
        assertEq(page.length, expectedLen);
        for (uint256 i; i < page.length; ++i) {
            assertEq(page[i], offset + i + 1); // alice's tickets are 1..count in order
        }
    }

    function testFuzz_WithdrawPaysExactlyVenueBalance(uint8 n) public {
        n = uint8(bound(n, 1, 10));
        for (uint256 i; i < n; ++i) {
            _buy(alice, O2);
        }
        uint256 expected = uint256(n) * P2;
        uint256 before = op2.balance;
        vm.prank(op2);
        c.withdraw(V2);
        assertEq(op2.balance, before + expected);
        assertEq(c.getVenue(V2).balance, 0);
        assertEq(address(c).balance, 0 + 0);
    }

    // ---------------------------------------------------------------- invariants
    function _sumVenueBalances() internal view returns (uint256 sum) {
        for (uint256 v = 1; v <= 3; ++v) {
            sum += c.getVenue(v).balance;
        }
    }

    /// PROPERTY: contract ETH balance == sum of venue balances.
    function invariant_ContractBalanceEqualsSumOfVenueBalances() public view {
        assertEq(address(c).balance, _sumVenueBalances());
    }

    /// PROPERTY: contract balance == everything paid in minus everything withdrawn.
    function invariant_BalanceEqualsPaidInMinusPaidOut() public view {
        assertEq(address(c).balance, handler.ghostIn() - handler.ghostOut());
    }

    /// PROPERTY: ticket IDs are dense; lastTicketId counts all successful purchases.
    function invariant_LastTicketIdEqualsPurchases() public view {
        assertEq(c.lastTicketId(), handler.purchases() + 0);
    }
}
