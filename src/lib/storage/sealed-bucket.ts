import { B2Object, type B2Bucket } from "./b2-bucket";
import type { B2HttpMetadata } from "./b2-types";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const CHUNK = 8 * 1024 * 1024;
type Value = Parameters<B2Bucket["put"]>[1];
type Options = { httpMetadata?: B2HttpMetadata | Headers; customMetadata?: Record<string, string> };
type Part = { id: string; size: number };
type Manifest = {
	id: string; size: number; parts: Part[]; httpMetadata?: B2HttpMetadata; customMetadata?: Record<string, string>;
};

// Preserve prefix listing while escaping characters rejected by Storage.
function path(key: string) {
	return "objects/" + encodeURIComponent(key).replace(/_/g, "%5F").replace(/%2F/g, "/").replace(/%/g, "_");
}

function metadata(options: Options) {
	const meta = options.httpMetadata;
	return {
		httpMetadata: meta instanceof Headers ? {
			contentType: meta.get("content-type") ?? undefined,
			contentDisposition: meta.get("content-disposition") ?? undefined,
			cacheControl: meta.get("cache-control") ?? undefined,
		} : meta,
		customMetadata: options.customMetadata,
	};
}

async function* chunks(value: Value) {
	const reader = new Response(value as BodyInit | null).body?.getReader();
	if (!reader) return;
	let buffer: Uint8Array<ArrayBuffer> | undefined;
	let used = 0;
	try {
		while (true) {
			const next = await reader.read();
			if (next.done) break;
			let input = next.value;
			while (input.length) {
				buffer ??= new Uint8Array(CHUNK);
				const count = Math.min(CHUNK - used, input.length);
				buffer.set(input.subarray(0, count), used);
				input = input.subarray(count);
				used += count;
				if (used === CHUNK) {
					yield buffer;
					buffer = undefined;
					used = 0;
				}
			}
		}
		if (buffer && used) yield buffer.subarray(0, used);
	} finally {
		await reader.cancel();
	}
}

/** Each object has one authenticated manifest, published last. The storage
 * server never receives the key. Bind ciphertext to the logical key and part. */
export class SealedBucket {
	private readonly secret: Promise<CryptoKey>;
	constructor(private readonly store: B2Bucket, secret: string) {
		const bytes = Uint8Array.from(atob(secret), c => c.charCodeAt(0));
		if (bytes.length !== 32) throw new Error("Storage key must be 32 bytes");
		this.secret = crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
	}

	private async seal(label: string, bytes: Uint8Array<ArrayBuffer>) {
		const iv = crypto.getRandomValues(new Uint8Array(12));
		const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(label) }, await this.secret, bytes);
		const out = new Uint8Array(12 + cipher.byteLength);
		out.set(iv);
		out.set(new Uint8Array(cipher), 12);
		return out.buffer;
	}

	private async open(label: string, bytes: ArrayBuffer) {
		return new Uint8Array(await crypto.subtle.decrypt({
			name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: encoder.encode(label),
		}, await this.secret, new Uint8Array(bytes, 12)));
	}

	private async read(key: string) {
		const object = await this.store.get(path(key));
		if (!object) return null;
		const plain = await this.open(path(key), await object.arrayBuffer());
		const end = 4 + new DataView(plain.buffer).getUint32(0);
		const manifest: Manifest = JSON.parse(decoder.decode(plain.subarray(4, end)));
		return { manifest, inline: plain.subarray(end), object };
	}

	private async publish(key: string, manifest: Manifest, inline?: Uint8Array) {
		const header = encoder.encode(JSON.stringify(manifest));
		const data = new Uint8Array(4 + header.length + (inline?.length ?? 0));
		new DataView(data.buffer).setUint32(0, header.length);
		data.set(header, 4);
		if (inline) data.set(inline, 4 + header.length);
		const old = await this.read(key);
		await this.store.put(path(key), await this.seal(path(key), data));
		if (old?.manifest.parts.length && old.manifest.id !== manifest.id) await this.cleanup(old.manifest.id);
		return this.result(key, manifest, new Date());
	}

	private result(key: string, m: Manifest, uploaded: Date, body?: ReadableStream<Uint8Array>) {
		const headers = new Headers({ etag: `"${m.id}"`, "last-modified": uploaded.toUTCString() });
		const result = new B2Object(key, new Response(body, { headers }), m.size);
		Object.assign(result.httpMetadata, m.httpMetadata);
		Object.assign(result.customMetadata, m.customMetadata);
		return result;
	}

	async head(key: string) {
		const item = await this.read(key);
		return item && this.result(key, item.manifest, item.object.uploaded);
	}

	async get(key: string, options?: Parameters<B2Bucket["get"]>[1]) {
		const item = await this.read(key);
		if (!item) return null;
		const { manifest: m, inline, object } = item;
		const range = options?.range;
		const start = range?.suffix != null ? Math.max(0, m.size - range.suffix) : range?.offset ?? 0;
		const end = Math.min(m.size, start + (range?.length ?? m.size));
		const segments = this.segments(key, m, inline, start, end);
		const body = new ReadableStream<Uint8Array>({
			async pull(controller) {
				const next = await segments.next();
				if (next.done) controller.close();
				else controller.enqueue(next.value);
			},
			async cancel() { await segments.return(); },
		});
		return this.result(key, m, object.uploaded, body);
	}

	private async *segments(key: string, m: Manifest, inline: Uint8Array, start: number, end: number) {
		if (!m.parts.length && end > start) yield inline.slice(start, end);
		let offset = 0;
		for (const part of m.parts) {
			for (let i = 0; i < part.size && offset < end; i += CHUNK) {
				const length = Math.min(CHUNK, part.size - i);
				if (offset + length > start) {
					const name = `parts/${m.id}/${part.id}/${i}`;
					const piece = await this.store.get(name);
					if (!piece) throw new Error("Missing encrypted part");
					const data = await this.open(JSON.stringify([key, name]), await piece.arrayBuffer());
					if (data.length !== length) throw new Error("Invalid part length");
					yield data.subarray(Math.max(0, start - offset), Math.min(length, end - offset));
				}
				offset += length;
			}
		}
	}

	async put(key: string, value: Value, options: Options = {}) {
		const id = crypto.randomUUID();
		const manifest: Manifest = { id, size: 0, parts: [], ...metadata(options) };
		if (!(value instanceof ReadableStream) && !(value instanceof ArrayBuffer)) {
			value = await new Response(value as BodyInit | null).arrayBuffer();
		}
		if (value instanceof ArrayBuffer && value.byteLength < CHUNK) {
			manifest.size = value.byteLength;
			return this.publish(key, manifest, new Uint8Array(value));
		}
		const part = { id: crypto.randomUUID(), size: 0 };
		for await (const bytes of chunks(value)) {
			if (!part.size && bytes.length < CHUNK) {
				manifest.size = bytes.length;
				return this.publish(key, manifest, bytes);
			}
			await this.writePiece(key, id, part, bytes);
		}
		if (part.size) manifest.parts.push(part);
		manifest.size = part.size;
		return this.publish(key, manifest);
	}

	private async writePiece(key: string, id: string, part: Part, bytes: Uint8Array<ArrayBuffer>) {
		const name = `parts/${id}/${part.id}/${part.size}`;
		await this.store.put(name, await this.seal(JSON.stringify([key, name]), bytes));
		part.size += bytes.length;
	}

	private async cleanup(id: string) {
		for (;;) {
			const page = await this.store.list({ prefix: `parts/${id}/` });
			if (!page.objects.length) return;
			await this.store.delete(page.objects.map(o => o.key));
			if (!page.truncated) return;
		}
	}

	async delete(keys: string | string[]) {
		for (const key of Array.isArray(keys) ? keys : [keys]) {
			const current = await this.read(key);
			if (!current) continue;
			await this.store.delete(path(key));
			if (current.manifest.parts.length) await this.cleanup(current.manifest.id);
		}
	}

	async list(options: Parameters<B2Bucket["list"]>[0] = {}) {
		const page = await this.store.list({ ...options, prefix: path(options.prefix ?? "") });
		return { ...page, objects: page.objects.map(o => ({ ...o, key: decodeURIComponent(o.key.slice(8).replace(/_/g, "%")) })) };
	}

	async createMultipartUpload(key: string, options: Options = {}) {
		const id = crypto.randomUUID();
		const name = `uploads/${id}`;
		await this.store.put(name, await this.seal(JSON.stringify([key, name]), encoder.encode(JSON.stringify(metadata(options)))));
		return this.resumeMultipartUpload(key, id);
	}

	resumeMultipartUpload(key: string, uploadId: string) {
		if (!/^[0-9a-f-]{36}$/.test(uploadId)) throw new Error("Invalid upload id");
		const name = `uploads/${uploadId}`;
		const load = async () => {
			const item = await this.store.get(name);
			if (!item) throw new Error("Upload not found");
			return JSON.parse(decoder.decode(await this.open(JSON.stringify([key, name]), await item.arrayBuffer())));
		};
		return {
			key, uploadId,
			uploadPart: async (partNumber: number, value: Value) => {
				await load();
				const part = { id: crypto.randomUUID(), size: 0 };
				for await (const bytes of chunks(value)) await this.writePiece(key, uploadId, part, bytes);
				const tag = await this.seal(JSON.stringify([key, uploadId, partNumber]), encoder.encode(JSON.stringify(part)));
				return { partNumber, etag: btoa(String.fromCharCode(...new Uint8Array(tag))) };
			},
			complete: async (tags: { partNumber: number; etag: string }[]) => {
				const meta = await load();
				const parts: Part[] = [];
				for (const { partNumber, etag } of [...tags].sort((a, b) => a.partNumber - b.partNumber)) {
					if (partNumber !== parts.length + 1) throw new Error("Invalid part sequence");
					const bytes = Uint8Array.from(atob(etag), c => c.charCodeAt(0));
					parts.push(JSON.parse(decoder.decode(await this.open(JSON.stringify([key, uploadId, partNumber]), bytes.buffer))));
				}
				const result = await this.publish(key, { ...meta, id: uploadId, parts, size: parts.reduce((n, p) => n + p.size, 0) });
				await this.store.delete(name);
				return result;
			},
			abort: async () => {
				await load();
				if ((await this.read(key))?.manifest.id !== uploadId) await this.cleanup(uploadId);
				await this.store.delete(name);
			},
		};
	}
}
