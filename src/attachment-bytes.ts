/**
 * `attachmentBytes` — what a Mastra workflow step calls to open a file of the message that
 * resumed it (see `ResumeData.attachments`). The message is read again by id and as a peek, so
 * nothing is marked delivered; the bytes are downloaded and checked against the sender's signed
 * manifest only here, never when the message is received.
 */

import { type AsyncRineClient, asMessageUuid } from "@rine-network/sdk";

export async function attachmentBytes(
	client: AsyncRineClient,
	messageId: string,
	index: number,
	opts: { signal?: AbortSignal } = {},
): Promise<Uint8Array> {
	const message = await client.read(asMessageUuid(messageId), { peek: true });
	return client.attachmentBytes(message, index, opts);
}
