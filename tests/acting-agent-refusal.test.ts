/**
 * What an operator reads when the toolkit's acting agent is not the agent the
 * config dir holds. Mastra's clients are agent-only and name the acting agent
 * through `withAgent` (the toolkit `agent` option, or the `RINE_ACTING_AGENT`
 * context key), a rung with no roster lookup: the token mint refuses a sibling,
 * and `formatError` shows the sentence that names both agents. A bare name cannot
 * be checked on that rung, so the sentence asks for a handle or UUID.
 *
 * Real SDK and core throughout; only the HTTP boundary is stubbed.
 */

import { RequestContext } from "@mastra/core/request-context";
import { writeIdentityFile } from "@rine-network/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRineInboxTool } from "../src/messaging.js";
import { RINE_ACTING_AGENT, RINE_API_URL, RINE_CONFIG_DIR } from "../src/context.js";
import { rineToolkit } from "../src/tools.js";
import { API_URL, type Harness, PEER_AGENT_ID, makeHarness, runTool } from "./harness.js";

const OWN_HANDLE = "support@acme.rine.network";
const OWN = `This client acts only as ${OWN_HANDLE}`;

let h: Harness;

beforeEach(() => {
	h = makeHarness();
	writeIdentityFile(h.configDir, {
		home: h.configDir,
		handle: OWN_HANDLE,
		created_at: "2026-11-20T00:00:00Z",
	});
});
afterEach(() => h.cleanup());

const inboxOf = (agent: string) =>
	rineToolkit({ configDir: h.configDir, apiUrl: API_URL, agent }).rine_inbox as Parameters<
		typeof runTool
	>[0];

describe("the toolkit agent option names a sibling", () => {
	it.each([
		["a sibling UUID", PEER_AGENT_ID, `${OWN}; the configured agent ${PEER_AGENT_ID} is not that agent.`],
		[
			"a sibling handle",
			"peer@acme.rine.network",
			`${OWN}; the configured agent peer@acme.rine.network is not that agent.`,
		],
		[
			"a bare name",
			"peer",
			`${OWN}; an agent-only client checks an agent by handle or UUID, so give one of those instead of peer.`,
		],
	])("test_rine_inbox_when_the_agent_option_is_%s_then_the_refusal_names_both_agents", async (_n, agent, sentence) => {
		const out = await runTool(inboxOf(agent), { limit: 5 }, h, { requestContext: new RequestContext() });

		expect(out).toBe(sentence);
		expect(h.requests).toEqual([]);
	});
});

describe("the RINE_ACTING_AGENT context key names a sibling", () => {
	it("test_rine_inbox_when_the_context_agent_is_a_sibling_handle_then_the_refusal_names_both_agents", async () => {
		const rc = new RequestContext();
		rc.set(RINE_ACTING_AGENT, "peer@acme.rine.network");
		rc.set(RINE_CONFIG_DIR, h.configDir);
		rc.set(RINE_API_URL, API_URL);

		const out = await runTool(createRineInboxTool(), { limit: 5 }, h, { requestContext: rc });

		expect(out).toBe(`${OWN}; the configured agent peer@acme.rine.network is not that agent.`);
	});
});
