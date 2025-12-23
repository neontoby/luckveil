// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, euint32, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title LuckyLottery
/// @notice Encrypted lottery with 7 numbers and encrypted points rewards.
contract LuckyLottery is ZamaEthereumConfig {
    uint256 public constant TICKET_PRICE = 0.001 ether;
    uint8 public constant NUMBERS_COUNT = 7;
    uint8 public constant MIN_NUMBER = 1;
    uint8 public constant MAX_NUMBER = 9;

    struct Ticket {
        euint8[7] numbers;
        bool active;
    }

    struct Draw {
        euint8[7] numbers;
        bool exists;
    }

    mapping(address => Ticket) private _tickets;
    mapping(address => Draw) private _draws;
    mapping(address => euint32) private _points;
    mapping(address => bool) private _pointsInitialized;

    event TicketPurchased(address indexed player);
    event DrawCompleted(address indexed player);
    event PointsAwarded(address indexed player);

    /// @notice Buy a ticket with 7 encrypted numbers (1-9).
    function buyTicket(externalEuint8[7] calldata numbers, bytes calldata inputProof) external payable {
        require(msg.value == TICKET_PRICE, "Invalid ticket price");

        Ticket storage ticket = _tickets[msg.sender];

        for (uint256 i = 0; i < NUMBERS_COUNT; i++) {
            euint8 number = FHE.fromExternal(numbers[i], inputProof);
            ticket.numbers[i] = number;
            FHE.allowThis(ticket.numbers[i]);
            FHE.allow(ticket.numbers[i], msg.sender);
        }

        ticket.active = true;
        _draws[msg.sender].exists = false;

        _initializePoints(msg.sender);

        emit TicketPurchased(msg.sender);
    }

    /// @notice Start the draw and award encrypted points based on matches.
    function startDraw() external {
        Ticket storage ticket = _tickets[msg.sender];
        require(ticket.active, "Ticket not active");

        Draw storage draw = _draws[msg.sender];
        euint8 matches = FHE.asEuint8(0);

        for (uint256 i = 0; i < NUMBERS_COUNT; i++) {
            euint8 randomBase = FHE.randEuint8(MAX_NUMBER);
            euint8 drawNumber = FHE.add(randomBase, MIN_NUMBER);

            draw.numbers[i] = drawNumber;
            FHE.allowThis(draw.numbers[i]);
            FHE.allow(draw.numbers[i], msg.sender);

            ebool isMatch = FHE.eq(ticket.numbers[i], draw.numbers[i]);
            euint8 addOne = FHE.select(isMatch, FHE.asEuint8(1), FHE.asEuint8(0));
            matches = FHE.add(matches, addOne);
        }

        draw.exists = true;
        ticket.active = false;

        euint32 reward = _rewardForMatches(matches);

        _initializePoints(msg.sender);
        _points[msg.sender] = FHE.add(_points[msg.sender], reward);

        FHE.allowThis(_points[msg.sender]);
        FHE.allow(_points[msg.sender], msg.sender);

        emit DrawCompleted(msg.sender);
        emit PointsAwarded(msg.sender);
    }

    /// @notice Returns encrypted ticket numbers for a player.
    function getTicketNumbers(address player) external view returns (euint8[7] memory) {
        return _tickets[player].numbers;
    }

    /// @notice Returns encrypted draw numbers for a player.
    function getDrawNumbers(address player) external view returns (euint8[7] memory) {
        return _draws[player].numbers;
    }

    /// @notice Returns encrypted points balance for a player.
    function getEncryptedPoints(address player) external view returns (euint32) {
        return _points[player];
    }

    /// @notice Returns whether a player has an active ticket.
    function hasActiveTicket(address player) external view returns (bool) {
        return _tickets[player].active;
    }

    /// @notice Returns whether a player has a draw result.
    function hasDrawResult(address player) external view returns (bool) {
        return _draws[player].exists;
    }

    function _initializePoints(address player) internal {
        if (!_pointsInitialized[player]) {
            _points[player] = FHE.asEuint32(0);
            _pointsInitialized[player] = true;
            FHE.allowThis(_points[player]);
            FHE.allow(_points[player], player);
        }
    }

    function _rewardForMatches(euint8 matches) internal returns (euint32) {
        euint32 reward = FHE.asEuint32(0);

        ebool hasThreeOrMore = FHE.ge(matches, 3);
        ebool hasTwo = FHE.eq(matches, 2);
        ebool hasOne = FHE.eq(matches, 1);

        reward = FHE.select(hasThreeOrMore, FHE.asEuint32(10000), reward);
        reward = FHE.select(hasTwo, FHE.asEuint32(1000), reward);
        reward = FHE.select(hasOne, FHE.asEuint32(100), reward);

        return reward;
    }
}
