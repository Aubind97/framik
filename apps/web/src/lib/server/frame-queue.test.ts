import { describe, expect, test } from "bun:test";
import { createFrameQueue, FrameBusyError } from "./frame-queue.ts";

const INTERVAL = 60;
const URL = "http://frame";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function setup() {
	const ran: { name: string; at: number }[] = [];
	const task =
		(name: string, duration = 0) =>
		async () => {
			ran.push({ name, at: Date.now() });
			await sleep(duration);
		};
	return { queue: createFrameQueue(INTERVAL), ran, task, names: () => ran.map(({ name }) => name) };
}

describe("frame queue", () => {
	test("spamming sends the first update, then only the latest, after the minimum interval", async () => {
		const { queue, ran, task, names } = setup();
		const first = queue.push(URL, task("first", 20));
		await sleep(5);
		await Promise.all([first, ...["second", "third", "last"].map((name) => queue.push(URL, task(name)))]);
		expect(names()).toEqual(["first", "last"]);
		expect(ran[1].at - ran[0].at).toBeGreaterThanOrEqual(20 + INTERVAL - 2);
	});

	test("a burst of changes settles into one update", async () => {
		const { queue, task, names } = setup();
		const pushes: Promise<void>[] = [];
		for (const name of ["a", "b", "c"]) {
			pushes.push(queue.push(URL, task(name), { priority: "automatic", settleMs: 40 }));
			await sleep(15);
		}
		expect(names()).toEqual([]);
		expect(queue.isPending(URL)).toBe(true);
		await Promise.all(pushes);
		expect(names()).toEqual(["c"]);
		expect(queue.isPending(URL)).toBe(false);
	});

	test("a waiting update is only replaced by one of the same or higher priority", async () => {
		const { queue, task, names } = setup();
		const first = queue.push(URL, task("first", 20));
		await sleep(5);
		const pushes = [queue.push(URL, task("goals"), { priority: "automatic" }), queue.push(URL, task("redraw"), { priority: "redraw" })];
		pushes.push(queue.push(URL, task("photo")), queue.push(URL, task("goals again"), { priority: "automatic" }));
		await Promise.all([first, ...pushes]);
		expect(names()).toEqual(["first", "photo"]);
	});

	test("retries while the frame is busy, and reports other failures", async () => {
		const { queue } = setup();
		let attempts = 0;
		await queue.push(URL, async () => {
			if (++attempts < 3) throw new FrameBusyError("busy");
		});
		expect(attempts).toBe(3);
		expect(
			queue.push(URL, async () => {
				throw new Error("offline");
			}),
		).rejects.toThrow("offline");
	});

	test("frames do not wait for each other", async () => {
		const { queue, task, names } = setup();
		const slow = queue.push(URL, task("slow", 50));
		await queue.push("http://other", task("other"));
		expect(names()).toEqual(["slow", "other"]);
		await slow;
	});
});
