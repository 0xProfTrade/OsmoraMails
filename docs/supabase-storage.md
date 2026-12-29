# Encrypted Supabase Storage with D1

Keep `DATABASE_URL` unset on Workers. The application keeps its live tables in
D1, including messages and chats. Database backups are application JSON exports;
they refer to files by key. Keep both the bucket and the encryption key for recovery.

Use a private bucket. Set `OSMORA_MAILS_STORAGE=s3`, `S3_ENDPOINT_URL` to the
HTTPS Storage endpoint ending in `/storage/v1/s3`, `S3_BUCKET`, `S3_REGION`,
`S3_ACCESS_KEY_ID` (project ref), `S3_SECRET_ACCESS_KEY` (anon key) and
`S3_SESSION_TOKEN` (a signed JWT for a dedicated identity with bucket-specific
RLS). Renew the JWT before expiry. Never pass a service role or signing key
to the client. Configure `OSMORA_BACKUP_KEY` as a secret containing 32 random
bytes in base64. Keep an independent, protected recovery copy. Replacing this
key without re-encrypting the bucket makes old files unreadable.

Path-style S3 stores AES-256-GCM encrypted content and metadata; logical key
paths, timestamps and approximate sizes remain visible to storage operators.
This is at-rest encryption, not end-to-end messaging. The app decrypts files
for authorized requests and intentionally serves shared photos publicly.
`objects/` holds manifests and small objects, `parts/` holds encrypted 8 MiB
chunks, and `uploads/` holds pending multipart state. Do not delete chunks
by age. An interrupted upload or replaced part can leave unreferenced chunks.

Before cutover, use the application's backup exporter, decrypt and test restore
in isolation, and copy each logical file via `SealedBucket.put` preserving
metadata. Compare SHA-256 after decryption and recheck source changes. A raw
bucket copy cannot be read by this adapter. Keep the original bucket until
recovery is verified. To revert after new writes, reconcile changes through
the adapter before switching back to R2. Scheduled backups use the same
storage as all other files; retain independent recovery copies off-host.
