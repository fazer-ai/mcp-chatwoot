import { z } from "zod";
import type { RegisterFn } from "@/types.ts";

const accountId = z.number().describe("The account ID");
const inboxId = z.number().describe("Inbox ID (a WhatsApp inbox)");
const contactId = z.number().describe("Contact ID of the group");

/**
 * [fazer.ai] The WhatsApp groups an inbox's number is in, and whether each is on (shown) in that
 * inbox. Turning groups on or off, one or in bulk, is for administrators: the API refuses agents.
 */
export const register: RegisterFn = (server, client) => {
  const base = (account: number, inbox: number) =>
    `/api/v1/accounts/${account}/inboxes/${inbox}/whatsapp_groups`;
  const text = (result: unknown) => ({
    content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
  });

  server.registerTool(
    "whatsapp_groups_list",
    {
      title: "List WhatsApp Groups of an Inbox",
      description:
        "[fazer.ai] List, in numbered pages of 25, the WhatsApp groups the inbox's number is still in, and whether each is on in this inbox. Groups the number left are not listed. meta has the totals of the search: total (every group) and shown_total (those on here).",
      inputSchema: {
        account_id: accountId,
        inbox_id: inboxId,
        q: z.string().optional().describe("Find groups by name"),
        shown: z
          .boolean()
          .optional()
          .describe("true for only the groups on here"),
        page: z.number().optional().describe("Page number (default 1)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ account_id, inbox_id, q, shown, page }) =>
      text(
        await client.get(base(account_id, inbox_id), {
          q,
          shown: shown ? true : undefined,
          page,
        }),
      ),
  );

  server.registerTool(
    "whatsapp_groups_set_shown",
    {
      title: "Turn a WhatsApp Group On or Off",
      description:
        "[fazer.ai] Turn one group on (shown: true) or off in this inbox only. Administrators only.",
      inputSchema: {
        account_id: accountId,
        inbox_id: inboxId,
        contact_id: contactId,
        shown: z.boolean().describe("true turns the group on, false off"),
      },
      annotations: { idempotentHint: true },
    },
    async ({ account_id, inbox_id, contact_id, shown }) =>
      text(
        await client.patch(`${base(account_id, inbox_id)}/${contact_id}`, {
          shown,
        }),
      ),
  );

  server.registerTool(
    "whatsapp_groups_bulk_set_shown",
    {
      title: "Turn WhatsApp Groups On or Off in Bulk",
      description:
        "[fazer.ai] Turn on (shown: true) or off, in the background, either the groups given as contact_ids (at most 100) or, without contact_ids, every group of the search q (only those on here with filter: shown), which the server reads when the action starts. Groups the number left and groups already in the target state are left out and not counted. With dry_run, only returns the count it would change. Otherwise returns the operation: read its progress with whatsapp_groups_bulk_status. An inbox runs one bulk action at a time: another is refused (409) while one runs. Administrators only.",
      inputSchema: {
        account_id: accountId,
        inbox_id: inboxId,
        shown: z.boolean().describe("true turns the groups on, false off"),
        contact_ids: z
          .array(z.number())
          .optional()
          .describe(
            "The groups to change, by contact id. Leave out to act on a whole search.",
          ),
        q: z
          .string()
          .optional()
          .describe("Without contact_ids: only groups whose name matches"),
        filter: z
          .enum(["shown"])
          .optional()
          .describe("Without contact_ids: only the groups on here"),
        dry_run: z
          .boolean()
          .optional()
          .describe("Only return how many groups it would change"),
      },
      annotations: { idempotentHint: true },
    },
    async ({ account_id, inbox_id, shown, contact_ids, q, filter, dry_run }) =>
      text(
        await client.post(
          `${base(account_id, inbox_id)}/bulk`,
          contact_ids
            ? { shown, contact_ids, dry_run }
            : { shown, all: true, q, filter, dry_run },
        ),
      ),
  );

  server.registerTool(
    "whatsapp_groups_bulk_status",
    {
      title: "WhatsApp Groups Bulk Action Status",
      description:
        "[fazer.ai] The inbox's current bulk action: status (running, done, superseded, failed; a running one with stalled: true stopped responding and another can start), total, processed, changed, the contact ids changed and the groups that failed by name. null when none ran in the last day. Administrators only.",
      inputSchema: { account_id: accountId, inbox_id: inboxId },
      annotations: { readOnlyHint: true },
    },
    async ({ account_id, inbox_id }) =>
      text(await client.get(`${base(account_id, inbox_id)}/bulk`)),
  );
};
