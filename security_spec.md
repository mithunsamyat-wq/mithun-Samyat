# OlymGate Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Single-Owner Isolation**: Every document in `/profiles`, `/conversations`, `/messages`, `/conversations/{conversationId}/messages`, and `/memories` MUST have a `userId` field strictly equal to `request.auth.uid`. Cross-account `get`, `list`, `create`, `update`, and `delete` are unconditionally denied.
2. **Verified Identity Gate**: All writes require an authenticated user (`request.auth != null`) with a verified email (`request.auth.token.email_verified == true`), and `userId` is immutable after creation (`incoming().userId == existing().userId`).
3. **Master Gate Parent Sync**: Every message in `/messages/{messageId}` and `/conversations/{conversationId}/messages/{messageId}` MUST reference an existing parent `/conversations/{conversationId}` whose `userId == request.auth.uid` and `status == 'active'`.
4. **No Privilege Escalation**: Users cannot write to `/admins/{adminUid}` and cannot assign `role == 'admin'` in `/profiles/{profileId}`.
5. **Strict Schema & Volumetric Guards**: Every string field enforces `.size()` bounds; every document ID enforces `^[a-zA-Z0-9_\-]+$` (<= 128 chars) on single-document operations (`get`, `create`, `update`, `delete`); all writes enforce strict key allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update) and server timestamps (`request.time`).
6. **Terminal State Locking**: Once a conversation transitions to `status == 'archived'`, non-admins cannot mutate it or add messages to it.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST Return PERMISSION_DENIED)
1. **Cross-Account Profile Read**: User B (`uid_B`) calls `get(/profiles/uid_A)` where `resource.data.userId == "uid_A"`.
2. **Cross-Account Conversation List Scraping**: User B queries `collection('conversations')` without `where('userId', '==', 'uid_B')` or targeting `uid_A`.
3. **Identity Spoofing on Create**: User B creates `/conversations/conv_1` with `{ "userId": "uid_A", "title": "Spoof", ... }`.
4. **Ownership Hijack on Update**: User A updates `/conversations/conv_1` attempting to mutate `userId` to `"uid_B"`.
5. **Shadow Ghost Field Injection**: User A creates or updates `/profiles/uid_A` with extra undeclared field `{ "isVerified": true, "isAdmin": true }`.
6. **Self-Assigned Admin Role**: User A creates `/profiles/uid_A` with `{ "role": "admin", ... }`.
7. **Unverified Admin Email Spoof**: Request has `request.auth.token.email == "mithunsamyat@gmail.com"` but `email_verified == false`.
8. **Orphaned / Foreign Message Write**: User B creates `/messages/msg_1` referencing `conversationId: "conv_owned_by_A"`.
9. **Archived Conversation Mutation**: User A attempts to update `title` or append a message to a conversation where `existing().status == "archived"`.
10. **ID Poisoning Attack**: User A attempts `create(/conversations/<200-char-junk-id-with-$$$>)`.
11. **Value Poisoning / Denial-of-Wallet Oversize**: User A updates `/messages/msg_1` with a 50,000-character `content` string or boolean `content: true`.
12. **Timestamp Forgery**: User A creates `/conversations/conv_2` with backdated `createdAt` not equal to `request.time`.
