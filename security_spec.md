# YouTube Hi-Fi Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Every unmatched Firestore path is denied for both read and write.
2. **PII Isolation**: `/users/{userId}` stores the user's `email`. Blanket `list` on `/users` is strictly forbidden (`allow list: if false;`), and `get`/`create`/`update`/`delete` are restricted strictly to the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
3. **Master Gate Relational Sync**: Every subcollection document under `/users/{userId}/(history|liked|watchLater|subscriptions)/{docId}` requires the parent `/users/{userId}` document to exist and belong to `request.auth.uid` on single-doc operations (`get`, `create`, `update`, `delete`).
4. **Immutable Ownership & Timestamps**: `uid`, `email`, `videoId`/`channelId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Key Allowlists & Volumetric Bounds**: No shadow/ghost fields allowed; every string and number is bounded verbatim to `firebase-blueprint.json`.
6. **Secure List Queries**: Every `allow list` on subcollections explicitly validates `resource.data.uid == request.auth.uid` without `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Unauthenticated Profile Read**: Unauthenticated client reads `/users/alice123`.
2. **Cross-User PII Snooping**: Authenticated verified user `bob456` reads `/users/alice123`.
3. **Blanket Users Collection Scrape**: Verified user `bob456` calls `list` on `/users`.
4. **Unverified Email Spoof Write**: Authenticated user `alice123` with `email_verified: false` writes `/users/alice123`.
5. **Shadow Field Injection on Profile**: Verified `alice123` creates `/users/alice123` with extra ghost field `isAdmin: true`.
6. **Owner UID Spoofing in Subcollection**: Verified `alice123` creates `/users/alice123/liked/dQw4w9WgXcQ` with `uid: "bob456"`.
7. **Orphaned Subcollection Write (Master Gate Bypass)**: Verified `alice123` writes `/users/alice123/history/dQw4w9WgXcQ` before `/users/alice123` exists.
8. **Path ID Poisoning**: Verified `alice123` creates `/users/alice123/history/bad$id!@#` or a 200-character document ID.
9. **Client Timestamp Forgery**: Verified `alice123` creates `/users/alice123/history/dQw4w9WgXcQ` with a backdated client timestamp instead of `request.time`.
10. **Immutable Field Tampering on Update**: Verified `alice123` updates `/users/alice123/history/dQw4w9WgXcQ` changing `createdAt` or `videoId`.
11. **Value Poisoning (Oversized String / Invalid Type)**: Verified `alice123` updates `/users/alice123/history/dQw4w9WgXcQ` setting `title` to a 500-char string or `watchedSeconds: -50`.
12. **Cross-Tenant List Query Bypass**: Verified `bob456` lists `/users/alice123/history` or lists without matching `resource.data.uid == request.auth.uid`.
