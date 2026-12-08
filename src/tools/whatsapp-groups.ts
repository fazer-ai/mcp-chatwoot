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
        "[fazer.ai] List, 100 at a time, the WhatsApp groups the inbox's number is still in, and whether each is on in this inbox. Groups the number left are not listed.",
      inputSchema: {
        account_id: accountId,
        inbox_id: inboxId,
        q: z.string().optional().describe("Find groups by name"),
        shown: z
          .boolean()
          .optional()
          .describe(
            "true for only the groups on here, false for only those off",
          ),
        offset: z
          .number()
          .optional()
          .describe("How many rows were already read (default 0)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ account_id, inbox_id, q, shown, offset }) =>
      text(await client.get(base(account_id, inbox_id), { q, shown, offset })),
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
      title: "Turn On or Off Every Listed WhatsApp Group",
      description:
        "[fazer.ai] Turn on (shown: true) or off every group the inbox lists under the search q and the filter, in the background. Groups the number left and groups already in the target state are left out and not counted. With dry_run, only returns the count it would change. Otherwise returns the operation: read its progress with whatsapp_groups_bulk_status. The confirmed groups can be passed as contact_ids (from the dry_run answer), so a group that would change and was not confirmed is left alone. An inbox runs one bulk action at a time: another is refused (409) while one runs. Administrators only.",
      inputSchema: {
        account_id: accountId,
        inbox_id: inboxId,
        shown: z.boolean().describe("true turns the groups on, false off"),
        q: z.string().optional().describe("Only groups whose name matches"),
        filter: z
          .enum(["shown", "hidden"])
          .optional()
          .describe("Only groups on here (shown) or off (hidden)"),
        dry_run: z
          .boolean()
          .optional()
          .describe(
            "Only return the groups it would change (count and contact_ids)",
          ),
        contact_ids: z
          .array(z.number())
          .optional()
          .describe(
            "Limit the action to these groups (the contact_ids of a dry_run)",
          ),
      },
      annotations: { idempotentHint: true },
    },
    async ({ account_id, inbox_id, ...body }) =>
      text(await client.post(`${base(account_id, inbox_id)}/bulk`, body)),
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
