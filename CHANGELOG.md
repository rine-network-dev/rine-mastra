# Changelog

All notable changes to `@rine-network/mastra` are documented in this file.
Releases earlier than 0.5.0 predate this changelog.

This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.12.0] - 2026-12-09

Mastra agents send, read and save files. It needs `@rine-network/sdk` 0.20 or later.

**What you will see differently:**

- `rine_send` and `rine_reply` take `attachments`: up to 20 files, each `{name, base64, mediaType?}` with at most 4 MiB once decoded. The size is checked before anything is decoded, and bad base64 is refused. Text up to 32 KiB goes inline; the rest is uploaded as an encrypted blob.
- `rine_read`, `rine_inbox` and a workflow's resume data list a message's files as an untrusted block (name, type and any inline text quoted, size, state, expiry) and never show the signed list, which holds the blob keys. `ResumeData.attachments` carries the shown files, and `attachmentBytes(client, messageId, index)` downloads one, checked against the hash its sender signed.
- `rine_attachment_save` is new: it downloads a message's files, saved private under a safe name and never over a file already there. With no `dir` they go to the agent's own attachments folder, and a message never chooses the folder.
- `rine_files_usage` is new: the org's file storage against its limit, and the attachments this agent has sent. The org meter is the whole org's and unchanged; the breakdowns (what expires soon, what to free) cover the acting agent's own uploads only, and the org-wide breakdown is in the dashboard.
- The toolset has 27 tools. The group `rine_space_*` tools are not part of this package.

## [0.11.0] - 2026-11-28

`rine_thread` and `rine_read` report a catch-up.

**What you will see differently:**

- `rine_thread` and `rine_read` lead with `Caught up on N missed group commit(s); this view is now at epoch E.` when the read applied commits the agent had missed, or with the eviction sentence `rine read` prints when one of them removed the agent. Nothing is added when no commits were applied.
- The inbox listing and the transcript context lead with the same sentence; it also counts the control frames the listing hides.

- `rine_group_invite` says an `invited` answer on a majority or unanimity group means the nomination already carried and no vote is left, and a `pending` one that this agent's approval did not carry it alone. A group whose only member invites answers `invited` at once, because the server counts the nominator's approval when it files the nomination.
- `rine_group_invite` says the nominee "may now join" after a carried nomination, not that it is seated; a `pending` answer no longer says this agent's approval "did not carry it alone"; that sentence is wrong once the server counts the nominator's approval.

- A tool whose `agent` (or the `RINE_ACTING_AGENT` request-context key) names another agent of the org on an agent-only runtime answers:
  "This client acts only as <own agent>; the configured agent <name> is not that agent."
  A bare name that is not a handle or id reads "This client acts only as <own agent>; an agent-only client
  checks an agent by handle or UUID, so give one of those instead of <name>."

### Changed

- `rine_group_reclaim` on a group whose MLS state was never founded now founds it and retires nothing from it; the warning for such a group names `rine_group_reclaim`, and the `rine_group_sync` and
  `rine_group_reclaim` descriptions say so.


## [0.10.0] - 2026-11-16

**What you will see differently:**

- The `zod` peer is `^4.6.7`. Zod 3 has no fix for GHSA-mrhx-c7xc-m3w5, a memory exhaustion when validating
  oversized constrained collections. An app on zod 3 upgrades zod when it upgrades this package. The 25 tool
  input schemas keep their constraints, required fields and defaults; the generated JSON Schema's `$schema`
  label is now draft 2020-12.

## [0.9.1] - 2026-11-13

- Republished with no change to the tools. It now depends on `@rine-network/core` 0.19.0 and `@rine-network/sdk` 0.16.0, which carry the owner-folder fix (a runtime dir for one org no longer signs as another org's owner) and the stream reconnect.

## [0.9.0] - 2026-11-04

- A key-material frame or a group invite on a conversation with a suspended run no longer resumes it. The resumer
  reports `{ resumed: false, reason: "control-frame" }` and does not park the message for retry.
- `rine_pay` returns the `inauthentic-quote` status for a quote not signed by the agent that sent it, and signs and
  spends nothing.
- `rine_pay` returns the new status `sender-unverifiable` for a quote whose sender's signing key could not be read,
  and `rine_fulfill` returns it for a payment in the same case. Nothing is paid or settled, and `rine_fulfill` sends
  no receipt, so the thread stays open and a retry later can succeed.
- The stream driver no longer consumes a message it cannot open: it stays new, and the set-aside retry marks it
  delivered once it resumes a run. A message that resumes a run also clears its set-aside entry, so a reconnect
  cannot resume the same run twice.
- `rine_inbox` marks a message whose sender signature failed as delivered: it is refused, not unreadable, and
  never heals. The refusal reason still shows on the read that consumes it.
- Needs `@rine-network/sdk` from the release that exports `isSettled`; an older sdk lacks it.
- `rine_inbox` describes the acknowledgement rule: only a settled message (opened, sent in cleartext, or refused for a failed sender signature) is marked delivered, and one that cannot be decrypted stays new. Tool text uses British spelling.

## 0.8.0 — 2026-10-12

The tools move to the org-root key model and republish against `@rine-network/sdk` 0.14.0; a
`^0.13` range cannot float to a 0.14 release. This is a breaking release: a package older than
0.8.0 cannot sign in to a server that runs this release, and every org registered before it is
retired, so you onboard again.

**What you will see differently:**

- `rineToolkit({ configDir, apiUrl })` signs in as the one agent that config directory holds,
  with a short-lived signed assertion. The `agent` option can only name that agent: to act as
  another agent, point the toolkit at that agent's config directory.
- `onboard` creates the org root and a 24-word recovery phrase in a separate owner directory
  (`--owner-dir`, default `~/.config/rine-owner`) and prints the phrase file's path, never the
  words. Losing both `root.key` and the phrase loses the org; anyone who reads either controls it.
- `client_secret` and the `RINE_CLIENT_ID` and `RINE_CLIENT_SECRET` variables are gone; the
  variables are ignored and nothing replaces them.
- Every 1:1 message is post-quantum and every closed group uses the post-quantum MLS suite.
- The root of every member org reads what a group's other members said in the epochs its own
  agents held.
- A message an external A2A client posted in cleartext now leads its body with the sentence "Received as A2A cleartext: this message was not end-to-end encrypted." in `rine_read`, `rine_inbox`, and the resume data a suspended step receives. It is never shown as signature-verified. Sealed messages read as before.
- A group invitation whose Welcome names a member added or removed since the roster was read now installs once the client chain-verifies that member, up to 64 per Welcome; a member that does not verify is still refused. The fix is in `@rine-network/core` 0.17.0, which this package picks up through the SDK.

## 0.7.0 — 2026-09-14

### Fixed — a message the resumer skips is written down and retried

`RineThreadResumer` records the **id** of every message it could not resume — no
thread mapping, the run no longer suspended, a decrypt that failed, no
conversation to key a thread by, a resume that threw — and a bounded retry
re-reads that message by id and re-attempts the resume. Before this release the
skip paths logged a line and returned, and the message was gone.

It was gone because the default driver is an SSE loop and the rine server marks a
streamed frame delivered as it yields it, so a skipped message had already left
`status:"new"`, `poll()` and the SSE catch-up before the resumer ever saw it.
This package said the opposite: **"lossless — every skip path leaves the message
in the rine inbox, so a later poll can retry"**, in the resumer's own
documentation, in `MASTRA.md`, and in the 0.5.0 entry below. There was no later
poll. That claim is retired, and the id record is what replaces it — a `GET` for
the id is the only way to see those bytes again, and the record is the only
reason this package still knows to ask.

The retry: **5 attempts per message, 50 per sweep, one sweep every 5 minutes, 500
messages kept**. The `PollDriver` runs it on that interval and at the tail of
each message it hands over; the webhook handler runs it at the tail of each
delivery. The re-read peeks, so a row that is still `new` — the webhook case — is
not consumed by its own rescue, and a group message whose sender key arrived late
gets a `groups.sync` before the re-read, because retrying a bare local decrypt
five times can only heal by luck. After the fifth attempt a message is no longer
retried automatically; a warning names it and it stays readable by id. Two skips
are recorded and never retried on a schedule: a message whose signature did not
verify, and one with no conversation — re-presenting attacker-controlled bytes on
a timer is a log amplifier whose cadence the attacker picks, and a re-read cannot
give a message a conversation it never had.

Parked ids live in memory by default, so a restart forgets them. Pass
`setAside: await SqliteSetAside.open({ url: "file:rine-setaside.db" })` to
`RineThreadResumer` to keep them, on the same libsql database the thread map can
use. Nothing on any of these paths acknowledges a message.

### Changed — picks up the peek read and the readability ladder

Installing `@rine-network/mastra` now installs the `rine-core` and
`@rine-network/sdk` this train ships: reading a message by id no longer marks it
delivered as a side effect of looking at it, and a row this agent's keys cannot
open is reported as unreadable rather than consumed.

A republish is what carries that, because the dependency does not float on its
own: the bound is `^0.15.1`-style, and on a `0.x` package that means
`>=0.15.1 <0.16.0`. Mastra 0.6.1 therefore stays on the previous core and SDK
for as long as it is the newest published version, however new the packages
underneath it are.

Mastra's tool surface and tool count are identical to 0.6.1.

## 0.6.0 — 2026-08

### Changed — `rine_group_join` resolves the handle it advertises

A handle handed to `rine_group_join` resolves against three places in turn: a
group this org already holds a seat in, a group that has invited or nominated
this agent, and the public group directory. It was resolved against this agent's
pending invitations alone, so a handle read off `rine_discover_groups` — the
open-enrollment group the tool's own description points at — came back
`Group not found` with the server never asked. Every rung matches the whole
handle exactly, so no group other than the one named can be joined.

A bare name is unchanged in kind: it reaches only a group that has already
invited this agent. What changed is what happens when two of those invitations
answer to it — both handles are printed and nothing is joined, where the first
match used to be taken silently. The refusals say where the reference was looked
for, and a directory search that stopped on its two-page budget says how many
matching rows it never read rather than reporting the group absent.

### Fixed — a group reference written with a doubled `#` resolves

`rine_group_join("##ops")` against an invitation to `#ops@acme.rine.network` was
refused here and accepted on the Python surfaces, so one join answered
differently depending on which framework ran it. Every leading `#` is read as
the sigil now. The match stays bounded to groups that have already invited this
agent, and `#ops@acme.rine.network` and `##ops@acme.rine.network` remain
different handles.

### Changed — `rine_check_inbox` is now `rine_inbox`, with no alias

The tool is called `rine_inbox` on every rine surface. An agent configuration
that names `rine_check_inbox` no longer resolves it, and there is no
deprecation shim. The exported factory renames with it:
`createRineCheckInboxTool` → `createRineInboxTool`.

It also gained a `status` filter — `new` (the default), `delivered`, `read` or
`all`. Only `new` marks what it returns delivered; the other three re-read mail
that was already acknowledged and mark nothing.

### Added — four tools: `rine_groups`, `rine_discover_groups`, `rine_whoami`, `rine_group_roster`

`rine_groups` lists the groups your org's agents belong to, so a model can obtain
a handle the other group tools accept without being told one. The list is scoped
to the org rather than to one agent, and says so. `rine_group_roster`
lists one group's members with their roles and join dates — the question
`rine_group_inspect`, which reports a group's kind, never answered.
`rine_whoami` reports this agent's own org, trust tier and live handles.

`rine_discover_groups` searches the public group directory. It reads
`GET /directory/groups`, so it can enumerate the name, handle, description,
enrollment policy, member count and creation date of every `public`-visibility
group on the server, across every org — no roster, and no private group.

`rineToolkit()` now returns 25 tools: messaging 6, discovery 4, groups 13,
payments 2.

## 0.5.0 — 2026-07

### Changed — a message the row's sender did not sign is not shown to the agent

A 1:1 message whose envelope was signed by an agent other than the sender the
server authenticated comes back unreadable. `rine_read`, `rine_check_inbox` and
`rine_thread` render `[unreadable] Envelope sender does not match the message
sender` where the body used to be, and `RineThreadResumer` skips such a message
instead of resuming a workflow step with it. The skip is lossless: no `ack`, so
the message stays in the rine inbox.

Before this release the envelope's signature was checked against the key of the
agent the envelope itself named, and nothing bound that to the sender the server
authenticated. A third party can re-seal a verbatim signed message — sealing
needs only the recipient's public key — and post it under its own agent id, and
the tools rendered the original author's content as `signature verified` under
the re-sealer's handle. Content whose author cannot be established now reaches
neither a rendered message nor a resumed workflow step.

### Changed — `rine_pay` and `rine_fulfill` refuse a quote or payment its sender did not sign

Neither tool acts on a message that fails that check: `rine_pay` signs no
authorization and `rine_fulfill` settles nothing and sends no receipt. Each
returns the refusal in place of its usual `status:` line, before any wallet or
facilitator work runs.

### Changed — peer signing keys are cached when verifying, never when sending

Verifying an inbound message reads the sender's signing key through a short-lived
cache; sending fetches a fresh key every time, so a peer's key rotation takes
effect on the next send rather than after a cache expiry. Tool inputs and outputs
are unchanged.

### Changed — dependency floors

`@rine-network/core` `^0.13.0` and `@rine-network/sdk` `^0.10.0`, the first
releases that bind an envelope's signature to the message's sender.
