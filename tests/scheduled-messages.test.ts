import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ChatwootClient } from "@/client.ts";
import { createServer } from "@/server.ts";

const originalFetch = globalThis.fetch;

async function connectedClient() {
  const server = createServer(
    new ChatwootClient("https://chatwoot.example.com", "test-token"),
  );
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return client;
}

describe("scheduled_messages_create", () => {
  let sentBodies: unknown[];

  beforeEach(() => {
    sentBodies = [];
    const fetchMock = mock(async (_url: string, init?: RequestInit) => {
      sentBodies.push(JSON.parse(String(init?.body)));
      return Response.json({ id: 1 });
    });
    // biome-ignore lint/suspicious/noExplicitAny: mock fetch override
    globalThis.fetch = fetchMock as any;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const schedule = async (extra: Record<string, unknown> = {}) => {
    const client = await connectedClient();
    await client.callTool({
      name: "scheduled_messages_create",
      arguments: {
        account_id: 1,
        conversation_id: 2,
        content: "hello",
        scheduled_at: "2030-01-01T00:00:00Z",
        ...extra,
      },
    });
    return sentBodies[0];
  };

  test("schedules the message for delivery by default", async () => {
    expect(await schedule()).toMatchObject({ status: "pending" });
  });

  test("keeps a draft when the caller asks for one", async () => {
    expect(await schedule({ status: "draft" })).toMatchObject({
      status: "draft",
    });
  });
});
