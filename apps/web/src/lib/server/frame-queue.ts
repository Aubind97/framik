type Task = () => Promise<unknown>;
type Slot = { task: Task; rank: number; notBefore: number; attempts: number; done: PromiseWithResolvers<void> };
type Lane = { waiting?: Slot; busy: boolean; readyAt: number; timer?: ReturnType<typeof setTimeout> };

const RANKS = { redraw: 0, automatic: 1, manual: 2 } as const;

export type QueueOptions = {
	/** A request never replaces a waiting one of higher priority. Redraws show what is already on the frame. */
	priority?: keyof typeof RANKS;
	/** Waits this long after the last request, so a burst ends in one update. */
	settleMs?: number;
};

/** The daemon is updating the panel or still inside its minimum interval; trying again later works. */
export class FrameBusyError extends Error {}

// Same minimum as the daemon's minUpdateInterval: updating the panel more often risks burn-in
const MIN_UPDATE_INTERVAL_MS = 15_000;
const MAX_ATTEMPTS = 5;

/**
 * One lane per frame: updates never overlap, stay `minIntervalMs` apart, and only one request waits, the newest.
 * A replaced request settles together with the one that replaced it.
 */
export function createFrameQueue(minIntervalMs = MIN_UPDATE_INTERVAL_MS) {
	const lanes = new Map<string, Lane>();

	function plan(lane: Lane) {
		clearTimeout(lane.timer);
		if (lane.busy || !lane.waiting) return;
		lane.timer = setTimeout(() => run(lane), Math.max(0, lane.waiting.notBefore - Date.now(), lane.readyAt - Date.now()));
	}

	async function run(lane: Lane) {
		const slot = lane.waiting;
		if (!slot) return;
		lane.waiting = undefined;
		lane.busy = true;
		try {
			await slot.task();
			slot.done.resolve();
		} catch (error) {
			const newer = lane.waiting as Slot | undefined;
			if (!(error instanceof FrameBusyError)) slot.done.reject(error);
			else if (newer && newer.rank >= slot.rank) newer.done.promise.then(slot.done.resolve, slot.done.reject);
			else if (++slot.attempts >= MAX_ATTEMPTS) slot.done.reject(error);
			else {
				if (newer) slot.done.promise.then(newer.done.resolve, newer.done.reject);
				lane.waiting = slot;
			}
		} finally {
			lane.busy = false;
			lane.readyAt = Date.now() + minIntervalMs;
			plan(lane);
		}
	}

	return {
		push(frameUrl: string, task: Task, { priority = "manual", settleMs = 0 }: QueueOptions = {}): Promise<void> {
			const lane = lanes.get(frameUrl) ?? { busy: false, readyAt: 0 };
			lanes.set(frameUrl, lane);

			const rank = RANKS[priority];
			const waiting = lane.waiting;
			if (waiting && waiting.rank > rank) return waiting.done.promise;

			lane.waiting = { task, rank, notBefore: Date.now() + settleMs, attempts: 0, done: waiting?.done ?? Promise.withResolvers<void>() };
			plan(lane);
			return lane.waiting.done.promise;
		},
		isPending(frameUrl: string) {
			const lane = lanes.get(frameUrl);
			return !!lane && (lane.busy || !!lane.waiting);
		},
	};
}

export const frameQueue = createFrameQueue();
