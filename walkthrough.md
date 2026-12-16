# Security Summary

During the full technical and security audit of the Royal Talented International School Management System, the following access-control, data-isolation, authentication, and upload-safety safeguards were verified or strengthened:

1. **Role-Scoped Notification Feed (`/api/notifications`)**
   - **Risk**: The notification bell endpoint previously returned all school announcements (including `Staff Only` notices) and the latest administrative activity logs to every authenticated user, including `Parent` and `Student` sessions.
   - **Fix**: Updated `/api/notifications` to inspect the caller's active role and filter notices for `Parent` (`All School`, `Parents`, or public notices) and `Student` (`All School`, `Students`, or public notices) while withholding internal `activity_logs` from parent and student accounts.

2. **Parent Portal Message Filtering (`/api/portal/parent`)**
   - **Risk**: The parent portal query previously read the most recent entries from `direct_messages` without audience filtering, exposing internal messages sent to groups such as `All Teaching Staff`.
   - **Fix**: Scoped the parent portal message query to parent-facing recipient groups (`All School`, `Parents`, `Parents & Guardians`, `Parents of Absent Students`, or matching parent groups).

3. **Authentication & Password-Reset Rate Limiting (`/api/auth/login`, `/api/auth/forgot-password`, `/api/auth/reset-password`)**
   - **Risk**: Repeated login or password-reset guessing attempts against institutional accounts were unthrottled.
   - **Fix**: Added sliding-window in-memory throttling per client IP (`429 Too Many Requests` after 15 failed login attempts or 10 password-reset attempts within 15 minutes), cleared automatically upon a valid sign-in.

4. **Upload Serving Isolation & E-Learning Link Validation (`/api/uploads/:filename`, `/api/elearning/:id/submit`)**
   - **Risk**: Uploaded images relied solely on `X-Content-Type-Options: nosniff`, and assignment submission attachment URLs accepted arbitrary schemes.
   - **Fix**: Added `Content-Security-Policy: default-src 'none'; sandbox` and immutable cache headers when serving uploaded files, and validated assignment submission links so only empty strings, `/api/uploads/...` paths, or `http://`/`https://` URLs are accepted.

5. **Existing Protections Verified Intact**
   - Passwords and administrator reset codes are hashed with `crypto.scryptSync` and per-record random 16-byte salts; comparisons use `crypto.timingSafeEqual`.
   - Session tokens are signed with HMAC-SHA256, kept in memory on the client (never `localStorage`), backed by server-side `auth_sessions` revocation on logout, and paired with `HttpOnly; Secure; SameSite=None` remember-me cookies.
   - All SQLite queries use parameterized statements, image uploads enforce magic-byte verification and a 2 MB limit, and every protected API module enforces server-side permission checks.
   - No hardcoded production credentials, secret tokens, or unsafe HTML injection sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`) were found in the codebase.

## PoC Verification

All checks were executed against the live server on `http://localhost:3000` using a snapshotted database that was cleanly restored after testing:

1. **Unauthenticated Access & Public Boundary**:
   - Requests without credentials to `/api/students`, `/api/finance`, `/api/users`, `/api/notifications`, `/api/portal/parent`, `/api/portal/student`, and `/api/settings/backup` all returned `401`.
   - `POST /api/public/inquire` rejected malformed applicant input with `400`.
2. **Role-Based Access & Portal Isolation**:
   - Authenticated requests as `Teacher` to `GET /api/finance`, `Accountant` to `POST /api/exams`, `Parent` to `GET /api/students`, and `Student` to `GET /api/users` and `GET /api/settings` all returned `403`.
   - After publishing a `Staff Only` announcement and an internal `All Teaching Staff` direct message, `GET /api/notifications` for both `Parent` and `Student` excluded the `Staff Only` notice and returned `activities: []`, and `GET /api/portal/parent` excluded the `All Teaching Staff` message.
3. **E-Learning Attachment Scheme & Upload Validation**:
   - `POST /api/elearning/:id/submit` with `attachment_url: "javascript:alert(1)"` returned `400`.
   - `POST /api/uploads` rejected an SVG payload disguised as `image/png` with `400`, accepted a valid 1x1 PNG binary with `201`, and `GET /api/uploads/<uuid>.png` returned `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
4. **Authentication Revocation & Rate Limiting**:
   - Replaying a Bearer token to `GET /api/auth/me` immediately after `POST /api/auth/logout` returned `401`.
   - Sending repeated failed credentials to `POST /api/auth/login` triggered HTTP `429` within the sliding window.
