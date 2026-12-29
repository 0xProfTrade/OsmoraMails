# Signed OsmoMailer profiles

Sharing is off by default. In Settings → Profile, the owner of an active primary
personal mailbox can publish their name, email, full stored avatar and plan.
The owner's explicit consent is stored in object storage by user ID and address.
Turning sharing off stops full-profile lookups. Cached cards expire after five minutes;
copies that others have saved cannot be recalled. The official founder explicitly
publishes `dev@osmora.asia` on the official installation.

The server posts `{"email":"person@example.org"}` to `/api/profile/public` on
the configured HTTPS origin for that address's domain. Lookups disclose that
address to that server. Unknown domains have no automatic discovery. Redirects
are refused. An opted-in address returns `{payload, signature}`. The signature
is ECDSA P-256/SHA-256 over the UTF-8 payload string, in base64 P1363 format.
This authenticates public data; it does not encrypt it or verify a message's From
header. Only a valid signature under the pinned official key for an exact
`@osmora.asia` address earns the blue seal. A peer cannot confer Enterprise.

With `PROFILE_PUBLIC_AVATARS=true`, active personal mailboxes publish their
full stored avatar independently of full-profile consent. The official server
also signs membership for active `@osmora.asia` addresses without photos.
The public response omits private names and plans (empty name and null plan).
Secondary addresses use only their own photo. No aliases or shared mailboxes
are published. Leave the option unset to require consent for all sharing.

## Connecting installations

Use a different P-256 key pair for each installation. Keep the base64 DER PKCS#8
private key in a server secret named `PROFILE_SIGNING_KEY`. Share only the base64
DER SPKI public key with peer administrators through a trusted channel. For example,
in a private directory outside the source tree:

```sh
umask 077
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:prime256v1 -out profile.pem
openssl pkcs8 -topk8 -nocrypt -in profile.pem -outform DER | openssl base64 -A | npx wrangler secret put PROFILE_SIGNING_KEY --name YOUR_WORKER
openssl pkey -in profile.pem -pubout -outform DER | openssl base64 -A
```

On each receiving installation set `PROFILE_PEERS` to a JSON map, for example
`{"example.org":{"origin":"https://mail.example.org","key":"BASE64_SPKI"}}`.
For mutual display, configure each side with the other's domain and key. Only
trust servers authorized by the domain owner. `osmora.asia` is built in.
The public lookup never returns a directory, login tokens or mailbox access.
Missing keys or invalid signatures do not block deployment or email delivery.
