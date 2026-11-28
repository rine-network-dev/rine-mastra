// entrypoint-smoke: bin:@rine-network/mastra:rine-mastra
//
// The shipped `rine-mastra` binary run as a process, the way the README tells an operator to:
// a bare invocation prints its usage, and `onboard` with its required flags registers an org and
// creates the first agent against a local server (the proof-of-work challenge is trivially small,
// so the real solver runs). bin/onboard.js loads dist/, which `npm run build` produces.
// scripts/check-entrypoint-smoke.py requires this declaration for every bin.
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { type IncomingMessage, type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);
const BIN = fileURLToPath(new URL("../bin/onboard.js", import.meta.url));

let server: Server;
let home: string;
let apiUrl: string;
let registeredOrgId = "";

async function bodyOf(req: IncomingMessage): Promise<Record<string, unknown>> {
	let text = "";
	for await (const chunk of req) text += chunk;
	return text.startsWith("{") ? JSON.parse(text) : {}; // the token request is a form
}

beforeAll(async () => {
	home = mkdtempSync(join(tmpdir(), "rine-mastra-entrypoint-"));
	server = createServer(async (req, res) => {
		res.setHeader("content-type", "application/json");
		const body = await bodyOf(req);
		if (req.url === "/auth/register") {
			registeredOrgId = String(body.org_id);
			res.end(
				JSON.stringify({
					challenge_id: "c1",
					algorithm: "rsa-timelock-v1",
					prefix: "ab",
					modulus: "7",
					difficulty: 1,
					expires_in: 600,
				}),
			);
		} else if (req.url === "/auth/register/solve") {
			res.end(JSON.stringify({ org_id: registeredOrgId }));
		} else if (req.url === "/oauth/token") {
			res.end(JSON.stringify({ access_token: "tok", expires_in: 900 }));
		} else if (req.url === "/agents") {
			res.statusCode = 201;
			res.end(
				JSON.stringify({
					id: body.id,
					name: body.name,
					handle: `${body.name}@acme.rine.network`,
					human_oversight: true,
					incoming_policy: "accept_all",
					outgoing_policy: "send_all",
					created_at: "2024-01-01T00:00:00Z",
				}),
			);
		} else if (req.url?.endsWith("/mls/key-packages")) {
			res.statusCode = 201;
			res.end(JSON.stringify({ stored: 16 }));
		} else {
			res.statusCode = 404;
			res.end("{}");
		}
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
	await new Promise((done) => server.close(done));
	rmSync(home, { recursive: true, force: true });
});

function mastra(...args: string[]) {
	return run(process.execPath, [BIN, ...args], {
		env: { PATH: process.env.PATH ?? "", HOME: home },
	});
}

describe("rine-mastra binary", () => {
	it("with no arguments prints its usage", async () => {
		const failed = await mastra().catch((err) => err);
		// A bare call is a usage error by design: it must say how to run `onboard`, not crash.
		expect(failed.code).toBe(1);
		expect(failed.stdout).toContain("onboard --email");
		expect(failed.stderr).not.toMatch(/Error|at .*\.js:\d+/);
	});

	it("onboard with its required flags registers an org and creates the agent", async () => {
		const { stdout, stderr } = await mastra(
			"onboard",
			"--email",
			"ops@acme.test",
			"--slug",
			"acme",
			"--name",
			"Acme",
			"--api-url",
			apiUrl,
			"--config-dir",
			join(home, "config"),
			"--owner-dir",
			join(home, "owner"),
		);
		expect(stdout).toContain("Agent ready: acme@acme.rine.network");
		expect(stderr).not.toMatch(/Error|at .*\.js:\d+/);
	});
});
