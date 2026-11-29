import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ChatwootClient } from "@/client.ts";
import { createServer } from "@/server.ts";

const originalFetch = globalThis.fetch;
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

async function send(name: string, args: Record<string, unknown>) {
  const client = await connectedClient();
  await client.callTool({
    name,
    arguments: { account_id: 1, conversation_id: 2, ...args },
  });
  return sentBodies[0];
}

describe("scheduled_messages_create", () => {
  const schedule = (extra: Record<string, unknown> = {}) =>
    send("scheduled_messages_create", {
      content: "hello",
      scheduled_at: "2030-01-01T00:00:00Z",
      ...extra,
    });

  test("schedules the message for delivery by default", async () => {
    expect(await schedule()).toMatchObject({ status: "pending" });
  });

  test("keeps a draft when the caller asks for one", async () => {
    expect(await schedule({ status: "draft" })).toMatchObject({
      status: "draft",
    });
  });
});

describe("scheduled_messages_update", () => {
  const update = (changes: Record<string, unknown>) =>
    send("scheduled_messages_update", {
      scheduled_message_id: 3,
      ...changes,
    });

  test("promotes a draft to a scheduled message", async () => {
    expect(await update({ status: "pending" })).toMatchObject({
      status: "pending",
    });
  });

  test("leaves the status alone when the caller does not change it", async () => {
    expect(await update({ content: "edited" })).not.toHaveProperty("status");
  });
});
