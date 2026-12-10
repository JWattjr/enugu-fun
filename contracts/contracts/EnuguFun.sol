// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title EnuguFun
/// @notice Native-token venue offers, ticket purchases, receipts, and reviews.
/// @dev On Arc, amounts are native USDC units with 18 decimals, not ERC-20 units.
///      Tickets are nontransferable. Plain native-token transfers are not accepted.
contract EnuguFun {
    struct Venue {
        address operator;
        bytes32 manifestBlobId;
        uint256 balance;
    }

    struct Offer {
        uint256 venueId;
        bytes32 offerBlobId;
        uint256 price;
        bool active;
    }

    enum Status { None, Paid, Redeemed }

    struct Ticket {
        address owner;
        uint256 offerId;
        uint256 venueId;
        bytes32 offerBlobId;
        uint256 amount;
        Status status;
        bytes32 receiptBlobId;
        bytes32 receiptHash;
        bytes32 reviewBlobId;
        bytes32 reviewHash;
    }

    error Unauthorized();
    error ZeroAddress();
    error InvalidVenueId();
    error VenueAlreadyExists(uint256 venueId);
    error UnknownVenue(uint256 venueId);
    error InvalidOfferId();
    error UnknownOffer(uint256 offerId);
    error OfferVenueMismatch(uint256 offerId, uint256 existingVenueId, uint256 requestedVenueId);
    error InvalidPrice();
    error InactiveOffer(uint256 offerId);
    error IncorrectPayment(uint256 expected, uint256 actual);
    error UnknownTicket(uint256 ticketId);
    error ReceiptAlreadyIssued(uint256 ticketId);
    error ZeroReceiptBlobId();
    error InvalidTicketStatus(uint256 ticketId, Status actual);
    error ReviewAlreadyAttached(uint256 ticketId);
    error ZeroReviewBlobId();
    error ZeroBalance(uint256 venueId);
    error TransferFailed(uint256 venueId, address operator, uint256 amount);
    error ReentrantCall();

    event AdminTransferred(address indexed previousAdmin, address indexed newAdmin);
    event VenueAdded(uint256 indexed venueId, address indexed operator);
    event ManifestSet(uint256 indexed venueId, bytes32 manifestBlobId);
    event OfferSet(uint256 indexed offerId, uint256 indexed venueId, bytes32 offerBlobId, uint256 price, bool active);
    event TicketPurchased(uint256 indexed ticketId, address indexed buyer, uint256 indexed offerId, uint256 venueId, uint256 amount, bytes32 offerBlobId);
    event ReceiptIssued(uint256 indexed ticketId, bytes32 receiptBlobId, bytes32 receiptHash);
    event TicketRedeemed(uint256 indexed ticketId);
    event ReviewAttached(uint256 indexed ticketId, bytes32 reviewBlobId, bytes32 reviewHash);
    event Withdrawn(uint256 indexed venueId, address indexed operator, uint256 amount);

    /// @notice Account authorized to manage venue registration and admin succession.
    address public admin;

    /// @notice Most recently allocated ticket ID; zero before the first purchase.
    uint256 public lastTicketId;

    mapping(uint256 => Venue) private _venues;
    mapping(uint256 => Offer) private _offers;
    mapping(uint256 => Ticket) private _tickets;
    mapping(address => uint256[]) private _ownerTickets;
    bool private _entered;

    modifier onlyAdmin() {
        if (msg.sender != admin) revert Unauthorized();
        _;
    }

    modifier onlyOperator(uint256 venueId) {
        address operator = _venues[venueId].operator;
        if (operator == address(0)) revert UnknownVenue(venueId);
        if (msg.sender != operator) revert Unauthorized();
        _;
    }

    modifier nonReentrant() {
        if (_entered) revert ReentrantCall();
        _entered = true;
        _;
        _entered = false;
    }

    /// @notice Sets the deploying account as the initial admin.
    constructor() {
        admin = msg.sender;
    }

    /// @notice Transfers administrative authority to a nonzero address.
    /// @param newAdmin Account receiving administrative authority.
    function transferAdmin(address newAdmin) external onlyAdmin {
        if (newAdmin == address(0)) revert ZeroAddress();
        address previousAdmin = admin;
        admin = newAdmin;
        emit AdminTransferred(previousAdmin, newAdmin);
    }

    /// @notice Registers a new venue with its permanent operator.
    /// @param venueId Nonzero, unused venue identifier.
    /// @param operator Nonzero account authorized to operate this venue.
    function addVenue(uint256 venueId, address operator) external onlyAdmin {
        if (venueId == 0) revert InvalidVenueId();
        if (operator == address(0)) revert ZeroAddress();
        if (_venues[venueId].operator != address(0)) revert VenueAlreadyExists(venueId);
        _venues[venueId].operator = operator;
        emit VenueAdded(venueId, operator);
    }

    /// @notice Sets the manifest reference for the caller's venue.
    function setManifest(uint256 venueId, bytes32 manifestBlobId) external onlyOperator(venueId) {
        _venues[venueId].manifestBlobId = manifestBlobId;
        emit ManifestSet(venueId, manifestBlobId);
    }

    /// @notice Creates or updates an offer without changing its venue association.
    /// @param price Exact native-token payment required, in 18-decimal units.
    function setOffer(
        uint256 offerId,
        uint256 venueId,
        bytes32 offerBlobId,
        uint256 price,
        bool active
    ) external onlyOperator(venueId) {
        if (offerId == 0) revert InvalidOfferId();
        if (price == 0) revert InvalidPrice();
        Offer storage offer = _offers[offerId];
        if (offer.venueId != 0 && offer.venueId != venueId) revert OfferVenueMismatch(offerId, offer.venueId, venueId);
        offer.venueId = venueId;
        offer.offerBlobId = offerBlobId;
        offer.price = price;
        offer.active = active;
        emit OfferSet(offerId, venueId, offerBlobId, price, active);
    }

    /// @notice Buys one ticket with exactly the active offer's native-token price.
    /// @dev Snapshots the offer reference and paid amount; credits the venue immediately.
    /// @return ticketId Newly allocated ticket ID, beginning at one.
    function purchase(uint256 offerId) external payable returns (uint256 ticketId) {
        Offer storage offer = _offers[offerId];
        if (offer.venueId == 0) revert UnknownOffer(offerId);
        if (!offer.active) revert InactiveOffer(offerId);
        if (msg.value != offer.price) revert IncorrectPayment(offer.price, msg.value);

        ticketId = ++lastTicketId;
        Ticket storage ticket = _tickets[ticketId];
        ticket.owner = msg.sender;
        ticket.offerId = offerId;
        ticket.venueId = offer.venueId;
        ticket.offerBlobId = offer.offerBlobId;
        ticket.amount = msg.value;
        ticket.status = Status.Paid;
        _venues[offer.venueId].balance += msg.value;
        _ownerTickets[msg.sender].push(ticketId);

        emit TicketPurchased(ticketId, msg.sender, offerId, offer.venueId, msg.value, offer.offerBlobId);
    }

    /// @notice Attaches a receipt once, by the ticket venue's operator.
    /// @dev Receipt issuance is independent of redemption; a zero hash is permitted.
    function issueReceipt(uint256 ticketId, bytes32 receiptBlobId, bytes32 receiptHash) external {
        Ticket storage ticket = _existingTicket(ticketId);
        if (msg.sender != _venues[ticket.venueId].operator) revert Unauthorized();
        if (ticket.receiptBlobId != bytes32(0)) revert ReceiptAlreadyIssued(ticketId);
        if (receiptBlobId == bytes32(0)) revert ZeroReceiptBlobId();
        ticket.receiptBlobId = receiptBlobId;
        ticket.receiptHash = receiptHash;
        emit ReceiptIssued(ticketId, receiptBlobId, receiptHash);
    }

    /// @notice Redeems a paid ticket once, by its venue's operator.
    function redeem(uint256 ticketId) external {
        Ticket storage ticket = _existingTicket(ticketId);
        if (msg.sender != _venues[ticket.venueId].operator) revert Unauthorized();
        if (ticket.status != Status.Paid) revert InvalidTicketStatus(ticketId, ticket.status);
        ticket.status = Status.Redeemed;
        emit TicketRedeemed(ticketId);
    }

    /// @notice Attaches one review to a redeemed ticket, by its owner.
    /// @dev A zero review hash is permitted, but its blob reference must be nonzero.
    function attachReview(uint256 ticketId, bytes32 reviewBlobId, bytes32 reviewHash) external {
        Ticket storage ticket = _existingTicket(ticketId);
        if (msg.sender != ticket.owner) revert Unauthorized();
        if (ticket.status != Status.Redeemed) revert InvalidTicketStatus(ticketId, ticket.status);
        if (ticket.reviewBlobId != bytes32(0)) revert ReviewAlreadyAttached(ticketId);
        if (reviewBlobId == bytes32(0)) revert ZeroReviewBlobId();
        ticket.reviewBlobId = reviewBlobId;
        ticket.reviewHash = reviewHash;
        emit ReviewAttached(ticketId, reviewBlobId, reviewHash);
    }

    /// @notice Withdraws the venue's entire credited native balance to its operator.
    /// @dev Clears the balance before calling the operator; failures revert all changes.
    function withdraw(uint256 venueId) external nonReentrant onlyOperator(venueId) {
        Venue storage venue = _venues[venueId];
        uint256 amount = venue.balance;
        if (amount == 0) revert ZeroBalance(venueId);
        address operator = venue.operator;
        venue.balance = 0;
        // Emitted before the external call so event order matches state order; a failed transfer reverts it.
        emit Withdrawn(venueId, operator, amount);
        (bool success, ) = payable(operator).call{value: amount}("");
        if (!success) revert TransferFailed(venueId, operator, amount);
    }

    /// @notice Returns a venue, or an all-zero struct for an unknown ID.
    function getVenue(uint256 venueId) external view returns (Venue memory) {
        return _venues[venueId];
    }

    /// @notice Returns an offer, or an all-zero struct for an unknown ID.
    function getOffer(uint256 offerId) external view returns (Offer memory) {
        return _offers[offerId];
    }

    /// @notice Returns a ticket, or an all-zero struct for an unknown ID.
    function getTicket(uint256 ticketId) external view returns (Ticket memory) {
        return _tickets[ticketId];
    }

    /// @notice Returns every ticket ID purchased by the given owner, in purchase order.
    function ticketsOf(address owner) external view returns (uint256[] memory) {
        return _ownerTickets[owner];
    }

    /// @notice Returns how many tickets the given owner has purchased.
    function ticketCountOf(address owner) external view returns (uint256) {
        return _ownerTickets[owner].length;
    }

    /// @notice Returns a bounded page of the owner's ticket IDs, for owners with long histories.
    /// @param offset Index of the first ticket ID to return.
    /// @param limit Maximum number of ticket IDs to return.
    function ticketsOfPage(address owner, uint256 offset, uint256 limit) external view returns (uint256[] memory page) {
        uint256[] storage all = _ownerTickets[owner];
        uint256 total = all.length;
        if (offset >= total) return new uint256[](0);
        uint256 remaining = total - offset;
        if (limit > remaining) limit = remaining;
        uint256 end = offset + limit;
        page = new uint256[](end - offset);
        for (uint256 i = offset; i < end; ++i) {
            page[i - offset] = all[i];
        }
    }

    /// @dev Returns an existing ticket's storage reference, rejecting unallocated IDs.
    function _existingTicket(uint256 ticketId) private view returns (Ticket storage ticket) {
        ticket = _tickets[ticketId];
        if (ticket.status == Status.None) revert UnknownTicket(ticketId);
    }
}
