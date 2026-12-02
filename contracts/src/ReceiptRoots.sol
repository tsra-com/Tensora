// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title Tensora receipt roots
/// @notice Every hour the Tensora server seals that hour's receipts into an OpenZeppelin
///         StandardMerkleTree over ["bytes32"] (the value is sha256 of the receipt's canonical JSON)
///         and posts the root here, so anyone can check a receipt without trusting the server.
/// @dev Leaf = keccak256(bytes.concat(keccak256(abi.encode(value)))), sorted-pair hashing (OZ MerkleProof).
contract ReceiptRoots {
    struct Root {
        bytes32 root;
        uint32 count;
        uint64 postedAt;
    }

    address public owner;
    address public pendingOwner;
    address public poster;
    mapping(uint64 hourStart => Root) private _roots;

    event RootPosted(uint64 indexed hourStart, bytes32 root, uint32 count);
    event PosterChanged(address indexed previousPoster, address indexed newPoster);
    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error NotOwner();
    error NotPoster();
    error NotPendingOwner();
    error ZeroAddress();
    error ZeroRoot();
    error NotHourAligned(uint64 hourStart);
    error AlreadyPosted(uint64 hourStart);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address initialOwner, address initialPoster) {
        if (initialOwner == address(0)) revert ZeroAddress();
        owner = initialOwner;
        poster = initialPoster;
        emit OwnershipTransferred(address(0), initialOwner);
        emit PosterChanged(address(0), initialPoster);
    }

    /// @param hourStart Unix seconds at the start of the UTC hour (multiple of 3600).
    function postRoot(uint64 hourStart, bytes32 root, uint32 count) external {
        if (msg.sender != poster) revert NotPoster();
        if (root == bytes32(0)) revert ZeroRoot();
        if (hourStart % 3600 != 0) revert NotHourAligned(hourStart);
        if (_roots[hourStart].root != bytes32(0)) revert AlreadyPosted(hourStart);
        _roots[hourStart] = Root(root, count, uint64(block.timestamp));
        emit RootPosted(hourStart, root, count);
    }

    function rootOf(uint64 hourStart) external view returns (bytes32 root, uint32 count, uint64 postedAt) {
        Root memory r = _roots[hourStart];
        return (r.root, r.count, r.postedAt);
    }

    /// @notice True if `value` (the receipt's sha256 leaf as stored by Tensora) is in the root posted for `hourStart`.
    function verify(bytes32 value, bytes32[] calldata proof, uint64 hourStart) external view returns (bool) {
        bytes32 root = _roots[hourStart].root;
        if (root == bytes32(0)) return false;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(value))));
        return MerkleProof.verifyCalldata(proof, root, leaf);
    }

    function setPoster(address newPoster) external onlyOwner {
        emit PosterChanged(poster, newPoster);
        poster = newPoster;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert NotPendingOwner();
        emit OwnershipTransferred(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }
}
