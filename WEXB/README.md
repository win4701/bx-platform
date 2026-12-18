# WEXB V4.2.0

WEXB (Worldwide Exchange Bridge) is the BXS Network financial-network integration
subsystem. It provides local payment orchestration, explicit compliance gates,
network adapter boundaries, payment-state transitions, settlement confirmation,
security authorization hooks, storage, and monitoring.

## V4.2.0 changes
- Corrected the payment routing lifecycle: compliance approval -> submitted ->
  provider acceptance -> settlement pending.
- Provider acceptance now requires an explicit `accepted: true` response and a
  provider reference; failed routing is recorded as `FAILED`.
- Settlement confirmation now uses the canonical PaymentManager transition.
- Added versioned health diagnostics and validation for the configured payment cap.
- Preserved the existing module layout and CommonJS public entry point.

## Network integrations
The SWIFT, CIPS, and SPFS adapters remain fail-closed until an authorized,
certified provider transport is supplied. An adapter being present does not mean
that WEXB is connected to any of these networks.

## Compliance and security
KYC, AML, and sanctions checks require explicit evidence or injected services.
Security authorization denies actions by default unless an `authorize` callback
is supplied. These local gates are not substitutes for regulated KYC/AML systems,
sanctions data providers, or independent compliance review.

## Storage and settlement
The default storage is in-memory and is not durable. Settlement is marked
`SETTLED` only after a trusted confirmation with a reference is provided.

## Run
Requires Node.js 20+.
- `npm test`
- `node -e "const w=require('./'); console.log(w.createSystem().health())"`

All amounts are integer minor units. No FX feed, bank connectivity, liquidity,
custody, or real-money settlement is provided by this package alone.
