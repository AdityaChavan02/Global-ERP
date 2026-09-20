# Encrypted chat - design plan

Status: PLANNED, not started. Queued from the 2026-09-04 PMG request
("all this chat is encrypted end to end, for the outside world, to be safe
like WhatsApp and Signal or Telegram"). Deliberately kept out of the
`feat/pmg-portal` branch - this is a security workstream that has to be
built carefully, not folded into a UI batch.

## DECISION (user, 2026-09-08)

**Build Option A: encrypted in transit and at rest, server holds the key.**
Not true end-to-end. The user chose "encrypted in transit/at rest
(option A/B)" over full E2E, so the server (and the AI copilot, search,
moderation, compliance) keeps working.

- TLS in transit is already in place.
- Add at-rest encryption of `chat_messages.body` (and any other plaintext
  message columns) with an app-held / KMS-held key - see "Interim" at the
  bottom of this doc, which is now the actual plan, not a stopgap.
- **The UI must say "encrypted", never "end-to-end"** - the server can read
  plaintext, so the stronger claim would be false (standing rule from the
  exec prompt).
- Options B and C (per-conversation or full Double-Ratchet E2E) are out of
  scope unless the user revisits the decision. The reference build for C is
  kept below for the record only.

Phase I in the execution plan is now: implement Option A per this decision.

## What "end to end" has to mean here

The server (Render API + Supabase Postgres) must never be able to read
message plaintext. That rules out the current model, where the chat
controller stores message bodies as plain text columns and the AI copilot
reads them. Anything short of that is "encrypted in transit / at rest",
which is worth doing but must not be called end-to-end.

Decide explicitly which of these the product actually wants, because they
are very different builds:

| Option | Server sees plaintext? | AI copilot on channel history? | Effort |
|---|---|---|---|
| A. TLS + column encryption (server holds key) | yes | yes | small |
| B. E2E for direct messages only, channels stay server-readable | DMs no, channels yes | channels only | medium |
| C. Full E2E for DMs and channels | no | no (or opt-in per channel) | large |

The Signal/WhatsApp comparison implies C. But C breaks server-side search,
the AI copilot over chat, moderation, and compliance/legal hold. Most
internal company tools land on B, sometimes A. This decision is the
gate - do not start building until the user picks.

## Current state (what exists today)

- `rag_backend` chat routes: `src/routes/*chat*`, channel + message tables
  in `schema.prisma` (message `body` is a plain `text` column).
- `Frontend/src/app/components/channels/ChannelsPage.tsx` +
  `chat.tsx` render history from the API.
- The AI copilot indexes / reads channel messages (RAG). Any E2E option
  above A removes that capability for encrypted scopes.
- Auth is JWT access/refresh cookies. No per-device identity today.

## Design for Option C (full E2E) - the reference build

### Identity and keys
- Each **user** gets a long-term identity key pair (Ed25519 for signing,
  X25519 for DH). Generated **client-side** on first login on a device.
- Private keys never leave the device. Stored in IndexedDB wrapped with a
  key derived (Argon2id / PBKDF2-SHA512, >= 600k iters) from a passphrase
  the user sets, or from a WebAuthn/passkey PRF extension where available.
- Public keys (identity + signed prekeys + a batch of one-time prekeys)
  are uploaded to a new `key_bundle` table. The server stores and serves
  them but cannot use them to decrypt anything.
- Multi-device: each device is its own key set; a user's devices are a
  list of public bundles. A message to a user is encrypted to each of
  their devices (sender-fanout), as Signal does.

### Session establishment
- Use the **X3DH** handshake (or the `libsignal` WASM build if we accept
  the dependency and its licence) to derive an initial shared secret from
  identity + prekeys.
- Ratchet with the **Double Ratchet** so each message has a fresh key and
  past keys cannot decrypt future messages (and vice versa).
- For **channels** (group chat): sender-keys model - each member has a
  per-channel sending key distributed pairwise via the 1:1 sessions;
  rotate on membership change.

### Message flow
1. Sender encrypts plaintext with the current ratchet/sender key
   (XChaCha20-Poly1305 or AES-256-GCM). Output: ciphertext + header
   (ratchet pubkey, counters) + per-recipient encrypted key.
2. `POST /api/chat/messages` stores only: channel/DM id, sender id,
   ciphertext blob, header, timestamp, and a server-computed monotonic
   sequence. No plaintext, no searchable fields.
3. Recipients pull ciphertext, decrypt locally, cache plaintext in
   IndexedDB for their own history/search.
4. Delivery/read receipts and typing indicators are metadata - either
   leave them plaintext (accepted metadata leakage, like Signal) or
   encrypt them too.

### What the server still does
- Auth, routing, storage of ciphertext, key-bundle distribution,
  membership, push notifications (content-less), rate limiting, abuse
  signals from metadata only.

### What breaks and needs a decision
- **AI copilot over chat**: gone for encrypted scopes. Option: a
  client-side "share to copilot" that decrypts and sends selected messages
  to the AI explicitly.
- **Search**: client-side only, over the local decrypted cache. New device
  = no history until backfilled from another device (encrypted
  device-to-device sync) or from a user-held backup.
- **Moderation / legal hold / audit**: the audit log can record that a
  message was sent (metadata) but not its content. If compliance needs
  content, that is fundamentally at odds with E2E - escalate to the user.
- **Account recovery**: lose all devices + passphrase = lose history.
  Need a documented recovery story (recovery code, or a user-exported
  encrypted backup).

### Schema additions (sketch, not final)
```
model DeviceKeyBundle {
  id            String   @id @default(cuid())
  userId        String
  deviceId      String
  identityKey   Bytes    // X25519 public
  signingKey    Bytes    // Ed25519 public
  signedPreKey  Bytes
  signedPreKeySig Bytes
  createdAt     DateTime @default(now())
  @@unique([userId, deviceId])
}
model OneTimePreKey {
  id        String  @id @default(cuid())
  userId    String
  deviceId  String
  preKey    Bytes
  used      Boolean @default(false)
}
// chat_messages: drop `body`, add `ciphertext Bytes`, `header Json`, `seq BigInt`
model MessageKey {          // per-recipient wrapped message key
  messageId  String
  recipientDeviceId String
  wrappedKey Bytes
  @@id([messageId, recipientDeviceId])
}
```
RLS: key bundles readable by any authenticated user (public keys);
one-time prekeys claimable transactionally; ciphertext rows readable only
by channel/DM members (existing pattern).

### Crypto library options
- `libsignal` (official, WASM) - correct, audited, but a heavy dep and
  build integration; check licence for commercial internal use.
- `@matrix-org/olm` (Olm/Megolm) - similar model, also audited.
- Hand-rolled with `libsodium-wrappers` (X25519 + XChaCha20-Poly1305 +
  BLAKE2b KDF) - smallest dep, but we then own the ratchet implementation
  and its bugs. **Not recommended** for the first version.

## Recommended path

1. **User decides A / B / C** (this is the blocker).
2. If B or C: spike `libsignal` WASM in a throwaway branch, prove X3DH +
   Double Ratchet for a 1:1 DM end to end with two browser profiles.
3. Schema migration for key bundles + ciphertext columns (new tables +
   nullable `ciphertext`, dual-write during rollout, then drop `body`).
4. Client: key generation + passphrase unlock + IndexedDB storage +
   encrypt/decrypt in the send/receive path. Feature-flag it per channel
   ("this conversation is now encrypted").
5. Migrate: new messages encrypted; old plaintext history stays as-is or
   is client-side re-encrypted per user.
6. Document the recovery story and the copilot/search/compliance
   trade-offs for end users.
7. Independent security review before it ships as "end to end encrypted".

## Interim (safe to do now, not E2E)

Option A as a stopgap: encrypt `chat_messages.body` at rest with a
KMS-held key (Supabase Vault / an app-held key from env), keep TLS in
transit. Label the UI "encrypted", never "end-to-end". This does not need
any of the above and can ship on a normal branch.
