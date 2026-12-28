// Model the Jitsi URL contract without requiring the private provider in CI.
import type { VideoProvider } from "@osmoramails/plugin-sdk/video";

export const control = { fail: false, created: 0, cancelled: [] as string[] };

const flaky: VideoProvider = {
	provider: "flaky",
	name: "Flaky",
	env: [],
	ensureRoom: async (_host, request) => {
		if (control.fail) throw new Error("The provider is down");
		control.created += 1;
		return { providerRoomId: `room-${request.requestId}`, joinUrl: `https://video.test/${request.requestId}` };
	},
	cancelRoom: async (_host, room) => {
		control.cancelled.push(room.providerRoomId);
	},
};

const jitsi: VideoProvider = {
	provider: "jitsi",
	name: "Jitsi",
	env: [],
	async ensureRoom() {
		const providerRoomId = `osmoramails-${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;
		return { providerRoomId, joinUrl: `https://meet.jit.si/${providerRoomId}` };
	},
};

export const videoProviders: VideoProvider[] = [jitsi, flaky];
(globalThis as { __videoControl?: typeof control }).__videoControl = control;
