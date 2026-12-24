// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {FlashTapEscrow} from "../src/FlashTapEscrow.sol";
import {MockUSDC} from "./FlashTapEscrow.t.sol";

/// Drives the escrow through random lifecycles across 3 clients and 3 freelancers. Each action
/// picks a deal in the status it needs and returns early when its other preconditions don't hold,
/// so every call that reaches the escrow should succeed: an unexpected revert fails the run
/// (fail_on_revert). The actions that end a deal early (release, claim, refund, resolve) go ahead
/// only one time in four, so disputes live long enough to reach proposals and the 50/50 fallback.
contract EscrowHandler is Test {
    FlashTapEscrow public escrow;
    MockUSDC public usdc;
    address public owner;

    address[3] public clients;
    address[3] public freelancers;
    address[2] public strangers;
    address[2] public arbiters; // the escrow's arbiter is always one of these

    uint256 constant FUND = 1e15; // more than any client can spend
    uint256 constant UNSETTLED = 2 ** uint256(FlashTapEscrow.Status.Funded)
        | 2 ** uint256(FlashTapEscrow.Status.Submitted) | 2 ** uint256(FlashTapEscrow.Status.Disputed);

    constructor(FlashTapEscrow escrow_, MockUSDC usdc_, address owner_, address[2] memory arbiters_) {
        escrow = escrow_;
        usdc = usdc_;
        owner = owner_;
        arbiters = arbiters_;
        for (uint256 i; i < 3; i++) {
            clients[i] = makeAddr(string.concat("client", vm.toString(i)));
            freelancers[i] = makeAddr(string.concat("freelancer", vm.toString(i)));
            usdc.mint(clients[i], FUND);
            vm.prank(clients[i]);
            usdc.approve(address(escrow), type(uint256).max);
        }
        for (uint256 i; i < 2; i++) {
            strangers[i] = makeAddr(string.concat("stranger", vm.toString(i)));
        }
    }

    // ---------------------------------------------------------------- helpers

    function _bit(FlashTapEscrow.Status s) internal pure returns (uint256) {
        return 2 ** uint256(s);
    }

    /// The first deal at or after a random start (wrapping round) whose status is in `statuses`, a bit mask.
    function _find(uint256 seed, uint256 statuses)
        internal
        view
        returns (uint256 id, FlashTapEscrow.Deal memory d, bool ok)
    {
        uint256 n = escrow.dealCount();
        if (n == 0) return (0, d, false);
        uint256 start = seed % n;
        for (uint256 i; i < n; i++) {
            id = (start + i) % n + 1;
            (d,,,) = escrow.getDeal(id);
            if (_bit(d.status) & statuses != 0) return (id, d, true);
        }
    }

    /// someone with no stake in the deal: a stranger, the owner or the arbiter
    function _outsider(uint256 seed) internal view returns (address) {
        uint256 i = seed % 4;
        if (i < 2) return strangers[i];
        if (i == 2) return owner;
        return escrow.arbiter();
    }

    function _skip(uint256 seed) internal pure returns (bool) {
        return seed % 4 != 0;
    }

    // ---------------------------------------------------------------- actions

    function create(uint256 fSeed, uint96 amount, uint256 dueIn) external {
        amount = uint96(bound(amount, 1, 1_000_000e6));
        dueIn = bound(dueIn, 1 hours, 30 days);
        vm.prank(freelancers[fSeed % 3]);
        // casting to 'uint40' is safe because the timestamp is far below 2^40 and dueIn <= 30 days
        // forge-lint: disable-next-line(unsafe-typecast)
        escrow.createInvoice(amount, uint40(block.timestamp + dueIn), "terms");
    }

    function fund(uint256 idSeed, uint256 cSeed) external {
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, _bit(FlashTapEscrow.Status.Open));
        if (!ok || block.timestamp > d.dueDate) return;
        vm.prank(clients[cSeed % 3]);
        escrow.fund(id);
    }

    function submit(uint256 idSeed) external {
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, _bit(FlashTapEscrow.Status.Funded));
        if (!ok || block.timestamp > d.dueDate) return;
        vm.prank(d.freelancer);
        escrow.submitWork(id, "work");
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 4 days));
    }

    function dispute(uint256 idSeed) external {
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, _bit(FlashTapEscrow.Status.Submitted));
        if (!ok) return;
        if (block.timestamp >= uint256(d.submittedAt) + escrow.REVIEW_WINDOW()) return;
        vm.prank(d.client);
        escrow.dispute(id, "reason");
    }

    /// `copy` makes the caller propose the other side's stored value, so agreed splits happen often.
    function propose(uint256 idSeed, bool byClient, uint16 bps, bool copy) external {
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, _bit(FlashTapEscrow.Status.Disputed));
        if (!ok) return;
        (,, uint16 cp, uint16 fp) = escrow.getDeal(id);
        uint16 theirs = byClient ? fp : cp;
        bps = copy && theirs != 0 ? theirs - 1 : uint16(bound(bps, 0, 10_000));
        vm.prank(byClient ? d.client : d.freelancer);
        escrow.proposeSplit(id, bps);
    }

    function resolve(uint256 idSeed, uint16 bps) external {
        if (_skip(bps)) return;
        (uint256 id,, bool ok) = _find(idSeed, _bit(FlashTapEscrow.Status.Disputed));
        if (!ok) return;
        vm.prank(escrow.arbiter());
        escrow.resolve(id, uint16(bound(bps, 0, 10_000)), "verdict");
    }

    function fallbackSplit(uint256 idSeed, uint256 who) external {
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, _bit(FlashTapEscrow.Status.Disputed));
        if (!ok) return;
        // the arbiter stayed silent: jump to the end of its window, or up to a day past it
        uint256 opens = uint256(d.disputedAt) + escrow.ARBITER_WINDOW();
        if (block.timestamp < opens) vm.warp(opens + (who >> 128) % 1 days);
        vm.prank(_outsider(who));
        escrow.fallbackSplit(id);
    }

    function release(uint256 idSeed) external {
        if (_skip(idSeed >> 128)) return;
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, UNSETTLED);
        if (!ok) return;
        vm.prank(d.client);
        escrow.release(id);
    }

    function claim(uint256 idSeed) external {
        if (_skip(idSeed >> 128)) return;
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, _bit(FlashTapEscrow.Status.Submitted));
        if (!ok) return;
        if (block.timestamp < uint256(d.submittedAt) + escrow.REVIEW_WINDOW()) return;
        vm.prank(d.freelancer);
        escrow.claim(id);
    }

    /// by the freelancer in any unsettled state, or by an outsider once a Funded deal is past due
    function refund(uint256 idSeed, bool byFreelancer, uint256 who) external {
        if (_skip(who >> 128)) return;
        (uint256 id, FlashTapEscrow.Deal memory d, bool ok) = _find(idSeed, UNSETTLED);
        if (!ok) return;
        address caller = d.freelancer;
        if (!byFreelancer) {
            if (d.status != FlashTapEscrow.Status.Funded || block.timestamp <= d.dueDate) return;
            caller = _outsider(who);
        }
        vm.prank(caller);
        escrow.refund(id);
    }

    function setArbiter(uint256 seed) external {
        vm.prank(owner);
        escrow.setArbiter(arbiters[seed % 2]);
    }
}

contract FlashTapEscrowInvariantTest is Test {
    MockUSDC usdc;
    FlashTapEscrow escrow;
    EscrowHandler handler;

    address owner = makeAddr("owner");
    address arbiterA = makeAddr("arbiterA");
    address arbiterB = makeAddr("arbiterB");

    uint256 constant OUTSIDER_BALANCE = 1_000e6;
    address[] outsiders;

    function setUp() public {
        usdc = new MockUSDC();
        escrow = new FlashTapEscrow(usdc, arbiterA, owner);
        handler = new EscrowHandler(escrow, usdc, owner, [arbiterA, arbiterB]);

        outsiders.push(owner);
        outsiders.push(arbiterA);
        outsiders.push(arbiterB);
        outsiders.push(handler.strangers(0));
        outsiders.push(handler.strangers(1));
        // outsiders hold USDC, and allow the escrow to take it, so a wrong pull would show too
        for (uint256 i; i < outsiders.length; i++) {
            usdc.mint(outsiders[i], OUTSIDER_BALANCE);
            vm.prank(outsiders[i]);
            usdc.approve(address(escrow), type(uint256).max);
        }

        targetContract(address(handler));
    }

    /// The contract holds exactly the money of deals still in Funded, Submitted or Disputed.
    function invariant_balanceEqualsOpenDeals() public view {
        uint256 open;
        uint256 n = escrow.dealCount();
        for (uint256 id = 1; id <= n; id++) {
            (FlashTapEscrow.Deal memory d,,,) = escrow.getDeal(id);
            if (
                d.status == FlashTapEscrow.Status.Funded || d.status == FlashTapEscrow.Status.Submitted
                    || d.status == FlashTapEscrow.Status.Disputed
            ) open += d.amount;
        }
        assertEq(usdc.balanceOf(address(escrow)), open);
    }

    /// The owner, the arbiters and strangers neither gain nor lose USDC.
    function invariant_noOneElsePaid() public view {
        for (uint256 i; i < outsiders.length; i++) {
            assertEq(usdc.balanceOf(outsiders[i]), OUTSIDER_BALANCE);
        }
    }

    /// A split share is at most 100%, and only a Split deal has one.
    function invariant_splitShareInRange() public view {
        uint256 n = escrow.dealCount();
        for (uint256 id = 1; id <= n; id++) {
            (FlashTapEscrow.Deal memory d,,,) = escrow.getDeal(id);
            assertLe(d.freelancerBps, 10_000);
            if (d.status != FlashTapEscrow.Status.Split) assertEq(d.freelancerBps, 0);
        }
    }
}
