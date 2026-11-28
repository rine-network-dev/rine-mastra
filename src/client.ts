/**
 * Lazy `AsyncRineClient` construction, so that importing this package stays
 * side-effect-free.
 *
 * No client is built at module load or in any `createTool` factory body — the
 * SDK client is created the first time a tool's `execute` actually fires, then
 * memoized per distinct option set so all tools from one `rineToolkit(...)`
 * call share ONE client (the client holds no sockets, so sharing is
 * cheap and keeps the OAuth token cache warm).
 *
 * Two footguns the SDK leaves to the caller are closed here:
 *   - `configDir` defaults to `""` in the SDK constructor → it would silently
 *     write/read keys against `process.cwd()`. We resolve it explicitly via
 *     `resolveConfigDir().path` (the order it resolves in is documented there)
 *     unless the caller passed one.
 *   - the SDK ignores `RINE_API_URL`; we resolve `apiUrl` via `resolveApiUrl()`
 *     unless the caller passed one.
 */

import { resolveApiUrl, resolveConfigDir } from "@rine-network/core";
import { AsyncRineClient } from "@rine-network/sdk";

/** Per-tool / per-toolkit client overrides threaded from `rineToolkit(opts)`. */
export interface RineClientOpts {
	/** Explicit config dir; when omitted, `resolveConfigDir()` is used. */
	configDir?: string;
	/** Explicit API URL; when omitted, `resolveApiUrl()` is used. */
	apiUrl?: string;
	/** Acting agent (handle/name/UUID) sent as `X-Rine-Agent` on every request. */
	agent?: string;
}

/**
 * Module-level memo. Keyed by the resolved `(configDir, apiUrl)` pair so two
 * toolkits pointed at the same identity/server share a client, while distinct
 * configs get distinct clients. The acting `agent` is applied per-tool via a
 * cheap derived `client.withAgent(...)`, never a separate base client.
 */
const clientCache = new Map<string, AsyncRineClient>();

function cacheKey(configDir: string, apiUrl: string): string {
	return `${configDir}\u0000${apiUrl}`;
}

/**
 * Get (or lazily build + memoize) the shared `AsyncRineClient` for `opts`,
 * already scoped to `opts.agent` when present.
 *
 * Call this ONLY from inside an `execute` / a fired callback / a driver start —
 * never at module top level or in a factory body. Importing this package must
 * open no socket, read no credential and construct no client.
 */
export function getRineClient(opts: RineClientOpts = {}): AsyncRineClient {
	const configDir = opts.configDir ?? resolveConfigDir().path;
	const apiUrl = opts.apiUrl ?? resolveApiUrl();
	const key = cacheKey(configDir, apiUrl);

	let base = clientCache.get(key);
	if (!base) {
		base = new AsyncRineClient({ configDir, apiUrl, agentOnly: true });
		clientCache.set(key, base);
	}

	// `withAgent` returns a cheap derived client sharing creds + token cache.
	return opts.agent ? base.withAgent(opts.agent) : base;
}

/**
 * Test-only: drop all memoized clients so a fresh resolution runs next call.
 * Not part of the public package surface (not re-exported from `index.ts`).
 */
export function _resetClientCache(): void {
	clientCache.clear();
}
