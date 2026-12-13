# Matcare Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Account Ownership**: Every profile and subcollection document (`/users/{userId}/*`) is strictly owned by `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`).
2. **Identity Integrity**: Every document's `uid` or `userId` field must match both the path `{userId}` and `request.auth.uid`, and remains immutable after creation.
3. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must equal `request.time`; `createdAt` is immutable on update.
4. **No Shadow Fields or Oversized Payloads**: Every collection validates `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and strict string `.size()` / array `.size()` limits.
5. **No Blanket List Scraping**: `allow list` is scoped to the authenticated owner (`isVerifiedOwner(userId)`).

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1`
2. Cross-user read of `/users/u2/vitalLogs/v1` while signed in as `u1`
3. Unverified email write to `/users/u1` (`email_verified: false`)
4. UID spoofing on create: writing `userId: "u2"` inside `/users/u1/kickSessions/k1`
5. Shadow field injection on `/users/u1`: adding `isAdmin: true` or `role: "admin"`
6. Oversized document ID (>128 chars or containing slashes/special chars)
7. Oversized `AiMessage.content` (>8000 chars)
8. Unbounded `SymptomLog.symptoms` array (>10 elements)
9. Forged client `createdAt` timestamp not equal to `request.time`
10. Mutating immutable `uid` or `createdAt` during `update`
11. Invalid `VitalLog.kind` enum value (e.g. `"arbitrary"`)
12. Creating an `Appointment` without required `title` or `dateISO`
