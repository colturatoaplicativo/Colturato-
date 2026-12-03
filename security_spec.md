# Security Specification — Controle Rota Pro

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs exclusively to `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. Users can never read, list, create, update, or delete another user's profile, vehicles, shifts, fuel logs, expenses, maintenance items, maintenance logs, vault redemptions, or route plans.
3. All document IDs are validated by `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. Subcollection writes require the parent `/users/{userId}` document to exist (`exists()`).
5. All strings enforce `.size()` bounds; all lists enforce `.size()` bounds and first-element checks; all `createdAt` / `serverCreatedAt` fields are immutable and bound to `request.time`.
6. Every update calls `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)` to block shadow fields.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/users/u1/shifts/s1`
2. Cross-user read by `u2` on `/users/u1/shifts/s1`
3. Cross-user list query by `u2` on `/users/u1/shifts`
4. Spoofed `userId` on create (`/users/u1/shifts/s1` with `data.userId = "u2"`)
5. Unverified email (`email_verified: false`) writing to `/users/u1`
6. Shadow field injection (`isAdmin: true`) on `/users/u1`
7. Oversized ID injection (>128 chars or invalid chars) on `/users/u1/shifts/{id}`
8. Timestamp spoofing (`serverCreatedAt` != `request.time`) on shift create
9. Immutable field mutation (`serverCreatedAt` or `userId` changed on update)
10. Oversized string (>300 chars) in `notes` field on shift/expense
11. Unbounded `stops` array (>50 stops) on `/users/u1/routes/active`
12. Invalid `vehicleId` enum (`"caminhao"`) on shift/fuel create
