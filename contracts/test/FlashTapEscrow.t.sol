// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {FlashTapEscrow} from "../src/FlashTapEscrow.sol";

contract MockUSDC is ERC20("USD Coin", "USDC") {
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract FlashTapEscrowTest is Test {
    MockUSDC usdc;
    FlashTapEscrow escrow;

    address client = makeAddr("client");
    address freelancer = makeAddr("freelancer");
    address arbiter = makeAddr("arbiter");
    address owner = makeAddr("owner");
    address stranger = makeAddr("stranger");

    uint96 constant AMOUNT = 250e6; // 250 USDC
    uint256 constant START = 1_000e6;
    string constant TERMS = "3 logo variants, SVG + PNG";
    string constant WORK = "github.com/rahul/logo-kit/pull/7";
    uint40 due;

    event InvoiceCreated(uint256 indexed id, address indexed freelancer, uint256 amount, uint256 dueDate, string terms);
    event Cancelled(uint256 indexed id);
    event Funded(uint256 indexed id, address indexed client, uint256 amount);
    event WorkSubmitted(uint256 indexed id, string work);
    event Released(uint256 indexed id, uint256 amount, bool claimed);
    event Refunded(uint256 indexed id, uint256 amount);
    event Disputed(uint256 indexed id, string reason);
    event SplitProposed(uint256 indexed id, address indexed by, uint16 freelancerBps);
    event Settled(uint256 indexed id, uint256 toFreelancer, uint256 toClient, uint8 how);
    event ArbiterChanged(address indexed previousArbiter, address indexed newArbiter);

    string constant REASON = "Only one logo variant was delivered";
    string constant VERDICT = "Two of three variants delivered";

    function setUp() public {
        usdc = new MockUSDC();
        escrow = new FlashTapEscrow(usdc, arbiter, owner);
        due = uint40(block.timestamp + 7 days);
        usdc.mint(client, START);
        usdc.mint(stranger, START);
        vm.prank(client);
        usdc.approve(address(escrow), type(uint256).max);
        vm.prank(stranger);
        usdc.approve(address(escrow), type(uint256).max);
        // the freelancer can fund nothing of their own, but give them a balance so a failed
        // self-fund can't be blamed on a missing allowance
        usdc.mint(freelancer, START);
        vm.prank(freelancer);
        usdc.approve(address(escrow), type(uint256).max);
    }

    // ---------------------------------------------------------------- helpers

    function _create() internal returns (uint256) {
        vm.prank(freelancer);
        return escrow.createInvoice(AMOUNT, due, TERMS);
    }

    function _fund(uint256 id) internal {
        vm.prank(client);
        escrow.fund(id);
    }

    function _funded() internal returns (uint256 id) {
        id = _create();
        _fund(id);
    }

    function _submitted() internal returns (uint256 id) {
        id = _funded();
        vm.prank(freelancer);
        escrow.submitWork(id, WORK);
    }

    function _deal(uint256 id) internal view returns (FlashTapEscrow.Deal memory d) {
        (d,,,) = escrow.getDeal(id);
    }

    function _status(uint256 id) internal view returns (FlashTapEscrow.Status) {
        return _deal(id).status;
    }

    function _assertStatus(uint256 id, FlashTapEscrow.Status s) internal view {
        assertEq(uint8(_status(id)), uint8(s));
    }

    // ---------------------------------------------------------------- constructor

    function test_constructor_rejectsZeroAddresses() public {
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        new FlashTapEscrow(IERC20(address(0)), arbiter, owner);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        new FlashTapEscrow(usdc, address(0), owner);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        new FlashTapEscrow(usdc, arbiter, address(0));
    }

    function test_constructor_setsRolesAndConstants() public view {
        assertEq(address(escrow.usdc()), address(usdc));
        assertEq(escrow.arbiter(), arbiter);
        assertEq(escrow.owner(), owner);
        assertEq(escrow.REVIEW_WINDOW(), 3 days);
        assertEq(escrow.ARBITER_WINDOW(), 14 days);
        assertEq(escrow.BPS(), 10_000);
    }

    // ---------------------------------------------------------------- create

    function test_createInvoice_storesTerms() public {
        vm.expectEmit(true, true, false, true, address(escrow));
        emit InvoiceCreated(1, freelancer, AMOUNT, due, TERMS);
        uint256 id = _create();
        assertEq(id, 1);
        assertEq(escrow.dealCount(), 1);

        (FlashTapEscrow.Deal memory d, FlashTapEscrow.Notes memory n, uint16 cp, uint16 fp) = escrow.getDeal(id);
        assertEq(d.freelancer, freelancer);
        assertEq(d.client, address(0));
        assertEq(d.amount, AMOUNT);
        assertEq(d.dueDate, due);
        assertEq(d.submittedAt, 0);
        assertEq(d.disputedAt, 0);
        assertEq(d.freelancerBps, 0);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Open));
        assertEq(n.terms, TERMS);
        assertEq(n.work, "");
        assertEq(n.reason, "");
        assertEq(n.verdict, "");
        assertEq(cp, 0);
        assertEq(fp, 0);
        // creating moves no money
        assertEq(usdc.balanceOf(address(escrow)), 0);

        vm.prank(freelancer);
        assertEq(escrow.createInvoice(AMOUNT, due, TERMS), 2);
    }

    function test_createInvoice_acceptsBounds() public {
        vm.startPrank(freelancer);
        escrow.createInvoice(1, uint40(block.timestamp + 1), "x");
        escrow.createInvoice(AMOUNT, uint40(block.timestamp + 365 days), string(new bytes(280)));
        vm.stopPrank();
        assertEq(escrow.dealCount(), 2);
    }

    function test_createInvoice_rejects() public {
        vm.startPrank(freelancer);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.createInvoice(0, due, TERMS);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.createInvoice(AMOUNT, uint40(block.timestamp), TERMS);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.createInvoice(AMOUNT, uint40(block.timestamp - 1), TERMS);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.createInvoice(AMOUNT, uint40(block.timestamp + 365 days + 1), TERMS);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.createInvoice(AMOUNT, due, "");
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.createInvoice(AMOUNT, due, string(new bytes(281)));
        vm.stopPrank();
        assertEq(escrow.dealCount(), 0);
    }

    // ---------------------------------------------------------------- cancel

    function test_cancel_onlyFreelancer_onlyOpen() public {
        uint256 id = _create();
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.cancel(id);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.cancel(id);

        vm.expectEmit(true, false, false, false, address(escrow));
        emit Cancelled(id);
        vm.prank(freelancer);
        escrow.cancel(id);
        _assertStatus(id, FlashTapEscrow.Status.Cancelled);

        uint256 funded = _funded();
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.cancel(funded);
        _assertStatus(funded, FlashTapEscrow.Status.Funded);

        // no such invoice
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.cancel(99);
    }

    // ---------------------------------------------------------------- fund

    function test_fund_locksExactAmount_setsClient() public {
        uint256 id = _create();
        vm.expectEmit(true, true, false, true, address(escrow));
        emit Funded(id, client, AMOUNT);
        _fund(id);
        FlashTapEscrow.Deal memory d = _deal(id);
        assertEq(d.client, client);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Funded));
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
        assertEq(usdc.balanceOf(client), START - AMOUNT);
        // the allowance was unlimited, yet only `amount` was pulled
        assertEq(usdc.allowance(client, address(escrow)), type(uint256).max);
    }

    function test_fund_atDueDate_works() public {
        uint256 id = _create();
        vm.warp(due);
        _fund(id);
        _assertStatus(id, FlashTapEscrow.Status.Funded);
    }

    function test_fund_withoutAllowance_reverts() public {
        uint256 id = _create();
        address payer = makeAddr("payer");
        usdc.mint(payer, START);
        vm.prank(payer);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(escrow), 0, AMOUNT)
        );
        escrow.fund(id);
        _assertStatus(id, FlashTapEscrow.Status.Open);
        assertEq(_deal(id).client, address(0));
    }

    function test_fund_rejects() public {
        uint256 id = _create();
        // the freelancer funds their own invoice
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.fund(id);

        // a second fund
        _fund(id);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fund(id);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fund(id);
        assertEq(_deal(id).client, client);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);

        // a fund after the due date
        uint256 late = _create();
        vm.warp(due + 1);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.TooLate.selector);
        escrow.fund(late);
        _assertStatus(late, FlashTapEscrow.Status.Open);

        // a fund after cancel
        uint256 cancelled = _freshOpen();
        vm.prank(freelancer);
        escrow.cancel(cancelled);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fund(cancelled);

        // no such invoice
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fund(99);

        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
        assertEq(usdc.balanceOf(client), START - AMOUNT);
        assertEq(usdc.balanceOf(freelancer), START);
    }

    // ---------------------------------------------------------------- submit

    function test_submitWork_rules() public {
        // not Funded (still Open)
        uint256 open = _create();
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.submitWork(open, WORK);

        uint256 id = _funded();
        // not the freelancer
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.submitWork(id, WORK);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.submitWork(id, WORK);

        // work of 0 and 501 bytes
        vm.startPrank(freelancer);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.submitWork(id, "");
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.submitWork(id, string(new bytes(501)));
        vm.stopPrank();

        // after the due date
        vm.warp(due + 1);
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.TooLate.selector);
        escrow.submitWork(id, WORK);
        _assertStatus(id, FlashTapEscrow.Status.Funded);

        // 500 bytes at exactly the due date is fine
        uint256 fresh = _freshFunded();
        vm.warp(_deal(fresh).dueDate);
        string memory work = string(new bytes(500));
        vm.expectEmit(true, false, false, true, address(escrow));
        emit WorkSubmitted(fresh, work);
        vm.prank(freelancer);
        escrow.submitWork(fresh, work);
        (FlashTapEscrow.Deal memory d, FlashTapEscrow.Notes memory n,,) = escrow.getDeal(fresh);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Submitted));
        assertEq(d.submittedAt, block.timestamp);
        assertEq(n.work, work);
    }

    /// a funded deal whose due date is 7 days from the current block
    function _freshFunded() internal returns (uint256 id) {
        vm.prank(freelancer);
        id = escrow.createInvoice(AMOUNT, uint40(block.timestamp + 7 days), TERMS);
        _fund(id);
    }

    // ---------------------------------------------------------------- release

    function test_release_paysFreelancer() public {
        // from Funded
        uint256 a = _funded();
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Released(a, AMOUNT, false);
        vm.prank(client);
        escrow.release(a);
        _assertStatus(a, FlashTapEscrow.Status.Released);
        assertEq(usdc.balanceOf(freelancer), START + AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);

        // from Submitted
        uint256 b = _submitted();
        vm.prank(client);
        escrow.release(b);
        _assertStatus(b, FlashTapEscrow.Status.Released);
        assertEq(usdc.balanceOf(freelancer), START + 2 * uint256(AMOUNT));
        assertEq(usdc.balanceOf(client), START - 2 * uint256(AMOUNT));
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_release_onlyClient() public {
        uint256 id = _submitted();
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.release(id);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.release(id);
        _assertStatus(id, FlashTapEscrow.Status.Submitted);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
    }

    function test_release_open_reverts() public {
        uint256 id = _create();
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.release(id);
    }

    // ---------------------------------------------------------------- claim

    function test_claim_beforeWindow_reverts_TooEarly() public {
        uint256 id = _submitted();
        uint256 submittedAt = _deal(id).submittedAt;
        vm.warp(submittedAt + escrow.REVIEW_WINDOW() - 1);
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.TooEarly.selector);
        escrow.claim(id);
        _assertStatus(id, FlashTapEscrow.Status.Submitted);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
    }

    function test_claim_atWindow_pays() public {
        uint256 id = _submitted();
        vm.warp(uint256(_deal(id).submittedAt) + 3 days);
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Released(id, AMOUNT, true);
        vm.prank(freelancer);
        escrow.claim(id);
        _assertStatus(id, FlashTapEscrow.Status.Released);
        assertEq(usdc.balanceOf(freelancer), START + AMOUNT);
        assertEq(usdc.balanceOf(client), START - AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_claim_rules() public {
        // only the freelancer
        uint256 id = _submitted();
        vm.warp(block.timestamp + 3 days);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.claim(id);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.claim(id);

        // only Submitted: a Funded deal can't be claimed, however long it waits
        uint256 funded = _freshFunded();
        vm.warp(block.timestamp + 30 days);
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.claim(funded);
    }

    // ---------------------------------------------------------------- refund

    function test_refund_byFreelancer_anyUnsettledState() public {
        // Funded, before the due date
        uint256 a = _funded();
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Refunded(a, AMOUNT);
        vm.prank(freelancer);
        escrow.refund(a);
        _assertStatus(a, FlashTapEscrow.Status.Refunded);
        assertEq(usdc.balanceOf(client), START);
        assertEq(usdc.balanceOf(address(escrow)), 0);

        // Submitted, inside the review window
        uint256 b = _submitted();
        vm.prank(freelancer);
        escrow.refund(b);
        _assertStatus(b, FlashTapEscrow.Status.Refunded);

        // Submitted, past the due date and the review window
        uint256 c = _submitted();
        vm.warp(due + 30 days);
        vm.prank(freelancer);
        escrow.refund(c);
        _assertStatus(c, FlashTapEscrow.Status.Refunded);

        assertEq(usdc.balanceOf(client), START);
        assertEq(usdc.balanceOf(freelancer), START);
        assertEq(usdc.balanceOf(address(escrow)), 0);

        // not Open: there is nothing to refund
        uint256 open = _freshOpen();
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.refund(open);
    }

    function _freshOpen() internal returns (uint256 id) {
        vm.prank(freelancer);
        id = escrow.createInvoice(AMOUNT, uint40(block.timestamp + 7 days), TERMS);
    }

    function test_refund_byStranger_onlyAfterDue_andOnlyFunded() public {
        uint256 id = _funded();
        // before the due date, and at it: too early for anyone but the freelancer
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.TooEarly.selector);
        escrow.refund(id);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.TooEarly.selector);
        escrow.refund(id);
        vm.warp(due);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.TooEarly.selector);
        escrow.refund(id);

        // a Submitted deal can't be refunded by a stranger or the client, even after the due date
        uint256 sub = _freshSubmitted();
        vm.warp(block.timestamp + 30 days);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.refund(sub);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.refund(sub);
        _assertStatus(sub, FlashTapEscrow.Status.Submitted);

        // after the due date a Funded deal goes back to the client, whoever calls
        vm.prank(stranger);
        escrow.refund(id);
        _assertStatus(id, FlashTapEscrow.Status.Refunded);
        assertEq(usdc.balanceOf(client), START - AMOUNT); // `sub` is still locked
        assertEq(usdc.balanceOf(stranger), START);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
    }

    function _freshSubmitted() internal returns (uint256 id) {
        id = _freshFunded();
        vm.prank(freelancer);
        escrow.submitWork(id, WORK);
    }

    // ---------------------------------------------------------------- reads

    function test_dealsOf_listsBothSides() public {
        uint256 a = _create(); // stays Open
        uint256 b = _funded(); // client funds
        uint256 c = _create();
        vm.prank(stranger); // anyone except the freelancer may fund
        escrow.fund(c);

        uint256[] memory f = escrow.dealsOf(freelancer);
        assertEq(f.length, 3);
        assertEq(f[0], a);
        assertEq(f[1], b);
        assertEq(f[2], c);

        uint256[] memory cl = escrow.dealsOf(client);
        assertEq(cl.length, 1);
        assertEq(cl[0], b);

        uint256[] memory s = escrow.dealsOf(stranger);
        assertEq(s.length, 1);
        assertEq(s[0], c);

        assertEq(escrow.dealsOf(arbiter).length, 0);
    }

    // ---------------------------------------------------------------- settled deals

    function test_settledDeal_rejectsEverything() public {
        uint256 released = _submitted();
        vm.prank(client);
        escrow.release(released);

        uint256 refunded = _funded();
        vm.prank(freelancer);
        escrow.refund(refunded);

        uint256 cancelled = _create();
        vm.prank(freelancer);
        escrow.cancel(cancelled);

        uint256 split = _disputed();
        vm.prank(arbiter);
        escrow.resolve(split, 5000, VERDICT);

        uint256 escrowBalance = usdc.balanceOf(address(escrow));
        uint256 clientBalance = usdc.balanceOf(client);
        uint256 freelancerBalance = usdc.balanceOf(freelancer);

        uint256[4] memory ids = [released, refunded, cancelled, split];
        for (uint256 i; i < ids.length; i++) {
            _expectAllWrongStatus(ids[i]);
        }

        // still the same after the review window and past the due date
        vm.warp(due + 30 days);
        for (uint256 i; i < ids.length; i++) {
            _expectAllWrongStatus(ids[i]);
        }

        _assertStatus(released, FlashTapEscrow.Status.Released);
        _assertStatus(refunded, FlashTapEscrow.Status.Refunded);
        _assertStatus(cancelled, FlashTapEscrow.Status.Cancelled);
        _assertStatus(split, FlashTapEscrow.Status.Split);
        assertEq(usdc.balanceOf(address(escrow)), escrowBalance);
        assertEq(usdc.balanceOf(client), clientBalance);
        assertEq(usdc.balanceOf(freelancer), freelancerBalance);
    }

    function _expectAllWrongStatus(uint256 id) internal {
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.cancel(id);

        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fund(id);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fund(id);

        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.submitWork(id, WORK);

        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.release(id);

        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.claim(id);

        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.refund(id);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.refund(id);

        _expectDisputeFnsWrongStatus(id);
    }

    /// dispute, proposeSplit, resolve and fallbackSplit, each by a party allowed to call it
    function _expectDisputeFnsWrongStatus(uint256 id) internal {
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.dispute(id, REASON);

        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.proposeSplit(id, 5000);
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.proposeSplit(id, 5000);

        vm.prank(arbiter);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.resolve(id, 5000, VERDICT);

        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fallbackSplit(id);
    }

    // ---------------------------------------------------------------- Task 1 review follow-ups

    function test_refund_byClient_afterDue() public {
        uint256 id = _funded();
        vm.warp(due + 1);
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Refunded(id, AMOUNT);
        vm.prank(client);
        escrow.refund(id);
        _assertStatus(id, FlashTapEscrow.Status.Refunded);
        assertEq(usdc.balanceOf(client), START);
        assertEq(usdc.balanceOf(freelancer), START);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_release_byClient_afterDue() public {
        // Funded, no work, past the due date: the client may still choose to pay
        uint256 a = _funded();
        // Submitted, past the due date and the review window
        uint256 b = _submitted();
        vm.warp(due + 30 days);
        vm.startPrank(client);
        escrow.release(a);
        escrow.release(b);
        vm.stopPrank();
        _assertStatus(a, FlashTapEscrow.Status.Released);
        _assertStatus(b, FlashTapEscrow.Status.Released);
        assertEq(usdc.balanceOf(freelancer), START + 2 * uint256(AMOUNT));
        assertEq(usdc.balanceOf(client), START - 2 * uint256(AMOUNT));
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    // ---------------------------------------------------------------- dispute

    function _dispute(uint256 id) internal {
        vm.prank(client);
        escrow.dispute(id, REASON);
    }

    function _disputed() internal returns (uint256 id) {
        id = _submitted();
        _dispute(id);
    }

    function test_dispute_onlyClient_onlyInWindow() public {
        uint256 id = _submitted();
        uint256 end = uint256(_deal(id).submittedAt) + escrow.REVIEW_WINDOW();

        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.dispute(id, REASON);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.dispute(id, REASON);
        vm.prank(arbiter);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.dispute(id, REASON);

        // a reason of 0 and 501 bytes
        vm.startPrank(client);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.dispute(id, "");
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.dispute(id, string(new bytes(501)));
        vm.stopPrank();

        // a Funded deal has no work to dispute
        uint256 funded = _freshFunded();
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.dispute(funded, REASON);

        // the window closes at exactly submittedAt + 3 days
        vm.warp(end);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.TooLate.selector);
        escrow.dispute(id, REASON);
        _assertStatus(id, FlashTapEscrow.Status.Submitted);
    }

    function test_dispute_setsDisputedAndReason() public {
        uint256 id = _submitted();
        vm.warp(block.timestamp + 1 days);
        string memory reason = string(new bytes(500));
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Disputed(id, reason);
        vm.prank(client);
        escrow.dispute(id, reason);
        (FlashTapEscrow.Deal memory d, FlashTapEscrow.Notes memory n,,) = escrow.getDeal(id);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Disputed));
        assertEq(d.disputedAt, block.timestamp);
        assertEq(n.reason, reason);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);

        // a second dispute
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.dispute(id, REASON);
    }

    /// One second before the window ends only dispute works; at the end only claim does.
    function test_dispute_andClaim_neverOverlap() public {
        uint256 a = _submitted();
        uint256 b = _submitted();
        uint256 end = uint256(_deal(a).submittedAt) + escrow.REVIEW_WINDOW();
        assertEq(_deal(b).submittedAt, _deal(a).submittedAt);

        vm.warp(end - 1);
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.TooEarly.selector);
        escrow.claim(a);
        _dispute(b);
        _assertStatus(b, FlashTapEscrow.Status.Disputed);

        vm.warp(end);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.TooLate.selector);
        escrow.dispute(a, REASON);
        vm.prank(freelancer);
        escrow.claim(a);
        _assertStatus(a, FlashTapEscrow.Status.Released);
    }

    function test_dispute_blocksClaim() public {
        uint256 id = _disputed();
        vm.warp(block.timestamp + 30 days);
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.claim(id);
        _assertStatus(id, FlashTapEscrow.Status.Disputed);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
    }

    function test_release_stillWorksWhileDisputed() public {
        uint256 id = _disputed();
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Released(id, AMOUNT, false);
        vm.prank(client);
        escrow.release(id);
        _assertStatus(id, FlashTapEscrow.Status.Released);
        assertEq(usdc.balanceOf(freelancer), START + AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);
        _expectDisputeFnsWrongStatus(id);
    }

    function test_refund_byFreelancer_whileDisputed() public {
        uint256 id = _disputed();
        // only the freelancer: the client can't take back a disputed deal alone
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.refund(id);
        vm.prank(freelancer);
        escrow.refund(id);
        _assertStatus(id, FlashTapEscrow.Status.Refunded);
        assertEq(usdc.balanceOf(client), START);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    // ---------------------------------------------------------------- proposeSplit

    function test_proposeSplit_matchSettles() public {
        uint256 id = _disputed();
        vm.expectEmit(true, true, false, true, address(escrow));
        emit SplitProposed(id, client, 7000);
        vm.prank(client);
        escrow.proposeSplit(id, 7000);
        _assertStatus(id, FlashTapEscrow.Status.Disputed);

        vm.expectEmit(true, true, false, true, address(escrow));
        emit SplitProposed(id, freelancer, 7000);
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Settled(id, 175e6, 75e6, 0);
        vm.prank(freelancer);
        escrow.proposeSplit(id, 7000);

        (FlashTapEscrow.Deal memory d,, uint16 cp, uint16 fp) = escrow.getDeal(id);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Split));
        assertEq(d.freelancerBps, 7000);
        assertEq(cp, 7001);
        assertEq(fp, 7001);
        assertEq(usdc.balanceOf(freelancer), START + 175e6);
        assertEq(usdc.balanceOf(client), START - AMOUNT + 75e6);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_proposeSplit_mismatchWaits() public {
        uint256 id = _disputed();
        vm.prank(client);
        escrow.proposeSplit(id, 7000);
        vm.prank(freelancer);
        escrow.proposeSplit(id, 6000);
        (FlashTapEscrow.Deal memory d,, uint16 cp, uint16 fp) = escrow.getDeal(id);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Disputed));
        assertEq(cp, 7001);
        assertEq(fp, 6001);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);

        // a side agreeing with itself settles nothing
        vm.prank(client);
        escrow.proposeSplit(id, 7000);
        _assertStatus(id, FlashTapEscrow.Status.Disputed);

        vm.expectEmit(true, false, false, true, address(escrow));
        emit Settled(id, 175e6, 75e6, 0);
        vm.prank(freelancer);
        escrow.proposeSplit(id, 7000);
        _assertStatus(id, FlashTapEscrow.Status.Split);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_proposeSplit_rejects() public {
        uint256 id = _disputed();
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.proposeSplit(id, 5000);
        vm.prank(arbiter);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.proposeSplit(id, 5000);
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.proposeSplit(id, 10_001);

        // not Disputed
        uint256 sub = _submitted();
        vm.prank(client);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.proposeSplit(sub, 5000);
        uint256 funded = _funded();
        vm.prank(freelancer);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.proposeSplit(funded, 5000);

        (,, uint16 cp, uint16 fp) = escrow.getDeal(id);
        assertEq(cp, 0);
        assertEq(fp, 0);
    }

    /// Both sides agree on any share, 0 and 10000 included; nothing is left behind.
    function testFuzz_proposeSplit_match(uint96 amount, uint16 bps) public {
        amount = uint96(bound(amount, 1, START));
        bps = uint16(bound(bps, 0, 10_000));
        vm.prank(freelancer);
        uint256 id = escrow.createInvoice(amount, due, TERMS);
        _fund(id);
        vm.prank(freelancer);
        escrow.submitWork(id, WORK);
        _dispute(id);
        vm.prank(freelancer);
        escrow.proposeSplit(id, bps);
        vm.prank(client);
        escrow.proposeSplit(id, bps);
        uint256 toFreelancer = uint256(amount) * bps / 10_000;
        assertEq(usdc.balanceOf(freelancer), START + toFreelancer);
        assertEq(usdc.balanceOf(client), START - toFreelancer);
        assertEq(usdc.balanceOf(address(escrow)), 0);
        _assertStatus(id, FlashTapEscrow.Status.Split);
    }

    // ---------------------------------------------------------------- resolve

    function test_resolve_onlyArbiter_anySplit() public {
        uint256 id = _disputed();
        address[4] memory notArbiter = [client, freelancer, owner, stranger];
        for (uint256 i; i < notArbiter.length; i++) {
            vm.prank(notArbiter[i]);
            vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
            escrow.resolve(id, 5000, VERDICT);
        }
        vm.startPrank(arbiter);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.resolve(id, 10_001, VERDICT);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.resolve(id, 5000, string(new bytes(501)));
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.resolve(id, 5000, "");
        vm.stopPrank();
        // not Disputed
        uint256 sub = _submitted();
        vm.prank(arbiter);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.resolve(sub, 5000, VERDICT);

        // 0: all back to the client
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Settled(id, 0, AMOUNT, 1);
        vm.prank(arbiter);
        escrow.resolve(id, 0, VERDICT);
        (FlashTapEscrow.Deal memory d, FlashTapEscrow.Notes memory n,,) = escrow.getDeal(id);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Split));
        assertEq(d.freelancerBps, 0);
        assertEq(n.verdict, VERDICT);

        // 10000: all to the freelancer; a 500-byte verdict fits
        _dispute(sub);
        string memory verdict = string(new bytes(500));
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Settled(sub, AMOUNT, 0, 1);
        vm.prank(arbiter);
        escrow.resolve(sub, 10_000, verdict);
        (, n,,) = escrow.getDeal(sub);
        assertEq(n.verdict, verdict);

        // so far: client got 250 back, freelancer got 250
        assertEq(usdc.balanceOf(client), START - AMOUNT);
        assertEq(usdc.balanceOf(freelancer), START + AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);

        // 3333 on an amount that doesn't divide: the freelancer's share rounds down, the client gets the rest
        vm.prank(freelancer);
        uint256 odd = escrow.createInvoice(7, due, TERMS);
        _fund(odd);
        vm.prank(freelancer);
        escrow.submitWork(odd, WORK);
        _dispute(odd);
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Settled(odd, 2, 5, 1);
        vm.prank(arbiter);
        escrow.resolve(odd, 3333, VERDICT);
        assertEq(usdc.balanceOf(freelancer), START + AMOUNT + 2);
        assertEq(usdc.balanceOf(client), START - AMOUNT - 2);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_resolve_overridesProposals() public {
        uint256 id = _disputed();
        vm.prank(client);
        escrow.proposeSplit(id, 2000);
        vm.prank(freelancer);
        escrow.proposeSplit(id, 9000);
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Settled(id, 83_325_000, 166_675_000, 1);
        vm.prank(arbiter);
        escrow.resolve(id, 3333, VERDICT);
        assertEq(_deal(id).freelancerBps, 3333);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    // ---------------------------------------------------------------- fallbackSplit

    function test_fallbackSplit_timing() public {
        uint256 id = _disputed();
        uint256 opens = uint256(_deal(id).disputedAt) + escrow.ARBITER_WINDOW();
        vm.warp(opens - 1);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.TooEarly.selector);
        escrow.fallbackSplit(id);
        _assertStatus(id, FlashTapEscrow.Status.Disputed);

        vm.warp(opens);
        vm.expectEmit(true, false, false, true, address(escrow));
        emit Settled(id, 125e6, 125e6, 2);
        vm.prank(stranger);
        escrow.fallbackSplit(id);
        FlashTapEscrow.Deal memory d = _deal(id);
        assertEq(uint8(d.status), uint8(FlashTapEscrow.Status.Split));
        assertEq(d.freelancerBps, 5000);
        assertEq(usdc.balanceOf(freelancer), START + 125e6);
        assertEq(usdc.balanceOf(client), START - 125e6);
        assertEq(usdc.balanceOf(stranger), START);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_arbiter_canStillResolve_afterArbiterWindow() public {
        uint256 id = _disputed();
        vm.warp(block.timestamp + 30 days);
        vm.prank(arbiter);
        escrow.resolve(id, 8000, VERDICT);
        assertEq(_deal(id).freelancerBps, 8000);
        vm.prank(stranger);
        vm.expectRevert(FlashTapEscrow.WrongStatus.selector);
        escrow.fallbackSplit(id);
    }

    // ---------------------------------------------------------------- arbiter and owner

    function test_setArbiter_onlyOwner_newArbiterResolves_oldCannot() public {
        address next = makeAddr("next arbiter");
        address[4] memory notOwner = [client, freelancer, arbiter, stranger];
        for (uint256 i; i < notOwner.length; i++) {
            vm.prank(notOwner[i]);
            vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, notOwner[i]));
            escrow.setArbiter(next);
        }
        vm.prank(owner);
        vm.expectRevert(FlashTapEscrow.InvalidParams.selector);
        escrow.setArbiter(address(0));
        assertEq(escrow.arbiter(), arbiter);

        vm.expectEmit(true, true, false, false, address(escrow));
        emit ArbiterChanged(arbiter, next);
        vm.prank(owner);
        escrow.setArbiter(next);
        assertEq(escrow.arbiter(), next);

        uint256 id = _disputed();
        vm.prank(arbiter);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.resolve(id, 5000, VERDICT);
        vm.prank(next);
        escrow.resolve(id, 5000, VERDICT);
        _assertStatus(id, FlashTapEscrow.Status.Split);
        assertEq(usdc.balanceOf(next), 0);
    }

    function test_owner_cannotMoveFunds() public {
        uint256 funded = _funded();
        uint256 submitted = _submitted();
        uint256 disputed = _disputed();
        uint256 escrowBalance = usdc.balanceOf(address(escrow));
        assertEq(escrowBalance, 3 * uint256(AMOUNT));

        uint256[3] memory ids = [funded, submitted, disputed];
        vm.startPrank(owner);
        for (uint256 i; i < ids.length; i++) {
            vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
            escrow.release(ids[i]);
            vm.expectRevert();
            escrow.claim(ids[i]);
            vm.expectRevert();
            escrow.refund(ids[i]);
            vm.expectRevert();
            escrow.proposeSplit(ids[i], 10_000);
            vm.expectRevert();
            escrow.resolve(ids[i], 10_000, VERDICT);
            vm.expectRevert();
            escrow.fallbackSplit(ids[i]);
            vm.expectRevert();
            escrow.dispute(ids[i], REASON);
        }
        // the ones whose reason matters
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.claim(submitted);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.refund(submitted);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.refund(disputed);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.proposeSplit(disputed, 10_000);
        vm.expectRevert(FlashTapEscrow.NotAllowed.selector);
        escrow.resolve(disputed, 10_000, VERDICT);
        vm.expectRevert(FlashTapEscrow.TooEarly.selector);
        escrow.fallbackSplit(disputed);
        vm.stopPrank();

        assertEq(usdc.balanceOf(address(escrow)), escrowBalance);
        assertEq(usdc.balanceOf(owner), 0);
        _assertStatus(funded, FlashTapEscrow.Status.Funded);
        _assertStatus(submitted, FlashTapEscrow.Status.Submitted);
        _assertStatus(disputed, FlashTapEscrow.Status.Disputed);
    }

    // ---------------------------------------------------------------- invariants

    /// Funded then released or refunded: every cent ends with the client or the freelancer.
    function testFuzz_fundThenSettle_conservesFunds(uint96 amount, bool release_) public {
        amount = uint96(bound(amount, 1, START));
        vm.prank(freelancer);
        uint256 id = escrow.createInvoice(amount, due, TERMS);
        _fund(id);
        assertEq(usdc.balanceOf(address(escrow)), amount);
        if (release_) {
            vm.prank(client);
            escrow.release(id);
            assertEq(usdc.balanceOf(freelancer), START + amount);
            assertEq(usdc.balanceOf(client), START - amount);
        } else {
            vm.prank(freelancer);
            escrow.refund(id);
            assertEq(usdc.balanceOf(client), START);
            assertEq(usdc.balanceOf(freelancer), START);
        }
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }
}
