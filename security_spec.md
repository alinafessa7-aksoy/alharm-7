# Security Specification & Data Invariants (RBAC v3)

## 1. Data Invariants
1. **Admin-Only Supervisor Operations**: Only verified Google-authenticated admins (`alinafessa7@gmail.com` or `/admins/{uid}`) can create/update/delete `staffAccounts`, `staffAuth`, `admins`, `schoolSettings`, or delete whole `/classes/{classId}`.
2. **Deputy ("الوكيل") Near-Admin Academic Scope**: Active deputies verified via `/staffSessions/{uid}` + `/staffAccounts/{accountId}` can read all classes, subjects, students, scores, and `schoolSettings`, create/update classes, subjects, and students, delete subjects/students, and record scores across all classes—but cannot delete whole classes, manage staff accounts/passwords, or modify `schoolSettings`.
3. **Guide ("مرشد الصف") Strict Class Isolation**: Active guides can read and write `scores` ONLY for classes listed in `staffAccounts/{accountId}.assignedClassIds`, and cannot modify classes, subjects, students, staff accounts, or settings.
4. **Hashed Credential Verification**: Plaintext passwords are never stored in Firestore. `/staffAuth/{credHash}` is keyed by the SHA-256 hex digest of normalized username + password (`allow list: if isAdmin()`), and `/staffSessions/{uid}` creation requires matching `credHash == staffAccounts/{accountId}.currentCredHash`, `active == true`, and `role in ['deputy', 'guide']`.
5. **Instant Revocation**: Changing a password (rotating `currentCredHash`) or setting `active = false` in `staffAccounts/{accountId}` immediately invalidates every active `staffSessions/{uid}` on the server.
6. **Immutable Audit & Strict Schema**: All writes enforce `hasAll` / `hasOnly`, bounded strings/arrays, server `request.time` timestamps, and immutable `createdAt`, `studentId`, and `term`.

## 2. Dirty Dozen Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read/list on classes**: `getDocs(collection(db, 'classes'))` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Anonymous user spoofing a StaffSession without valid credHash**: `setDoc(doc(db, 'staffSessions', anonUid), { role: 'deputy', credHash: '0'.repeat(64), ... })` -> `PERMISSION_DENIED` (`staffAuth` lookup missing).
3. **Privilege escalation inside StaffSession**: Guide tries `setDoc(doc(db, 'staffSessions', uid), { role: 'admin', ... })` -> `PERMISSION_DENIED` (`role in ['deputy', 'guide']` fails).
4. **Cross-user session hijacking**: Guide A writes `/staffSessions/{otherUid}` -> `PERMISSION_DENIED` (`isOwner(uid)` fails).
5. **Scraping staffAuth list as deputy/guide**: `getDocs(collection(db, 'staffAuth'))` as non-admin -> `PERMISSION_DENIED` (`allow list: if isAdmin()`).
6. **Deputy trying to delete a whole class**: `deleteDoc(doc(db, 'classes', 'c1'))` as deputy -> `PERMISSION_DENIED`.
7. **Deputy trying to create/modify a staffAccount or password**: `setDoc(doc(db, 'staffAccounts', 'acc1'), ...)` as deputy -> `PERMISSION_DENIED`.
8. **Deputy trying to overwrite schoolSettings**: `setDoc(doc(db, 'schoolSettings', 'main'), ...)` as deputy -> `PERMISSION_DENIED`.
9. **Guide trying to read/write scores in unassigned class**: `getDocs(collection(db, 'classes/c2/scores'))` when guide is assigned only `['c1']` -> `PERMISSION_DENIED`.
10. **Deactivated/password-rotated session reuse**: Existing `staffSessions/{uid}` reading `/classes/c1` after Admin sets `active: false` or rotates `currentCredHash` -> `PERMISSION_DENIED`.
11. **Shadow/ghost field injection**: Creating `classes/c1` with extra `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` check).
12. **Score term mutation / spoofed updatedByUid**: Updating `scores/st1_first` changing `term: 'last'` or `updatedByUid: 'other'` -> `PERMISSION_DENIED`.
