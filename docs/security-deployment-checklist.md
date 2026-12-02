# SnegPM Security Deployment Checklist

## Before first production login

- Generate and store new values for:
  - `JWT_SECRET`
  - `ADMIN_PASSWORD`
  - `LDAP_BIND_PASSWORD`
- Keep production secrets outside the repository and restrict read access to operators only.
- Set production origins and URLs to HTTPS only:
  - `CORS_ORIGIN=https://<host>:3030`
  - `NEXT_PUBLIC_API_URL=https://<host>:4000`
  - `COOKIE_SECURE=true`
- Disable automatic schema sync:
  - `DB_SYNCHRONIZE=false`

## TLS and reverse proxy

- Put SnegPM behind a reverse proxy with a valid internal certificate.
- Redirect all HTTP traffic to HTTPS.
- Forward the original client IP to the API for login throttling visibility.
- Do not expose the API directly over plain HTTP on the LAN.

## LDAP / AD

- Use `ldaps://` in `LDAP_URL`.
- Keep `LDAP_REQUIRE_TLS=true`.
- Keep `LDAP_TLS_REJECT_UNAUTHORIZED=true`.
- Use `LDAP_ALLOW_INSECURE=true` only for temporary diagnostics, then remove it.
- Verify the AD bind account has read-only rights:
  - no user creation/deletion
  - no group membership changes
  - no OU modification rights

## Files and uploads

- Keep `UPLOAD_DIR` outside any public web root or shared network folder.
- Restrict NTFS permissions on the upload directory to the service account only.
- Review `UPLOAD_ALLOWED_EXTS`, `UPLOAD_ALLOWED_MIME_PREFIXES`, and `UPLOAD_BLOCKED_EXTS` against your department's actual needs.
- If your environment supports it, run uploaded files through antivirus before business use.

## Recovery actions

- If `JWT_SECRET` is suspected compromised:
  - rotate it immediately;
  - force all users to log in again.
- If `ADMIN_PASSWORD` is suspected compromised:
  - rotate it immediately;
  - audit admin role assignments in the application.
- If `LDAP_BIND_PASSWORD` is suspected compromised:
  - rotate it in AD;
  - update the service secret;
  - review recent LDAP service-account usage in AD logs.
