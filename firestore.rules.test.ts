/**
 * Security Rule Verification Suite for Central de Updates
 * Covers the 12 adversarial payloads defined in security_spec.md.
 * Run against Firebase Emulator Suite (@firebase/rules-unit-testing) when emulator is active.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection:
    | 'projects'
    | 'updates'
    | 'admin_invites'
    | 'site_extensions'
    | 'site_settings'
    | 'report_presets'
    | 'categories'
    | 'update_presets';
  operation: 'create' | 'update' | 'delete' | 'list' | 'get';
  actor: 'unauthenticated' | 'non_admin_verified' | 'unverified_spoofed_admin' | 'verified_admin';
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Update Creation',
    collection: 'updates',
    operation: 'create',
    actor: 'unauthenticated',
    payload: { updateCode: 'SMT.B.C.FA.0846', description: 'Unauthorized insert' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Verified Non-Admin Update Creation',
    collection: 'updates',
    operation: 'create',
    actor: 'non_admin_verified',
    payload: { updateCode: 'SMT.B.C.FA.0847', description: 'Non-admin insert' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Admin Email Spoof',
    collection: 'updates',
    operation: 'create',
    actor: 'unverified_spoofed_admin',
    payload: { updateCode: 'SMT.B.C.FA.0848', description: 'Spoofed unverified email' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Ghost Field Injection (Shadow Update)',
    collection: 'updates',
    operation: 'create',
    actor: 'verified_admin',
    payload: { updateCode: 'SMT.B.C.FA.0849', isOfficialOverride: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned Update (Missing Project)',
    collection: 'updates',
    operation: 'create',
    actor: 'verified_admin',
    payload: { updateCode: 'SMT.B.C.FA.0850', projectId: 'missing_project_id' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Timestamp Spoofing',
    collection: 'updates',
    operation: 'create',
    actor: 'verified_admin',
    payload: { updateCode: 'SMT.B.C.FA.0851', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable Author Tampering',
    collection: 'updates',
    operation: 'update',
    actor: 'verified_admin',
    payload: { authorId: 'different_uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Update Code Regex / Size Overflow',
    collection: 'updates',
    operation: 'create',
    actor: 'verified_admin',
    payload: { updateCode: 'INVALID SPACE <script>', description: 'x'.repeat(1200) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path ID Poisoning',
    collection: 'updates',
    operation: 'create',
    actor: 'verified_admin',
    payload: { docId: 'invalid..id!!', updateCode: 'SMT.B.C.FA.0852' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Blanket Draft Scraping',
    collection: 'updates',
    operation: 'list',
    actor: 'unauthenticated',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Admin Invite PII Scraping',
    collection: 'admin_invites',
    operation: 'list',
    actor: 'non_admin_verified',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-Privilege Escalation',
    collection: 'admin_invites',
    operation: 'create',
    actor: 'non_admin_verified',
    payload: { email: 'attacker@example.com', label: 'Attacker' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Secondary Admin Extension Toggle Escalation',
    collection: 'site_extensions',
    operation: 'update',
    actor: 'verified_admin',
    payload: { enabled: true, activeTheme: 'win95' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Non-Admin Report Preset Creation',
    collection: 'report_presets',
    operation: 'create',
    actor: 'non_admin_verified',
    payload: { name: 'Injected Preset', periodMode: 'all', categories: ['InvalidCat'] },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'Non-Admin Category Creation',
    collection: 'categories',
    operation: 'create',
    actor: 'non_admin_verified',
    payload: { name: 'Injected Cat', slug: 'injected', color: 'emerald' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 16,
    name: 'Non-Admin Update Preset Creation',
    collection: 'update_presets',
    operation: 'create',
    actor: 'non_admin_verified',
    payload: { name: 'Injected Update Preset', descriptionTemplate: 'Fake', category: 'Sistema' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
