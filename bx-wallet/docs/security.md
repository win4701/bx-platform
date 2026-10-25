BX Wallet V3 — Security Policy 1. Purpose 

This document defines the security requirements and implementation guidelines for BX Wallet V3.

The primary security objective is to protect users' private keys, recovery phrases, wallet data, and transactions against unauthorized access, accidental disclosure, tampering, and misuse.

Security is a core requirement of the wallet and must be considered throughout development, testing, deployment, and maintenance.

Important: This document defines security requirements. It does not certify the current implementation as secure or production-ready.

2. Security Principles 

BX Wallet V3 follows these principles:

Private key protection: Private keys must never be exposed to the user interface or ordinary application code. Least privilege: Each module should receive only the permissions and data it needs. Defense in depth: Multiple independent security controls should protect sensitive operations. Secure defaults: Security-sensitive features should be disabled when required configuration or validation is missing. Input validation: All external and persisted data must be validated. Fail closed: Operations must stop when authentication, verification, or integrity checks fail. Data minimization: Sensitive information should not be stored or logged unnecessarily. Explicit authorization: Signing and transaction submission require an authorized user session. 3. Sensitive Data Classification 

The wallet handles several categories of information.

Data Sensitivity Required protection Private keys Critical Encryption and strict access control Recovery phrases Critical Secure handling; never log or persist in plaintext Keystore passwords Critical Never persist or log Derived key material Critical Minimize lifetime and clear when possible Session tokens High Keep private and expire securely Account addresses Public Validate before use Transaction data Variable Validate integrity and user intent Wallet preferences Low Protect against unauthorized modification 

Public addresses and transaction hashes are not secret credentials, but they must still be handled carefully to protect user privacy.

4. Private Key Management 4.1 Key Generation Use a cryptographically secure random number generator. Never use Math.random() for private key generation. Validate generated key material before use. Follow the official BXS key-generation and derivation specifications. Never invent or substitute a derivation algorithm for production use. 4.2 Key Storage Private keys must not be stored in plaintext. Sensitive key material must be encrypted before persistent storage. Encryption keys must be derived or managed using an approved secure mechanism. Access to decrypted key material must be restricted. Storage files containing sensitive information should use restrictive operating-system permissions. 4.3 Key Usage Prefer opaque key handles over passing raw private keys between modules. Signing operations must be performed by the authorized key-management provider. Private keys must never be included in transaction objects, API responses, or logs. Key access must be denied when the wallet is locked or the session has expired. 4.4 Key Cleanup 

When key material is no longer required:

Clear temporary buffers where practical. Release key handles. Lock the wallet when required. Avoid unnecessary copies of sensitive data. 

JavaScript does not guarantee complete memory erasure. Buffer zeroization is a best-effort mitigation and must not be treated as proof that sensitive data has been completely removed from process memory.

5. Mnemonic and Recovery Phrase Security 

Recovery phrases provide access to wallet funds and must be treated as critical secrets.

Requirements:

Generate phrases using a cryptographically secure and standards-compliant implementation. Validate phrases before recovery. Follow the official BXS mnemonic and derivation specification. Never send recovery phrases to RPC endpoints or third-party services. Never include phrases in logs, analytics, crash reports, or error messages. Never store recovery phrases in browser local storage or session storage. Display recovery phrases only when explicitly required by the user. Require clear user confirmation before revealing or exporting a recovery phrase. 

Recovery operations must validate the phrase and verify the derived account information before accepting the result.

6. Encryption Requirements 6.1 Encryption Algorithm 

The current project design uses:

AES-256-GCM for authenticated encryption. PBKDF2-HMAC-SHA256 for password-based key derivation. A random salt for each derived encryption key. A unique random nonce for every encryption operation. An authentication tag to detect tampering. 

The selected parameters must be reviewed against current security guidance and tested on supported devices.

6.2 Encryption Rules Never reuse an AES-GCM nonce with the same encryption key. Use a new random salt for each independently derived key. Authenticate and verify ciphertext before accepting decrypted data. Reject unsupported encryption envelope versions. Reject malformed or incomplete encryption envelopes. Never silently fall back to weaker encryption settings. Keep encryption metadata versioned for future migrations. 6.3 Password Handling Never store passwords in plaintext. Never log passwords. Do not include passwords in error messages. Require an appropriate password policy. Apply rate limits or delays to repeated unlock failures where appropriate. Do not assume that a strong password alone guarantees wallet security. 

The application must clearly distinguish between password-based encryption and authentication to an external service.

7. Session Security 

The session manager is responsible for controlling access to unlocked wallet operations.

Requirements:

Generate unpredictable session identifiers using a cryptographically secure random generator. Apply an inactivity timeout. Lock the wallet when the session expires. Destroy sessions when the user explicitly locks the wallet. Reject operations using expired or invalid sessions. Avoid exposing session identifiers to the user interface unless strictly necessary. Do not persist bearer session tokens in insecure browser storage. 

Sensitive operations, especially signing, must re-check authorization immediately before execution.

Session expiration and wallet locking must be coordinated to avoid race conditions with ongoing signing operations.

8. Transaction Security 

Every transaction must be validated before signing and broadcasting.

8.1 Input Validation 

Validate:

Sender address. Recipient address. Network identifier. Chain identifier. Transaction type. Amount and asset. Nonce. Fee. Contract destination and calldata, where applicable. 

All amount and fee calculations must use integer base units. Floating-point arithmetic must not be used for financial values.

8.2 Signing Sign only validated transaction data. Require an unlocked wallet and authorized account. Verify that the signing public key corresponds to the expected sender address. Use the official BXS signature scheme. Never expose private key material to transaction-processing modules. 8.3 Broadcasting Broadcast only fully signed and validated transactions. Confirm that the RPC endpoint belongs to the expected network. Do not automatically retry uncertain transaction submissions without checking transaction status. Record transaction identifiers and relevant status information. Clearly report pending, confirmed, failed, and uncertain outcomes. 8.4 User Confirmation 

Before signing, the interface should clearly display:

The selected account. The recipient. The asset and amount. The estimated fee. The selected network. Any contract interaction details. 

The user must be able to review the transaction before authorizing it.

9. Network and RPC Security 

The network layer must:

Use HTTPS for remote production endpoints. Validate the expected network identity. Reject unexpected chain identifiers. Validate RPC response structures. Apply request timeouts and response-size limits. Avoid exposing passwords, private keys, or recovery phrases in RPC requests. Treat RPC responses as untrusted external data. 

Production endpoints must come from trusted configuration.

Example URLs and provisional RPC method names must never be treated as verified BXS infrastructure.

10. Storage Security 

Persistent storage must follow these requirements:

Restrict filesystem permissions. Validate data before reading or writing. Use atomic writes where supported. Avoid unsafe path construction. Protect sensitive records with encryption. Handle corrupted data without silently accepting partial state. Avoid storing secrets in browser local storage. Ensure backup and restore operations preserve data integrity. 

Storage drivers must be reviewed for symlink attacks, concurrent access, interrupted writes, and rollback failures.

11. Backup and Recovery Security 

Backups must be encrypted before export.

The backup process must:

Select approved wallet data. Validate the selected data. Encrypt sensitive information. Include a format version. Export the encrypted payload. 

The restore process must:

Validate the backup format. Check the version and encryption metadata. Decrypt and authenticate the payload. Validate every restored section. Check for conflicts. Apply changes safely. Verify the restored state. 

A failed restore must not leave the wallet in a partially modified state.

Users must be warned that losing both their recovery phrase and any valid backup may result in permanent loss of access to their funds.

12. Logging and Error Handling 

Logs must never contain:

Passwords. Private keys. Recovery phrases. Decrypted keystore data. Session bearer tokens. Sensitive cryptographic material. 

Error messages should provide enough information to diagnose failures without exposing secrets.

Sensitive operations should return standardized error codes and avoid leaking internal cryptographic details.

13. Browser and UI Security 

The browser interface must:

Avoid injecting untrusted HTML. Prefer safe DOM text APIs over unsafe HTML insertion. Avoid embedding secrets in URLs. Avoid storing private keys or recovery phrases in browser storage. Use a restrictive Content Security Policy when deployed as a web application. Prevent unauthorized UI actions while the wallet is locked. Avoid loading unnecessary third-party scripts. Protect against cross-site scripting and clickjacking. 

The UI is not a security boundary. All critical authorization and validation must be enforced in the wallet core.

14. Dependency and Supply Chain Security Use maintained dependencies from trusted sources. Pin and review dependency versions. Audit dependencies for known vulnerabilities. Remove unused packages. Avoid executing untrusted package installation scripts. Review updates before deploying them. Keep a record of dependency changes. 

A successful dependency audit does not prove that the application itself is secure.

15. Security Testing 

Security testing must include:

Cryptographic Tests Randomness and key-generation tests. Encryption and decryption tests. Authentication-tag tampering tests. Wrong-password tests. Invalid envelope tests. Mnemonic validation and recovery test vectors. Wallet Tests Unauthorized key access. Locked-wallet operation rejection. Session expiration. Invalid account recovery. Backup tampering and restore failure. Transaction Tests Invalid recipient addresses. Incorrect network identifiers. Invalid amounts and fees. Sender/signing-key mismatch. Invalid signatures. Malformed serialized transactions. RPC timeout and uncertain broadcast scenarios. Storage Tests Corrupted storage data. Interrupted writes. Concurrent operations. Invalid file permissions. Backup rollback failures. 16. Incident Response 

If a security issue is discovered:

Stop affected operations where possible. Disable unsafe signing or broadcasting functionality. Preserve relevant non-sensitive diagnostic information. Identify the affected components and users. Fix the root cause. Review whether wallet secrets may have been exposed. Communicate required recovery actions to affected users. Release a reviewed security update. 

If private keys or recovery phrases are suspected to be compromised, users must be advised to move funds to a newly generated, secure wallet using a trusted environment.

17. Production Security Checklist 

Before enabling real-money operations, verify all items:

[ ] Official BXS cryptographic specifications are implemented. [ ] Address derivation matches official test vectors. [ ] Mnemonic generation and recovery match official test vectors. [ ] Private keys are protected at rest. [ ] Key access is restricted to authorized operations. [ ] Encryption parameters and nonce handling are reviewed. [ ] Session expiration and locking are tested. [ ] Transaction serialization matches the official protocol. [ ] Signatures are verified and linked to the expected sender. [ ] Network identity is verified before signing and broadcasting. [ ] RPC methods and responses are confirmed against official documentation. [ ] Backup and restore operations are tested for atomicity. [ ] Dependencies have been reviewed. [ ] Automated and integration tests pass. [ ] Independent security review has been completed. [ ] Production deployment and incident-response procedures are documented. 18. Security Status 

This document defines the intended security policy for BX Wallet V3.

It does not represent an independent security audit, cryptographic certification, or guarantee against loss of funds.

Until the official BXS protocol requirements are verified and all production security checks are completed, the wallet must be treated as a development project and must not be used to store or transfer real funds.

