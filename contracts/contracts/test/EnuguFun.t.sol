// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {EnuguFun} from "../EnuguFun.sol";
import {EnuguFunTestBase} from "./EnuguFun.Base.t.sol";

/// @dev Admin, venue registration, manifest and offer management.
contract EnuguFunTest is EnuguFunTestBase {
    // ---------------------------------------------------------------- deployment
    function test_Deploy_AdminIsDeployerAndNoTickets() public view {
        assertEq(c.admin(), admin);
        assertEq(c.lastTicketId(), 0);
    }

    // ---------------------------------------------------------------- transferAdmin
    function test_TransferAdmin_EmitsAndUpdates() public {
        vm.expectEmit(true, true, false, true, address(c));
        emit EnuguFun.AdminTransferred(admin, alice);
        vm.prank(admin);
        c.transferAdmin(alice);
        assertEq(c.admin(), alice);
    }

    function test_TransferAdmin_OldAdminLosesRights_NewAdminGainsThem() public {
        vm.prank(admin);
        c.transferAdmin(alice);

        vm.startPrank(admin);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.transferAdmin(bob);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.addVenue(3, op1);
        vm.stopPrank();

        vm.prank(alice);
        c.addVenue(3, op1);
        assertEq(c.getVenue(3).operator, op1);

        vm.prank(alice);
        c.transferAdmin(bob);
        assertEq(c.admin(), bob);
    }

    function test_RevertWhen_NonAdminTransferAdmin() public {
        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.transferAdmin(stranger);
        assertEq(c.admin(), admin);
    }

    function test_RevertWhen_TransferAdminToZeroAddress() public {
        vm.prank(admin);
        vm.expectRevert(EnuguFun.ZeroAddress.selector);
        c.transferAdmin(address(0));
        assertEq(c.admin(), admin);
    }

    // ---------------------------------------------------------------- addVenue
    function test_AddVenue_EmitsAndStoresOperator() public {
        address op3 = makeAddr("op3");
        vm.expectEmit(true, true, false, true, address(c));
        emit EnuguFun.VenueAdded(3, op3);
        vm.prank(admin);
        c.addVenue(3, op3);

        EnuguFun.Venue memory v = c.getVenue(3);
        assertEq(v.operator, op3);
        assertEq(v.manifestBlobId, bytes32(0));
        assertEq(v.balance, 0);
    }

    function test_RevertWhen_NonAdminAddVenue() public {
        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.addVenue(3, op1);
    }

    function test_RevertWhen_OperatorAddsVenue() public {
        vm.prank(op1);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.addVenue(3, op1);
    }

    function test_RevertWhen_AddVenueIdZero() public {
        vm.prank(admin);
        vm.expectRevert(EnuguFun.InvalidVenueId.selector);
        c.addVenue(0, op1);
    }

    function test_RevertWhen_AddVenueZeroOperator() public {
        vm.prank(admin);
        vm.expectRevert(EnuguFun.ZeroAddress.selector);
        c.addVenue(3, address(0));
    }

    function test_RevertWhen_AddVenueDuplicate() public {
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.VenueAlreadyExists.selector, V1));
        c.addVenue(V1, op2);
        assertEq(c.getVenue(V1).operator, op1);
    }

    // ---------------------------------------------------------------- setManifest
    function test_SetManifest_EmitsAndStores() public {
        vm.expectEmit(true, false, false, true, address(c));
        emit EnuguFun.ManifestSet(V1, MANIFEST1);
        vm.prank(op1);
        c.setManifest(V1, MANIFEST1);
        assertEq(c.getVenue(V1).manifestBlobId, MANIFEST1);
    }

    function test_RevertWhen_NonOperatorSetManifest() public {
        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.setManifest(V1, MANIFEST1);

        // another venue's operator and the admin are not operators of V1
        vm.prank(op2);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.setManifest(V1, MANIFEST1);
        vm.prank(admin);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.setManifest(V1, MANIFEST1);
    }

    function test_RevertWhen_SetManifestUnknownVenue() public {
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownVenue.selector, 99));
        c.setManifest(99, MANIFEST1);
    }

    // ---------------------------------------------------------------- setOffer
    function test_SetOffer_CreateEmitsAndStores() public {
        bytes32 blob = keccak256("new");
        vm.expectEmit(true, true, false, true, address(c));
        emit EnuguFun.OfferSet(30, V1, blob, 3 ether, true);
        vm.prank(op1);
        c.setOffer(30, V1, blob, 3 ether, true);

        EnuguFun.Offer memory o = c.getOffer(30);
        assertEq(o.venueId, V1);
        assertEq(o.offerBlobId, blob);
        assertEq(o.price, 3 ether);
        assertTrue(o.active);
    }

    function test_SetOffer_SameOperatorUpdateKeepsVenue() public {
        bytes32 blob = keccak256("updated");
        vm.expectEmit(true, true, false, true, address(c));
        emit EnuguFun.OfferSet(O1, V1, blob, 7 ether, false);
        vm.prank(op1);
        c.setOffer(O1, V1, blob, 7 ether, false);

        EnuguFun.Offer memory o = c.getOffer(O1);
        assertEq(o.venueId, V1);
        assertEq(o.offerBlobId, blob);
        assertEq(o.price, 7 ether);
        assertFalse(o.active);
    }

    function test_RevertWhen_NonOperatorSetOffer() public {
        vm.prank(stranger);
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.setOffer(30, V1, BLOB1, 1, true);

        vm.prank(op2); // operator of a different venue
        vm.expectRevert(EnuguFun.Unauthorized.selector);
        c.setOffer(30, V1, BLOB1, 1, true);
    }

    function test_RevertWhen_SetOfferUnknownVenue() public {
        vm.prank(op1);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.UnknownVenue.selector, 99));
        c.setOffer(30, 99, BLOB1, 1, true);
    }

    function test_RevertWhen_SetOfferIdZero() public {
        vm.prank(op1);
        vm.expectRevert(EnuguFun.InvalidOfferId.selector);
        c.setOffer(0, V1, BLOB1, 1, true);
    }

    function test_RevertWhen_SetOfferZeroPrice() public {
        vm.prank(op1);
        vm.expectRevert(EnuguFun.InvalidPrice.selector);
        c.setOffer(30, V1, BLOB1, 0, true);
    }

    function test_RevertWhen_OfferTakeoverByOtherVenueOperator() public {
        vm.prank(op2);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.OfferVenueMismatch.selector, O1, V1, V2));
        c.setOffer(O1, V2, keccak256("evil"), 1, true);

        // the offer is untouched
        EnuguFun.Offer memory o = c.getOffer(O1);
        assertEq(o.venueId, V1);
        assertEq(o.offerBlobId, BLOB1);
        assertEq(o.price, P1);
        assertTrue(o.active);
    }

    function test_RevertWhen_OfferTakeoverOnInactiveOfferToo() public {
        vm.prank(op2);
        vm.expectRevert(abi.encodeWithSelector(EnuguFun.OfferVenueMismatch.selector, O1_OFF, V1, V2));
        c.setOffer(O1_OFF, V2, BLOB2, 1, true);
    }
}
