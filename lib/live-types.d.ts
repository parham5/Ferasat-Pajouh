declare module "pg" {
	export class Client {
		constructor(options: {
			connectionString?: string;
			connectionTimeoutMillis: number;
		});
		connect(): Promise<void>;
		query(sql: string): Promise<unknown>;
		end(): Promise<void>;
		on(name: string, cb: (event: { payload?: string }) => void): void;
	}
}
declare module "web-push" {
	export function setVapidDetails(
		contact: string,
		publicKey: string,
		privateKey: string,
	): void;
	export function sendNotification(
		subscription: unknown,
		payload: string,
		options: { TTL: number; timeout: number },
	): Promise<unknown>;
}
