import { applyDitheringNode } from "@framik/shared/node";
import { FrameBusyError } from "#lib/server/frame-queue.ts";

async function callDaemon(url: string, init?: RequestInit): Promise<string> {
	const response = await fetch(url, { method: "POST", ...init });
	const text = await response.text();
	if (response.status === 409 || response.status === 429) throw new FrameBusyError("The frame is busy");
	if (!response.ok) throw new Error(`Daemon responded ${response.status}: ${text}`);
	return text;
}

export async function pushImageToDaemon(daemonUrl: string, base64Image: string): Promise<string> {
	return callDaemon(`${daemonUrl}/frame/push`, {
		body: JSON.stringify({ base64Img: await applyDitheringNode(base64Image) }),
		headers: { "Content-Type": "application/json" },
	});
}

export const refreshDaemon = (daemonUrl: string) => callDaemon(`${daemonUrl}/frame/refresh`);
export const clearDaemon = (daemonUrl: string) => callDaemon(`${daemonUrl}/frame/clear`);
