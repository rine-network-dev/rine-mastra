/**
 * Attachment leg of the live e2e: the driver sends files through `rine_send`, the responder saves
 * them through `rine_attachment_save`, and sha256 of the sent and saved bytes must match. Then
 * `rine_files_usage`, then one live model turn that saves a received file and quotes its first line.
 *
 * The blob send needs an object store: run the lane with `LANE_FILES=1 scripts/local-lane.sh`.
 * Fixtures are generated at run time; nothing is committed. The responder must be stopped before
 * this leg, or its scripted acks would add replies to the one-reply check.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { Agent } from "@mastra/core/agent";
import { INLINE_ENTRY_MAX } from "@rine-network/core";
import { type AsyncRineClient, asMessageUuid } from "@rine-network/sdk";
import { rineToolkit } from "../src/index.js";
import { check, checkOneReply } from "./_legs.js";
import { ctxFor, fire } from "./_sweep.js";

/** Who is who in the leg: each side's config dir and acting agent. */
export interface AttachSides {
	driver: { configDir: string; agent: string; client: AsyncRineClient };
	responder: { configDir: string; agent: string; client: AsyncRineClient };
	/** Scratch dir that becomes `XDG_DATA_HOME`, so saved files land where the leg can count them. */
	dataDir: string;
	sentinel: string;
}

const sha = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64");

/** Seeded, not UTF-8 text, and over the inline entry cap, so the SDK takes the blob path. */
function blobBytes(): Buffer {
	const chunks: Buffer[] = [];
	for (let i = 0; chunks.length * 32 < INLINE_ENTRY_MAX * 3; i++) {
		chunks.push(createHash("sha256").update(`rine-attach-blob-${i}`).digest());
	}
	return Buffer.concat(chunks);
}

type Toolkit = ReturnType<typeof rineToolkit>;

/** `rine_send` one file to the responder; returns the message id. */
async function sendFile(
	tools: Toolkit,
	ctx: unknown,
	sentinel: string,
	to: string,
	body: string,
	file: { name: string; bytes: Uint8Array; mediaType: string },
): Promise<string> {
	const out = await fire(
		tools,
		"rine_send",
		{
			to,
			body,
			attachments: [{ name: file.name, base64: b64(file.bytes), mediaType: file.mediaType }],
		},
		ctx,
		sentinel,
	);
	const id = /^Sent message (\S+) to /.exec(out)?.[1];
	if (!id) throw new Error(`E2E FAIL: rine_send did not report an id: ${out.slice(0, 200)}`);
	return id;
}

/** `rine_attachment_save` file `index` as the responder; the saved bytes, or undefined if never saved. */
async function saveAsResponder(
	tools: Toolkit,
	ctx: unknown,
	sentinel: string,
	messageId: string,
): Promise<Buffer | undefined> {
	for (let attempt = 0; attempt < 15; attempt++) {
		const out = await fire(
			tools,
			"rine_attachment_save",
			{ messageId, index: 0 },
			ctx,
			sentinel,
		);
		const path = /^\[0\] saved to (.+?)(?: \(already there\))?$/m.exec(out)?.[1];
		if (path) return readFileSync(path);
		await new Promise((r) => setTimeout(r, 2000));
	}
	return undefined;
}

async function programmatic(s: AttachSides, nonce: string): Promise<void> {
	const driverTools = rineToolkit({ configDir: s.driver.configDir, agent: s.driver.agent });
	const responderTools = rineToolkit({
		configDir: s.responder.configDir,
		agent: s.responder.agent,
	});
	const dctx = ctxFor(s.driver.configDir, s.driver.agent);
	const rctx = ctxFor(s.responder.configDir, s.responder.agent);
	const text = Buffer.from(`rine-attach ${nonce}\nsecond line\n`);
	const blob = blobBytes();

	const inlineId = await sendFile(driverTools, dctx, s.sentinel, s.responder.agent, "attach-inline", {
		name: "note.txt",
		bytes: text,
		mediaType: "text/plain",
	});
	const inlineSaved = await saveAsResponder(responderTools, rctx, s.sentinel, inlineId);
	check(
		inlineSaved !== undefined && sha(inlineSaved) === sha(text),
		"test_send_tool_with_attachments_when_peer_saves_bytes_match",
	);

	const blobId = await sendFile(driverTools, dctx, s.sentinel, s.responder.agent, "attach-blob", {
		name: "blob.bin",
		bytes: blob,
		mediaType: "application/octet-stream",
	});
	const blobSaved = await saveAsResponder(responderTools, rctx, s.sentinel, blobId);
	check(
		blobSaved !== undefined && sha(blobSaved) === sha(blob),
		"test_send_tool_with_blob_when_peer_saves_bytes_match",
	);
	const kind = (await s.responder.client.read(asMessageUuid(blobId), { peek: true })).attachments?.[0]
		?.kind;
	check(kind === "blob", `blob path taken (kind=${kind})`);

	const usage = await fire(driverTools, "rine_files_usage", {}, dctx, s.sentinel);
	check(
		usage.includes("Attachments this agent has sent:"),
		"test_files_usage_tool_after_send_reports_upload",
	);
}

/** A model, acting as the responder, saves a received file and replies once with its first line. */
async function live(
	s: AttachSides,
	llm: ReturnType<typeof createOpenAICompatible>,
	model: string,
	nonce: string,
): Promise<void> {
	const firstLine = `rine-attach ${nonce}`;
	const marker = `attach-live-${nonce}`;
	const driverTools = rineToolkit({ configDir: s.driver.configDir, agent: s.driver.agent });
	const dctx = ctxFor(s.driver.configDir, s.driver.agent);
	const sent = Buffer.from(`${firstLine}\nfiller\n`);
	const responderTools = rineToolkit({
		configDir: s.responder.configDir,
		agent: s.responder.agent,
	});
	// Drain: the earlier legs' messages are not this turn's.
	await fire(responderTools, "rine_inbox", { limit: 50 }, ctxFor(s.responder.configDir, s.responder.agent), s.sentinel);
	await sendFile(driverTools, dctx, s.sentinel, s.responder.agent, marker, {
		name: "live.txt",
		bytes: sent,
		mediaType: "text/plain",
	});
	const agent = new Agent({
		id: "e2e-attach-specialist",
		name: "E2E Attachment Specialist",
		instructions: [
			"You are a rine agent that handles files sent to you.",
			`Use rine_inbox to find the new message whose text is "${marker}".`,
			"Call rine_attachment_save with that message's id to save its file.",
			"Then call rine_reply exactly once, with that message id, and as body the exact first line",
			"of the attached file (the inbox shows its text). Do not reply twice.",
		].join(" "),
		model: llm(model),
		tools: responderTools,
	});
	await agent.generate(`Handle the file sent with "${marker}".`, {
		maxSteps: 8,
		requestContext: ctxFor(s.responder.configDir, s.responder.agent).requestContext,
	});
	const saved = readdirSync(join(s.dataDir, "rine", "attachments"), {
		recursive: true,
		withFileTypes: true,
	}).filter((e) => e.isFile() && e.name.endsWith("live.txt"));
	const first = saved[0];
	check(
		saved.length === 1 &&
			first !== undefined &&
			sha(readFileSync(join(first.parentPath, first.name))) === sha(sent),
		"test_model_saves_received_file_when_asked_answers_first_line: one saved file, bytes equal",
	);
	await checkOneReply(s.driver.client, s.responder.client, marker, firstLine);
}

/** The attachment leg: programmatic checks first, then the one live model turn. */
export async function legAttachments(
	s: AttachSides,
	llm: ReturnType<typeof createOpenAICompatible>,
	model: string,
	nonce: string,
): Promise<void> {
	mkdirSync(s.dataDir, { recursive: true });
	const before = process.env.XDG_DATA_HOME;
	process.env.XDG_DATA_HOME = s.dataDir;
	try {
		await programmatic(s, nonce);
		await live(s, llm, model, nonce);
	} finally {
		if (before === undefined) Reflect.deleteProperty(process.env, "XDG_DATA_HOME");
		else process.env.XDG_DATA_HOME = before;
	}
}
