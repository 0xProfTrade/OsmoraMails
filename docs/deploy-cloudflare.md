# Deploying Osmora-Mails to Cloudflare

Deploy Osmora-Mails to Cloudflare Workers, then connect your domain. For other platforms, see [Docker](deploy-docker.md) or [Vercel](deploy-vercel.md).

## Prerequisites

- A domain that uses Cloudflare DNS.
- A Paid Workers plan, only if you send through Cloudflare Email Sending. Resend and Amazon SES are alternatives for sending and receiving ([providers](providers.md)).

## Deploy to Cloudflare

### 1. Create `CF_TOKEN`

`CF_TOKEN` is a scoped Cloudflare API token that Osmora-Mails uses while it runs.

Quickest way: [create the token with the permissions already filled in](https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%225df633d6b41c42bcaf5b4a62b9d14b64%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22dc44f27f48ab405392a5f69fe822bd01%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22e4589eb09e63436686cd64252a3aebeb%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22c4df38be41c247b3b4b7702e76eadae0%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%2279b3ec0d10ce4148a8f8bdc0cc5f97f2%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%223030687196b94b638145a3953da2b699%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%224755a26eedb94da69e1066d98aa820be%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22c8fed203ed3043cba015a93ad1616f1f%22%2C%22type%22%3A%22read%22%7D%5D&name=Osmora-Mails-runtime), then pick the domains it covers. Or follow the manual steps:

1. In Cloudflare, open **Manage Account → Account API Tokens** and create a token.
2. In the policy, select **Specified Domains** and pick every domain you plan to connect.
3. Add these permissions:

   | Permission | Access |
   | --- | --- |
   | DNS & Zones → DNS (lets setup replace conflicting MX records after you confirm) | Edit |
   | DNS & Zones → Zone | Read |
   | DNS & Zones → Zone Settings | Edit |
   | Email & Messaging → Email Routing Rules | Edit |

4. To send mail through Cloudflare, add a second policy for **Entire Account** with **Email & Messaging → Email Sending: Edit**.
5. To use [video calls](calls-cloudflare.md), add **Account → Cloudflare Realtime: Edit** to the same token (as an account policy). The prefilled link above does not include it.
6. To send through Cloudflare, open **Compute → Email Service → Email Sending**, buy a Paid Workers plan if you have none, then select **On-board domain** and follow the prompts.

TODO: The README also lists "DNS Settings: Edit" and "Email Routing Addresses: Edit". Are they required?

Copy the token secret only. Do not add `Bearer` and do not use the token ID. The token must belong to the same account as your domains.

### 2. Deploy the app

1. Click the button and sign in if asked.

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/0xProfTrade/OsmoraMails)

2. Choose the account that owns your domain.
3. Set the app name to exactly `osmora-mails`. **Do not rename it.**
4. Add `CF_TOKEN` when asked for runtime variables or secrets. It differs from the token Cloudflare uses to deploy.
5. Start the deployment and wait for it to finish.

### 3. Complete setup

To use another database than D1, first set `DATABASE_URL` (and `DATABASE_DRIVER` if it cannot be guessed) as a Worker variable or secret (see [databases](databases.md)).

1. Open your Worker URL. Go to `/setup` if you are not redirected.
2. Let Osmora-Mails check the configuration and initialize the empty database.
3. Create the first admin account.

### 4. Connect your domain

1. Enter your domain.
2. Wait while Osmora-Mails enables Email Routing and writes the routing and sending DNS records.
3. Choose the address of your first mailbox and finish.
4. Send a test message to the new address and check the inbox.

If you set up DKIM and DMARC records for Cloudflare sending, open **Admin → Domains** and expand the domain.

## Add more domains

Open **Admin → Domains → New domain**, enter the hostname and choose the receiving service.

| Service | What happens |
| --- | --- |
| Cloudflare | Osmora-Mails configures Email Routing and Email Sending |
| Resend or Amazon SES | Add the credentials, then run setup on the domain page ([providers](providers.md)) |

Every domain still needs `CF_TOKEN`, because Cloudflare manages its DNS. For Resend or SES **receiving**, first set `APP_URL` to the app's public HTTPS address.

## Deploy with an AI coding agent

Paste the prompt below into an agent with terminal access. Give it your account ID and **two separate tokens** through its secret input. Never put them in a public chat, repository or committed file.

| Token | Used as | Permissions |
| --- | --- | --- |
| Deployment | `CLOUDFLARE_API_TOKEN` (Wrangler) | On the target account: Workers Scripts Edit (or Workers Admin), D1 Edit, Workers R2 Storage Edit, Queues Edit, Account Settings Read. Add Workers Routes Edit on a zone only to attach a custom domain or route. |
| Runtime | Worker secret `CF_TOKEN` | The [`CF_TOKEN` permissions](#1-create-cf_token), including Email Sending Edit to send mail, covering your zones |

See Cloudflare's [token permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) and [Workers roles](https://developers.cloudflare.com/workers/authorization/workers/).

```text
Install Osmora-Mails from https://github.com/0xProfTrade/OsmoraMails in my Cloudflare account.
Ask me for my Cloudflare account ID, a scoped deployment API token, and a separate
runtime CF_TOKEN through a secret input. Never print, commit, or place either token
in a command argument or a tracked file. Use the deployment token only for Wrangler
authentication (CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID).

Read README.md, docs/deploy-cloudflare.md, and wrangler.jsonc first. Keep the Worker name
exactly osmora-mails. In the selected account, create or reuse the D1 database
osmora-mails, R2 bucket osmora-mails-raw, and Queues osmora-mails-inbound,
osmora-mails-outbound, osmora-mails-inbound-dlq, and osmora-mails-agent. Set the D1 database_id in the local
Wrangler config without committing that account-specific ID. Install dependencies,
run npm run deploy, and set the runtime CF_TOKEN as a Worker secret. Do not run
remote D1 migrations manually; the /setup flow initializes the database.

Give me the deployed URL and any remaining Cloudflare account actions. I will
open /setup, create the first admin account, and connect my domain there.
```

## Deploy manually

For a new installation use the lowercase resource names in `wrangler.jsonc`. On an existing installation, verify the D1 ID, R2 bucket and queue names against the dashboard before deploying. Changing a resource name does not move data. If you keep a custom Worker name, set both `name` and the `WORKER_SELF_REFERENCE` service to that name and set `CF_EMAIL_WORKER_NAME` to match. Keep binding identifiers such as `DB` and `BUCKET` uppercase.

The build reads `osmoramails.config.json` first and falls back to `mailflare.config.json`. It downloads the pinned releases and starter plugins from `Osmora-Capital/plugin-<id>` at `v<version>`. The build environment must have read access to each tag. For a mirror, set `OSMORA_MAILS_PLUGIN_REPOSITORY_BASE` to the base URL above the owner directory. Do not put credentials in that URL.

All 24 starter plugins are public. The original, complete starter list is recognized at build time: the 14 providers first published as `1.0.1` resolve to that version without rewriting the file. Custom lists retain their exact pins. Before customizing an old starter list, compare its versions with `npx github:Osmora-Capital/osmoramails list`. Local checkouts from `npx github:Osmora-Capital/osmoramails add app-email` are optional; Cloudflare downloads releases directly from GitHub.

Configure the Cloudflare bindings in `wrangler.jsonc`, then run:

```bash
npm install
npm run deploy
```

This builds the whole Worker and uploads it with Wrangler. It does not change the database. Deploy the whole Worker: `worker.ts` also handles inbound email, queues, scheduled backups and real-time updates.

To apply pending migrations by hand (recovery only):

```bash
npm run db:migrate:remote
```

This needs your account's `database_id` in your local `wrangler.jsonc`. **Do not commit that ID** to a reusable repository.

## Web Push notifications

Push sends new-mail notifications while the browser is closed.

1. Run `npm run push:keys` once.
2. Store `VAPID_PRIVATE_KEY` as a Worker secret.
3. Set `VAPID_PUBLIC_KEY` and `VAPID_SUBJECT` as Worker variables. The subject is a `mailto:` address or your public HTTPS URL.

Keep the same keys across deployments, or existing browser subscriptions stop working.

## Single sign-on

Optional sign-in through your own OpenID Connect provider. Set the `OSMORA_MAILS_OIDC_*` variables; see [single sign-on](single-sign-on.md).

## Database backups

Osmora-Mails exports database records as JSON into the storage bucket. Choose the schedule under **Admin → Backups**. A cron trigger runs daily at 02:00 UTC. You can also start a backup there by hand.

- Redeploy with `npm run deploy` when the cron trigger is added or changed.
- Upgrading an old installation? After the cron trigger works, you can remove the old Workflow. This deletes its run history, not your backup files or backup list.

  ```bash
  npx wrangler workflows delete Osmora-Mails-database-backup
  ```

## Email assistant and MCP

The assistant uses the Workers AI `AI` binding and the `osmora-mails-agent` queue.

1. Create the queue in your account before deploying a configuration that declares it.
2. On an existing database, apply pending migrations (needs `0032_add_agentic_mail.sql`).
3. In the inbox, open **Assistant → Settings** for a mailbox, choose its reviewer and enable it.

Auto-drafting is a separate opt-in. It skips spam, automated mail and mailboxes with out-of-office replies on. The reviewer must open each draft and confirm it before it is sent. The five-minute cron recovers pending drafts.

External AI tools connect to `https://<your-Osmora-Mails-origin>/mcp`, and outside MCP servers need `MCP_ENCRYPTION_KEY`. See [Email assistant and MCP](email-assistant-and-mcp.md).

## Related

- [Storage, updates and license](deployment.md)
- [Troubleshooting](troubleshooting.md)
- [Providers](providers.md)
- [Databases](databases.md)
