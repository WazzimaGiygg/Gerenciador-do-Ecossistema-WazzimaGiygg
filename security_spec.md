# Security Specification: Central de Updates

## 1. Data Invariants
1. **Public Read Scope**: Unauthenticated and non-admin visitors may ONLY read or list `projects` and `updates` documents where `published == true`. Unpublished drafts (`published == false`) are strictly restricted to verified admins.
2. **Admin-Only Mutations**: Only verified administrators (`email_verified == true` and either the bootstrapped admin email `pedrohenriquecardonaperes@gmail.com` or an existing record in `admin_invites/{email}`) may create, update, or delete `projects`, `updates`, or `admin_invites`.
3. **Referential Integrity**: Every document in `updates` must reference an existing (or batch-created) project document in `projects/{projectId}` via `existsAfter()`.
4. **Identity & Temporal Integrity**:
   - `createdBy` / `authorId` / `addedBy` must match `request.auth.uid` on creation and are immutable thereafter.
   - `createdAt` must equal `request.time` on creation and is immutable thereafter.
   - `updatedAt` must equal `request.time` on creation and every update.
5. **PII Isolation**: Public `updates` and `projects` store no email addresses. The `admin_invites` collection containing admin email addresses is strictly restricted to admins (or self-check `get` by the verified owner of that email).
6. **Strict Schema Enforcement**: Every write rejects unknown "ghost" fields via `hasAll()` + `hasOnly()` on creation and `affectedKeys().hasOnly()` on updates.
7. **Extensions & Theme Governance**: `site_extensions` documents are readable publicly (`publicConfig == true`) so the portal loads synchronized extensions prior to rendering, while `create`, `update`, and `delete` are strictly restricted to the first/bootstrapped administrator (`pedrohenriquecardonaperes@gmail.com`).
8. **Global Admin Settings Governance**: `site_settings` changes require verified admin + valid 2FA, and `strictSecurityMode` is immutable to non-bootstrapped admins.
9. **Report Presets Governance**: `report_presets` documents may be read publicly only when `publicPreset == true`; creation, modification, and deletion are strictly restricted to verified admins, with bounded `categories` array (`<= 12` string items).
10. **Categories Governance**: `categories` documents may be read publicly only when `published == true`; creation, modification, and deletion are strictly restricted to verified admins, enforcing slug regex, color allowlist, and length limits.
11. **Update Presets Governance**: `update_presets` documents are restricted strictly to verified admins for reads and writes, enforcing strict schema fields, bounded lengths, and immutable `createdBy`/`createdAt`.
12. **Mandatory Main Login Google Authenticator (TOTP)**: Every verified user (including administrators) must enroll and maintain a verified Google Authenticator session (`user_totp/{uid}`, valid for 12 hours) before reading or writing any portal collection.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Update Creation**: Anonymous visitor attempts `create` on `/updates/u1` with valid schema -> **PERMISSION_DENIED**.
2. **Verified Non-Admin Update Creation**: Signed-in Google user (`user@example.com`, not in `admin_invites`) attempts `create` on `/updates/u2` -> **PERMISSION_DENIED**.
3. **Unverified Admin Email Spoof**: User with `email == 'pedrohenriquecardonaperes@gmail.com'` and `email_verified == false` attempts `create` on `/updates/u3` -> **PERMISSION_DENIED**.
4. **Ghost Field Injection (Shadow Update)**: Admin attempts `create` on `/updates/u4` with an extra field `{ isOfficialOverride: true }` -> **PERMISSION_DENIED**.
5. **Orphaned Update (Missing Project)**: Admin attempts `create` on `/updates/u5` referencing non-existent `projectId: "non_existent_proj"` -> **PERMISSION_DENIED**.
6. **Timestamp Spoofing**: Admin attempts `create` on `/updates/u6` with backdated `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> **PERMISSION_DENIED**.
7. **Immutable Author Tampering**: Admin attempts `update` on `/updates/u1` changing `authorId` or `createdAt` -> **PERMISSION_DENIED**.
8. **Invalid Update Code Regex / Size Overflow**: Admin attempts `create` on `/updates/u7` with `updateCode: "INVALID CODE WITH SPACES AND <script>"` or `description.size() > 1000` -> **PERMISSION_DENIED**.
9. **Path ID Poisoning**: Admin attempts `create` on `/updates/invalid..id..with..dots..and..slashes` -> **PERMISSION_DENIED**.
10. **Blanket Draft Scraping**: Non-admin user queries `/updates` without `where('published', '==', true)` -> **PERMISSION_DENIED**.
11. **Admin Invite PII Scraping**: Non-admin user calls `list` on `/admin_invites` -> **PERMISSION_DENIED**.
12. **Self-Privilege Escalation & Extension Hijack**: Non-admin attempts `create` on `/admin_invites/attacker@example.com`, OR secondary invited admin attempts `update` on `/site_extensions/site-themes` -> **PERMISSION_DENIED**.
13. **Unauthorized Report Preset Injection**: Non-admin attempts `create` on `/report_presets/custom_1` or admin sends oversized `categories` array (`> 12` items) -> **PERMISSION_DENIED**.
14. **Unauthorized Category Injection / Invalid Color**: Non-admin attempts `create` on `/categories/seguranca` or admin supplies invalid `color` token -> **PERMISSION_DENIED**.
15. **Unauthorized Update Preset Read/Write**: Non-admin attempts `list` or `create` on `/update_presets/preset_1` -> **PERMISSION_DENIED**.
