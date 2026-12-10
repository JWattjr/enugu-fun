// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {EnuguFun} from "../EnuguFun.sol";

/// @dev Operator contract whose receive() tries to re-enter EnuguFun.
contract ReentrantOperator {
    enum Mode { Off, ReenterWithdrawSwallow, ReenterWithdrawBubble, ReenterPurchaseSwallow }

    EnuguFun public target;
    uint256 public venueId;
    uint256 public offerId;
    Mode public mode;

    uint256 public receiveCount;
    bool public innerWithdrawOk;
    bytes public innerWithdrawErr;
    bool public innerPurchaseOk;
    bytes public innerPurchaseErr;

    function configure(EnuguFun target_, uint256 venueId_, uint256 offerId_, Mode mode_) external {
        target = target_;
        venueId = venueId_;
        offerId = offerId_;
        mode = mode_;
    }

    function callSetOffer(uint256 offerId_, bytes32 blob, uint256 price, bool active) external {
        target.setOffer(offerId_, venueId, blob, price, active);
    }

    function callWithdraw() external {
        target.withdraw(venueId);
    }

    receive() external payable {
        receiveCount++;
        if (mode == Mode.ReenterWithdrawSwallow || mode == Mode.ReenterWithdrawBubble) {
            (bool ok, bytes memory err) = address(target).call(abi.encodeCall(target.withdraw, (venueId)));
            innerWithdrawOk = ok;
            innerWithdrawErr = err;
            if (!ok && mode == Mode.ReenterWithdrawBubble) {
                assembly {
                    revert(add(err, 0x20), mload(err))
                }
            }
        } else if (mode == Mode.ReenterPurchaseSwallow) {
            (bool ok, bytes memory err) =
                address(target).call{value: msg.value}(abi.encodeCall(target.purchase, (offerId)));
            innerPurchaseOk = ok;
            innerPurchaseErr = err;
        }
    }
}

/// @dev Operator contract that rejects all incoming ETH.
contract RejectingOperator {
    receive() external payable {
        revert("no ETH");
    }
}

/// @dev Bounded action surface for the invariant fuzzer.
contract EnuguFunHandler is Test {
    EnuguFun public c;
    address[] internal _ops; // _ops[i] operates venue i+1
    address[] internal _buyers;
    uint256[] internal _offerIds;

    uint256 public ghostIn;
    uint256 public ghostOut;
    uint256 public purchases;
    uint256 public withdrawals;

    constructor(EnuguFun c_, address[] memory ops_, address[] memory buyers_, uint256[] memory offerIds_) {
        c = c_;
        _ops = ops_;
        _buyers = buyers_;
        _offerIds = offerIds_;
    }

    function purchase(uint256 offerSeed, uint256 buyerSeed) external {
        uint256 offerId = _offerIds[offerSeed % _offerIds.length];
        address buyer = _buyers[buyerSeed % _buyers.length];
        uint256 price = c.getOffer(offerId).price;
        vm.deal(buyer, price);
        vm.prank(buyer);
        c.purchase{value: price}(offerId);
        ghostIn += price;
        purchases++;
    }

    function withdraw(uint256 venueSeed) external {
        uint256 venueId = (venueSeed % _ops.length) + 1;
        uint256 bal = c.getVenue(venueId).balance;
        if (bal == 0) return;
        vm.prank(_ops[venueId - 1]);
        c.withdraw(venueId);
        ghostOut += bal;
        withdrawals++;
    }

    function reprice(uint256 offerSeed, uint256 newPrice) external {
        uint256 offerId = _offerIds[offerSeed % _offerIds.length];
        EnuguFun.Offer memory o = c.getOffer(offerId);
        newPrice = bound(newPrice, 1, 10 ether);
        vm.prank(_ops[o.venueId - 1]);
        c.setOffer(offerId, o.venueId, o.offerBlobId, newPrice, true);
    }
}
