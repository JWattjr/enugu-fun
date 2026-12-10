Max preset. Write, test, audit and deploy to Arc Testnet one Solidity contract: EnuguFun.

## What it's for
Enugu.fun lets tourists book activities at a venue (resort, hotel, hangout spot) and pay in USDC on Arc. Public venue data (map manifest, offers, receipts, reviews) is stored as JSON on Walrus; the contract stores 32-byte Walrus blob IDs as bytes32 and holds payments, tickets and pointers. One contract serves many venues.

## Arc rules
- USDC is the native gas token. msg.value and native balances use 18 decimals. Price everything in native 18-decimal units; never use the 6-decimal ERC-20 interface at 0x3600000000000000000000000000000000000000.
- Use maxFeePerGas >= 20 gwei for every transaction you send.

## Contract: contracts/EnuguFun.sol
Solidity 0.8.x, no upgradeability, no external dependencies (a small custom nonReentrant modifier is fine), custom errors.

Admin
- The deployer is admin (public `admin`).
- transferAdmin(address newAdmin): admin only, reject the zero address. (Needed so we can hand admin to our own key after you deploy.)

Venues: struct Venue { address operator; bytes32 manifestBlobId; uint256 balance; }
- addVenue(uint256 venueId, address operator): admin only; reject venueId 0, the zero address and duplicates.
- setManifest(uint256 venueId, bytes32 manifestBlobId): only that venue's operator.

Offers: struct Offer { uint256 venueId; bytes32 offerBlobId; uint256 price; bool active; }
- setOffer(uint256 offerId, uint256 venueId, bytes32 offerBlobId, uint256 price, bool active): only the operator of venueId; creates or updates. Reject offerId 0, an unknown venue and price 0. If the offer already exists it must stay on the same venue (an operator can never take over another venue's offer).

Tickets: enum Status { None, Paid, Redeemed }
struct Ticket { address owner; uint256 offerId; uint256 venueId; bytes32 offerBlobId; uint256 amount; Status status; bytes32 receiptBlobId; bytes32 receiptHash; bytes32 reviewBlobId; bytes32 reviewHash; }
- purchase(uint256 offerId) payable returns (uint256 ticketId): offer must exist and be active; msg.value must equal price exactly. Ticket IDs start at 1. Snapshot offerBlobId and amount into the ticket, status Paid, credit the venue's withdrawable balance, record the ticket under msg.sender for ticketsOf.
- issueReceipt(uint256 ticketId, bytes32 receiptBlobId, bytes32 receiptHash): only the operator of the ticket's venue; ticket must exist; once per ticket; reject a zero receiptBlobId.
- redeem(uint256 ticketId): only the operator of the ticket's venue; Paid -> Redeemed, once.
- attachReview(uint256 ticketId, bytes32 reviewBlobId, bytes32 reviewHash): only the ticket owner; only after redeem; once; reject a zero reviewBlobId.

Money
- withdraw(uint256 venueId): only that venue's operator; pull payment of the whole balance to the operator. Zero the balance before the external call, revert if the balance is zero or the transfer fails, nonReentrant.
- No receive() or fallback(): plain transfers must revert.

Views
- getVenue(uint256) returns (Venue), getOffer(uint256) returns (Offer), getTicket(uint256) returns (Ticket), ticketsOf(address) returns (uint256[]), and a public counter for the last ticket ID.

Events (one for every state change)
- AdminTransferred(address indexed previousAdmin, address indexed newAdmin)
- VenueAdded(uint256 indexed venueId, address indexed operator)
- ManifestSet(uint256 indexed venueId, bytes32 manifestBlobId)
- OfferSet(uint256 indexed offerId, uint256 indexed venueId, bytes32 offerBlobId, uint256 price, bool active)
- TicketPurchased(uint256 indexed ticketId, address indexed buyer, uint256 indexed offerId, uint256 venueId, uint256 amount, bytes32 offerBlobId)
- ReceiptIssued(uint256 indexed ticketId, bytes32 receiptBlobId, bytes32 receiptHash)
- TicketRedeemed(uint256 indexed ticketId)
- ReviewAttached(uint256 indexed ticketId, bytes32 reviewBlobId, bytes32 reviewHash)
- Withdrawn(uint256 indexed venueId, address indexed operator, uint256 amount)

## Tests (Foundry)
A test for every rule above: each happy path with its event (vm.expectEmit) and each revert, including: non-admin addVenue and transferAdmin, zero operator, duplicate venue, non-operator setManifest/setOffer, offer takeover by another venue's operator, zero price, purchase of an unknown or inactive offer, msg.value one wei too low and one wei too high, issueReceipt by a stranger / twice / for an unknown ticket, redeem by a stranger / twice, attachReview before redeem / by a stranger / twice, withdraw by a stranger / with zero balance / reentrancy attempt by a malicious operator contract, plain transfer rejected, balances after several purchases and a withdraw, ticketsOf for two buyers. Run them and give me the full forge test summary.

## Deploy
1. A Foundry deploy script that reads the deployer key from the environment and works unchanged on Arc mainnet (chain 5042, https://rpc.mainnet.arc.io) as well as testnet.
2. Deploy to Arc Testnet (chain 5042002).
3. Right after, call transferAdmin(0xEA8B6d8e673237ee6544f55867EEc31B8079D455) and confirm admin() returns that address.
4. Verify the source on the explorer if you can.
5. Write abi/EnuguFun.json as {"abi": [...], "bytecode": "0x..."} from the exact build you deployed (creation bytecode), so we can redeploy the identical build to mainnet from our own TypeScript script.

## Report
Contract address, deploy tx hash, transferAdmin tx hash, compiler version and settings (optimizer, runs, evmVersion), the test summary, and the audit findings with what you changed.
