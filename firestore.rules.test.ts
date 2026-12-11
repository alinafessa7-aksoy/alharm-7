/**
 * Security Rules Dirty Dozen Specification for Al-Haram Al-Makki School System (RBAC v3).
 * Intended for validation with @firebase/rules-unit-testing against Firestore Emulator.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated classes list', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Forged StaffSession with fake credHash', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Privilege escalation role=admin in StaffSession', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-UID StaffSession overwrite', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Listing staffAuth lookup collection as non-admin', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Deputy deleting whole class document', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Deputy modifying staffAccounts or passwords', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Deputy modifying schoolSettings', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Guide accessing unassigned class scores', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Stale StaffSession after password rotation or deactivation', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Shadow field injection on SchoolClass create', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Score update mutating immutable term or updatedByUid', expected: 'PERMISSION_DENIED' },
] as const;
