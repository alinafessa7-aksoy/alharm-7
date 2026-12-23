/**
 * Security Rules Dirty Dozen Specification for Al-Haram Al-Makki School System (RBAC v4).
 * Intended for validation with @firebase/rules-unit-testing against Firestore Emulator.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated classes list', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Forged StaffSession with fake credHash', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Privilege escalation role=admin in StaffSession or StaffAccount', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-UID StaffSession overwrite or forged username/displayName', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Listing staffAuth lookup collection as non-admin/non-deputy', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Deputy modifying or deleting protected admins/{uid} owner record', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Teacher modifying unassigned subject or student notes', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Guide or teacher modifying scores in a locked term', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Guide or teacher accessing unassigned class scores', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Stale StaffSession after password rotation or deactivation', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Audit log role spoofing (teacher/guide writing actorRole=admin)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Shadow field injection or mutating immutable term/createdAt/updatedByUid', expected: 'PERMISSION_DENIED' },
] as const;
