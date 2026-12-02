# Tensora contracts

`ReceiptRoots` lets anyone check a Tensora receipt without trusting the server. Every UTC hour the server seals
that hour's receipts into an OpenZeppelin `StandardMerkleTree` over `["bytes32"]` (the value is the sha256 of the
receipt's canonical JSON) and posts the root to this contract.

| | |
|---|---|
| Source | `src/ReceiptRoots.sol` (Solidity ^0.8.24, imports OpenZeppelin `MerkleProof` 5.1.0) |
| Single-file source | `flat/ReceiptRoots.flat.sol` (for Remix and explorer verification) |
| ABI / bytecode | `out/ReceiptRoots.abi.json`, `out/ReceiptRoots.json` |
| Compiler | solc **0.8.24**, optimizer **on, 200 runs**, EVM version **cancun** |
| Server integration | `integration/anchor.js`, wired into the server as `server/src/services/anchor.js` (receipts job) |

## Contract

- `constructor(address initialOwner, address initialPoster)`
- `postRoot(uint64 hourStart, bytes32 root, uint32 count)`: poster only; `hourStart` is unix seconds at the start of
  the UTC hour; one root per hour (a second post reverts with `AlreadyPosted`).
- `rootOf(uint64 hourStart) → (root, count, postedAt)`
- `verify(bytes32 value, bytes32[] proof, uint64 hourStart) → bool`: `value` is the receipt's `leaf` as returned by
  `GET /v1/receipts/:id`, `proof` its `proof`. Matches `StandardMerkleTree.verify` in `@openzeppelin/merkle-tree`.
- `setPoster(address)`, `transferOwnership(address)` + `acceptOwnership()` (two-step): owner only.
- Event `RootPosted(uint64 indexed hourStart, bytes32 root, uint32 count)`.

No proxy, no upgrade path, no funds held.

## Build and test

```bash
cd contracts
npm install
npm test          # compiles with solc 0.8.24, writes out/ and flat/, runs 4 tests in an in-memory EVM
```

The tests deploy the contract in `@ethereumjs/vm`, post roots, check poster/owner rules, and verify proofs built
with `@openzeppelin/merkle-tree` exactly like `server/src/services/receipts.js`, including a tampered receipt that
must fail. (Foundry was not available in the build environment, so the tooling is npm-only.)

## Roles: use three different wallets

| Role | What it does | Wallet |
|---|---|---|
| **Owner** | Deploys, can change the poster, can hand over ownership | Your own wallet, ideally a hardware wallet. Never on a server. |
| **Poster** | Posts one root per hour from the server | A **new, dedicated** wallet whose key goes in the server's secrets. Keep only a small HYPE balance for gas. |
| **Treasury** | Receives user deposits | Unrelated to this contract. Never use it as owner or poster. |

## Deploy from your own wallet (no private key in the repo)

### Option A: Remix (browser, phone or desktop)

1. Open <https://remix.ethereum.org>, create `ReceiptRoots.sol`, and paste all of `flat/ReceiptRoots.flat.sol`.
2. **Solidity compiler** tab: version **0.8.24**, *Advanced configurations*: optimization **enabled, 200 runs**,
   EVM version **cancun**. Click **Compile**.
3. In your wallet, switch to **Elysium** (chain id **99901**, RPC `https://rpc.elysium.kinetiq.xyz`, symbol HYPE).
   You need a little HYPE for gas.
4. **Deploy & run** tab: environment **Injected Provider**, contract **ReceiptRoots**, constructor arguments:
   - `initialOwner`: your owner wallet address
   - `initialPoster`: the dedicated poster wallet address
5. Click **Deploy**, confirm in the wallet, and copy the deployed contract address.
6. Verify the source on the Elysium explorer using the same compiler settings and the flat file.

### Option B: Foundry, with the key never touching disk

```bash
forge create contracts/flat/ReceiptRoots.flat.sol:ReceiptRoots \
  --rpc-url https://rpc.elysium.kinetiq.xyz --chain 99901 \
  --use 0.8.24 --optimize --optimizer-runs 200 --evm-version cancun \
  --interactive \
  --constructor-args <OWNER_ADDRESS> <POSTER_ADDRESS>
```

`--interactive` asks for the key at the prompt. With a hardware wallet use `--ledger` (or `--trezor`) instead.

## Turn it on in the server

Once deployed, set on the server (Railway → Variables). The receipts job then posts every sealed hour:

```
RECEIPTS_CONTRACT=<deployed address>
RECEIPTS_POSTER_KEY=<poster wallet private key>   # secret; poster wallet only
```

`postPending()` posts every sealed hour that has no `chain_tx` yet, oldest first, stores the transaction hash in
`receipt_roots.chain_tx`, and skips hours the contract already has (idempotent). It refuses to run if the key is
not the contract's current poster.

## Risks

- The poster key is a hot wallet on the server. If it leaks, an attacker can post a wrong root for an hour that has
  not been posted yet and spend its gas. Fix: the owner calls `setPoster(newAddress)`. It cannot touch user funds.
- Roots are final: a posted hour cannot be corrected. That is the point, so the server must only post sealed hours.
- Have the contract reviewed before relying on it publicly.
