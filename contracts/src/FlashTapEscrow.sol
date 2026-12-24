// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title FlashTap escrow invoices
/// @notice A freelancer writes the terms on-chain; anyone else funds the invoice and becomes its
///         client. The money leaves only to the deal's client or freelancer: by release, claim
///         or refund.
/// @dev Based on HeldbyEscrow v2 (github.com/anshxft/heldby, MIT). The owner can change the
///      arbiter but can never move funds. Everything the app shows is readable from state
///      (getDeal / dealsOf), so no log scanning is needed.
contract FlashTapEscrow is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        Open,
        Funded,
        Submitted,
        Disputed,
        Released,
        Refunded,
        Split,
        Cancelled
    }

    struct Deal {
        address freelancer;
        address client; // zero until funded
        uint96 amount; // USDC, 6 decimals
        uint40 dueDate; // unix seconds; last moment to fund or submit
        uint40 submittedAt; // starts the client's review window
        uint40 disputedAt;
        uint16 freelancerBps; // the freelancer's share once split
        Status status;
    }

    /// @dev Human-readable parts of a deal, kept apart from the fixed-size Deal.
    struct Notes {
        string terms; // the brief the work is judged against
        string work; // link or text handed in by the freelancer
        string reason; // why the deal was disputed
        string verdict; // the arbiter's explanation
    }

    uint16 public constant BPS = 10_000;
    /// @notice After a submission the client has this long to release before the freelancer may claim.
    uint256 public constant REVIEW_WINDOW = 3 days;
    uint256 public constant ARBITER_WINDOW = 14 days;
    uint256 public constant MAX_TERMS = 280;
    uint256 public constant MAX_TEXT = 500;
    uint256 public constant MAX_DUE = 365 days;

    // forge-lint: disable-next-line(screaming-snake-case-immutable)
    IERC20 public immutable usdc;
    address public arbiter;

    uint256 public dealCount;
    mapping(uint256 => Deal) internal deals;
    mapping(uint256 => Notes) internal notes;
    mapping(address => uint256[]) internal dealIds;
    /// @dev A side's proposed freelancer share, stored as bps + 1 (0 = none).
    mapping(uint256 => mapping(address => uint16)) internal proposalOf;

    event InvoiceCreated(uint256 indexed id, address indexed freelancer, uint256 amount, uint256 dueDate, string terms);
    event Cancelled(uint256 indexed id);
    event Funded(uint256 indexed id, address indexed client, uint256 amount);
    event WorkSubmitted(uint256 indexed id, string work);
    event Released(uint256 indexed id, uint256 amount, bool claimed);
    event Refunded(uint256 indexed id, uint256 amount);

    error InvalidParams();
    error NotAllowed();
    error WrongStatus();
    error TooEarly();
    error TooLate();

    constructor(IERC20 usdc_, address arbiter_, address owner_) Ownable(_nonZero(owner_)) {
        if (address(usdc_) == address(0) || arbiter_ == address(0)) revert InvalidParams();
        usdc = usdc_;
        arbiter = arbiter_;
    }

    /// @dev Runs before Ownable's constructor so a zero owner reverts InvalidParams like the rest.
    function _nonZero(address a) private pure returns (address) {
        if (a == address(0)) revert InvalidParams();
        return a;
    }

    // ---------------------------------------------------------------- reads

    /// @notice Everything about one deal in a single call. Proposals are stored values: bps + 1, 0 = none.
    function getDeal(uint256 id)
        external
        view
        returns (Deal memory deal, Notes memory note, uint16 clientProposal, uint16 freelancerProposal)
    {
        deal = deals[id];
        note = notes[id];
        clientProposal = proposalOf[id][deal.client];
        freelancerProposal = proposalOf[id][deal.freelancer];
    }

    /// @notice Ids where `account` is the freelancer (added at create) or the client (added at fund), oldest first.
    function dealsOf(address account) external view returns (uint256[] memory) {
        return dealIds[account];
    }

    // ---------------------------------------------------------------- writes

    /// @notice Write an invoice; the caller is its freelancer. No money moves until someone funds it.
    function createInvoice(uint96 amount, uint40 dueDate, string calldata terms) external returns (uint256 id) {
        if (
            amount == 0 || dueDate <= block.timestamp || dueDate > block.timestamp + MAX_DUE || bytes(terms).length == 0
                || bytes(terms).length > MAX_TERMS
        ) revert InvalidParams();
        id = ++dealCount;
        Deal storage d = deals[id];
        d.freelancer = msg.sender;
        d.amount = amount;
        d.dueDate = dueDate;
        d.status = Status.Open;
        notes[id].terms = terms;
        dealIds[msg.sender].push(id);
        emit InvoiceCreated(id, msg.sender, amount, dueDate, terms);
    }

    /// @notice Freelancer withdraws an invoice nobody has funded.
    function cancel(uint256 id) external {
        Deal storage d = deals[id];
        if (d.status != Status.Open) revert WrongStatus();
        if (msg.sender != d.freelancer) revert NotAllowed();
        d.status = Status.Cancelled;
        emit Cancelled(id);
    }

    /// @notice Lock exactly `amount` USDC; the caller becomes the client. Approve this contract first.
    function fund(uint256 id) external nonReentrant {
        Deal storage d = deals[id];
        if (d.status != Status.Open) revert WrongStatus();
        if (msg.sender == d.freelancer) revert NotAllowed();
        if (block.timestamp > d.dueDate) revert TooLate();
        d.client = msg.sender;
        d.status = Status.Funded;
        dealIds[msg.sender].push(id);
        uint256 amount = d.amount;
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit Funded(id, msg.sender, amount);
    }

    /// @notice Freelancer hands in the work (a link or text); starts the review window.
    function submitWork(uint256 id, string calldata work) external {
        Deal storage d = deals[id];
        if (d.status != Status.Funded) revert WrongStatus();
        if (msg.sender != d.freelancer) revert NotAllowed();
        // late work can't block the client's refund
        if (block.timestamp > d.dueDate) revert TooLate();
        if (bytes(work).length == 0 || bytes(work).length > MAX_TEXT) revert InvalidParams();
        d.status = Status.Submitted;
        d.submittedAt = uint40(block.timestamp);
        notes[id].work = work;
        emit WorkSubmitted(id, work);
    }

    /// @notice Client is happy: pay the freelancer in full.
    function release(uint256 id) external nonReentrant {
        Deal storage d = deals[id];
        Status s = d.status;
        if (s != Status.Funded && s != Status.Submitted && s != Status.Disputed) revert WrongStatus();
        if (msg.sender != d.client) revert NotAllowed();
        _payFreelancer(id, d, false);
    }

    /// @notice The client left submitted work unreviewed for REVIEW_WINDOW: the freelancer takes the full amount.
    function claim(uint256 id) external nonReentrant {
        Deal storage d = deals[id];
        if (d.status != Status.Submitted) revert WrongStatus();
        if (msg.sender != d.freelancer) revert NotAllowed();
        if (block.timestamp < uint256(d.submittedAt) + REVIEW_WINDOW) revert TooEarly();
        _payFreelancer(id, d, true);
    }

    /// @notice Return the money to the client: by the freelancer while the deal is unsettled, or by
    ///         anyone once a funded deal is past its due date with no work submitted.
    function refund(uint256 id) external nonReentrant {
        Deal storage d = deals[id];
        Status s = d.status;
        if (s != Status.Funded && s != Status.Submitted && s != Status.Disputed) revert WrongStatus();
        if (msg.sender != d.freelancer) {
            if (s != Status.Funded) revert NotAllowed();
            if (block.timestamp <= d.dueDate) revert TooEarly();
        }
        d.status = Status.Refunded;
        uint256 amount = d.amount;
        usdc.safeTransfer(d.client, amount);
        emit Refunded(id, amount);
    }

    function _payFreelancer(uint256 id, Deal storage d, bool claimed) private {
        d.status = Status.Released;
        uint256 amount = d.amount;
        usdc.safeTransfer(d.freelancer, amount);
        emit Released(id, amount, claimed);
    }
}
