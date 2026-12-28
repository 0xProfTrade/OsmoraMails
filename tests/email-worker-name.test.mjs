import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseConfigFileTextToJson } from "typescript";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { getEmailWorkerName } = await import(pathToFileURL(join(root, "src/lib/cloudflare-api-utils.ts")).href);

test("getEmailWorkerName defaults to osmora-mails", () => {
	assert.equal(getEmailWorkerName({}), "osmora-mails");
	assert.equal(getEmailWorkerName({ CF_EMAIL_WORKER_NAME: "  " }), "osmora-mails");
});

test("getEmailWorkerName honours CF_EMAIL_WORKER_NAME", () => {
	assert.equal(getEmailWorkerName({ CF_EMAIL_WORKER_NAME: "my-mail" }), "my-mail");
});

test("Wrangler templates match Email Routing, the self binding and queue consumers", () => {
	for (const file of ["wrangler.jsonc", "wrangler.jsonc.example", "deploy/cloudflare-email-relay/wrangler.jsonc"]) {
		const { config, error } = parseConfigFileTextToJson(file, readFileSync(join(root, file), "utf8"));
		assert.equal(error, undefined);
		assert.match(config.name, /^[a-z0-9][a-z0-9-]*$/);
		if (file.startsWith("deploy/")) continue;
		assert.equal(config.name, getEmailWorkerName({}));
		assert.equal(config.services.find(({ binding }) => binding === "WORKER_SELF_REFERENCE").service, config.name);
		const producers = config.queues.producers.map(({ queue }) => queue).sort();
		assert.deepEqual(config.queues.consumers.map(({ queue }) => queue).sort(), producers);
		const dlq = config.queues.consumers.find(({ dead_letter_queue }) => dead_letter_queue)?.dead_letter_queue;
		for (const resource of [config.d1_databases[0].database_name, config.r2_buckets[0].bucket_name, ...producers, dlq]) {
			assert.match(resource, /^[a-z0-9][a-z0-9-]*$/);
		}
	}
});
