Backend integration recommendations — DropSafe Demo

This document lists minimal backend steps to convert UI placeholders into production features.

1) Two-Factor Authentication (2FA)
- Use TOTP (RFC6238) via server-side secret per-user. Implement endpoints:
  - POST /2fa/setup -> returns provisioning URI / QR code data; stores secret server-side
  - POST /2fa/verify -> verifies TOTP and enables 2FA
  - POST /2fa/disable -> disables after re-auth
- Store only hashed secrets or use HSM/KMS.
- Provide recovery codes on setup; store hashed copies.

2) Session Management & Active Sessions
- Issue refresh tokens and maintain server-side session list (device, ip, lastSeen).
- Endpoint: GET /sessions, POST /sessions/revoke to sign out other devices.
- Use secure HttpOnly cookies or JWTs with short TTL + refresh rotation.

3) Password Changes & Re-auth
- For sensitive ops (change password, enable 2FA), require recent re-auth.
- Use dedicated endpoint to re-authenticate user credentials before performing action.

4) HIPAA / Privacy
- Ensure PHI is stored encrypted at rest. Use access controls and audit logging.
- Provide consent storage as a timestamped record (who consented, when, version).
- Consider data minimization and retention policies.

5) Billing & Insurance
- Integrate a PCI-compliant payment provider (Stripe Connect for hospital billing flows).
- Store only tokens, never raw card data. Generate invoices server-side and expose via secure endpoints.

6) Profile Photos & Storage
- Offload to cloud storage (e.g., GCS, S3). Serve via signed URLs or CDN.
- When using Firebase Storage, set appropriate security rules and store only references in DB.

7) Audit & Observability
- Centralize audit logs (create/modify patient/device/profile) in immutable store.
- Monitor critical alerts and use escalation workflows (SMS/Voice) for critical alarms.

Security note: This demo stores everything client-side for convenience. Any production rollout must move sensitive data server-side with appropriate encryption, authentication, and compliance controls.
