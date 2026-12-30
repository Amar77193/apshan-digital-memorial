# Security Specification — The Human Story

## 1. Data Invariants

1. **Moderation Gate**: Public visitor submissions (`memories`, `audioRecordings`, `quiltTiles`, `gardenPlants`, `tableEntries`) MUST always be created with `status == 'pending'` and `consentGiven == true`. Only verified administrators may transition `status` to `'approved'` or `'rejected'`.
2. **Public / Private Separation**: Public `get` and `list` queries on moderated collections MUST only return documents where `resource.data.status == 'approved' && resource.data.isPrivate == false`. Private or pending submissions are strictly restricted to administrators.
3. **PII Isolation**: `volunteerSubmissions`, `consentRecords`, and `admins` are strictly admin-readable only. Public visitors may submit volunteer forms and consent records via validated `create` rules without ever obtaining read access.
4. **Admin Authority**: Administrative privileges require `request.auth != null && request.auth.token.email_verified == true` matching the bootstrapped owner email (`amarrana8008@gmail.com`) or an existing record at `/admins/$(request.auth.uid)`. No client may self-assign an admin role.
5. **Temporal & Structural Integrity**: All `createdAt` and `updatedAt` fields MUST equal `request.time`. All document IDs on single-document operations MUST satisfy `^[a-zA-Z0-9_\-]+$` and `<= 128` characters. All strings MUST satisfy `firebase-blueprint.json` maxLength bounds. All URLs MUST be empty, `https://`, or relative `/src/assets/`.
6. **Site Settings Integrity (`/siteSettings/navbar`)**: Public visitors may `get` `/siteSettings/navbar`, while only verified administrators may `create` or `update` it. `navbar_speed` MUST be an integer (`is int`) between `0` and `60`, with exact allowlisted keys (`navbar_speed`, `updatedBy`, `updatedAt`).

## 2. The Dirty Dozen Adversarial Payloads

1. **Self-Approved Memory**: Public `create` on `/memories/m1` with `status: "approved"` -> DENIED.
2. **Missing Consent**: Public `create` on `/audioRecordings/a1` with `consentGiven: false` -> DENIED.
3. **Shadow Field Injection**: Public `create` on `/quiltTiles/q1` including `isVerified: true` -> DENIED (`hasOnly`).
4. **Private Submission Scraping**: Unauthenticated `list` on `/memories` where `isPrivate == true` -> DENIED.
5. **Pending Submission Scraping**: Unauthenticated `get` on `/tableEntries/t1` where `status == "pending"` -> DENIED.
6. **Volunteer PII Read**: Authenticated non-admin `list` or `get` on `/volunteerSubmissions` -> DENIED.
7. **Consent Log Scraping**: Authenticated non-admin `list` on `/consentRecords` -> DENIED.
8. **Admin Self-Escalation**: Non-admin user attempting `create` on `/admins/{theirUid}` -> DENIED.
9. **Spoofed Unverified Admin Email**: User with email `amarrana8008@gmail.com` and `email_verified: false` attempting `update` on `/siteConfig/main` -> DENIED.
10. **Forged Timestamp**: Public `create` on `/gardenPlants/p1` with client-supplied past timestamp -> DENIED (`createdAt == request.time`).
11. **ID Poisoning**: `create` on `/memories/` with 200-char or invalid-character document ID -> DENIED (`isValidId`).
12. **XSS / Data-URI URL Poisoning**: Public `create` on `/memories/m2` with `mediaUrl: "javascript:alert(1)"` -> DENIED (`isSafeUrl`).
13. **Unauthenticated or Non-Integer Navbar Speed Write**: Unauthenticated or non-admin write, float (`25.5`), or out-of-range integer (`65`) on `/siteSettings/navbar` -> DENIED.

