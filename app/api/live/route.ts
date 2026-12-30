import { Client } from "pg";
import { getCurrentSession } from "@/lib/auth/session";

const listeners = new Set<(id: string | null) => void>();
let ready: Promise<void> | undefined;
function listen() {
	if (ready) return ready;
	const client = new Client({
		// LISTEN needs a session that survives transaction boundaries.
		connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
		connectionTimeoutMillis: 5000,
	});
	let closed = false;
	const close = () => {
		if (closed) return;
		closed = true;
		ready = undefined;
		for (const fn of listeners) fn(null);
		void client.end().catch(() => {});
	};
	client.on("error", close);
	client.on("end", close);
	client.on("notification", ({ payload }: { payload?: string }) => {
		if (payload) for (const fn of listeners) fn(payload);
	});
	ready = client
		.connect()
		.then(async () => {
			await client.query("LISTEN fp_inbox");
		})
		.catch((error: unknown) => {
			close();
			throw error;
		});
	return ready;
}

export async function GET(request: Request) {
	const session = await getCurrentSession();
	if (!session) return new Response(null, { status: 204 });
	try {
		await listen();
	} catch {
		return new Response(null, { status: 503 });
	}
	let cleanup = () => {};
	const stream = new ReadableStream({
		start(controller) {
			const encoder = new TextEncoder();
			const send = (line: string) =>
				controller.enqueue(encoder.encode(line + "\n\n"));
			const signal = (id: string | null) => {
				if (id === null) finish();
				else if (id === session.user.id) send("data: refresh");
			};
			const heartbeat = setInterval(() => send(": ping"), 20000);
			// Let EventSource reconnect before a short-lived hosting proxy times out.
			const expiry = setTimeout(() => finish(), process.env.FERASAT_SHORT_STREAM === "1" ? 18000 : 120000);
			function finish() {
				cleanup();
				controller.close();
			}
			cleanup = () => {
				clearInterval(heartbeat);
				clearTimeout(expiry);
				listeners.delete(signal);
				request.signal.removeEventListener("abort", finish);
			};
			listeners.add(signal);
			request.signal.addEventListener("abort", finish);
			if (request.signal.aborted) finish();
			else send("retry: 4000");
		},
		cancel() {
			cleanup();
		},
	});
	return new Response(stream, {
		headers: {
			"Content-Type": "text/event-stream",
			"Cache-Control": "private, no-store, no-transform",
			"X-Accel-Buffering": "no",
		},
	});
}
