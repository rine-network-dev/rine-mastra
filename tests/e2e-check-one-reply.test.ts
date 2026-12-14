import type { AsyncRineClient } from "@rine-network/sdk";
import { describe, expect, it } from "vitest";
import { checkOneReply } from "../e2e/_legs.js";

const clients = (replyText: string): [AsyncRineClient, AsyncRineClient] => {
	const responder = {
		inbox: async () => ({ items: [{ plaintext: "attach-live-1", conversation_id: "c1" }] }),
	};
	const driver = { thread: async () => [{ direction: "received", text: replyText }] };
	return [driver as unknown as AsyncRineClient, responder as unknown as AsyncRineClient];
};

describe("checkOneReply", () => {
	it("test_check_one_reply_when_reply_lacks_quote_fails", async () => {
		const [driver, responder] = clients("done");
		await expect(checkOneReply(driver, responder, "attach-live-1", "rine-attach n1")).rejects.toThrow(
			/the reply quotes/,
		);
	});

	it("test_check_one_reply_when_reply_has_quote_passes", async () => {
		const [driver, responder] = clients("rine-attach n1");
		await expect(
			checkOneReply(driver, responder, "attach-live-1", "rine-attach n1"),
		).resolves.toBeUndefined();
	});
});
