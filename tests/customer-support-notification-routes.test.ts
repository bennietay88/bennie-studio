import assert from "node:assert/strict";
import test from "node:test";
import { registerCustomerSupportRoutes } from "../server/customerSupportRoutes.ts";

const TICKET_ID = "10000000-0000-4000-8000-000000000001";
const USER_ID = "20000000-0000-4000-8000-000000000001";

function setup(options: { ownerId?: string; message?: string | null; emailResult?: any } = {}) {
  const registered: any[] = [];
  const emails: any[] = [];
  const tables: Record<string, any> = {
    support_tickets: {
      id: TICKET_ID, user_id: options.ownerId || USER_ID,
      subject: "Website launch needs attention", priority: "high", created_at: "2026-12-27T10:00:00.000Z",
    },
    support_messages: options.message === null ? null : {
      ticket_id: TICKET_ID,
      content: options.message ?? "The contact form does not submit.",
      created_at: "2026-12-27T10:01:00.000Z",
      sender_id: USER_ID,
    },
  };
  const supabaseAdmin = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      let limit = Infinity;
      const query: any = {
        select() { return query; },
        eq(key: string, value: unknown) { filters.push([key, value]); return query; },
        order() { return query; },
        limit(value: number) { limit = value; return query; },
        async maybeSingle() {
          const source = tables[table];
          const matches = Array.isArray(source) ? source.slice(0, limit) : source ? [source] : [];
          const item = matches.find((row: any) => filters.every(([key, value]) => row[key] === value));
          return { data: item || null, error: null };
        },
      };
      return query;
    },
  };
  const app = {
    post(path: string, ...handlers: any[]) { registered.push({ path, handlers }); },
  };
  registerCustomerSupportRoutes({
    app: app as any,
    authenticate: (_req: any, _res: any, next: () => void) => next(),
    rateLimit: () => (_req: any, _res: any, next: () => void) => next(),
    supabaseAdmin: supabaseAdmin as any,
    supportEmail: () => "support@bennietay.com",
    sendConfiguredEmail: async (...args: any[]) => {
      emails.push(args);
      return options.emailResult || { data: { id: "email_123" }, error: null, provider: "resend" };
    },
  });
  const route = registered.find(item => item.path === "/api/support/tickets/:ticketId/notify");
  const invoke = async (userId = USER_ID) => {
    let status = 200;
    let payload: any;
    const res = {
      status(code: number) { status = code; return this; },
      json(value: any) { payload = value; return this; },
    };
    await route.handlers.at(-1)({
      user: { id: userId, email: "customer@example.com" },
      params: { ticketId: TICKET_ID },
    }, res);
    return { status, payload };
  };
  return { invoke, emails };
}

test("support notification emails the configured operator mailbox with a customer ticket summary", async () => {
  const { invoke, emails } = setup();
  const result = await invoke();
  assert.equal(result.status, 200);
  assert.equal(result.payload.notified, true);
  assert.equal(emails.length, 1);
  assert.equal(emails[0][0], "transactional");
  assert.equal(emails[0][1].to, "support@bennietay.com");
  assert.match(emails[0][1].subject, /Website launch needs attention/);
  assert.match(emails[0][1].html, /customer@example.com/);
  assert.match(emails[0][1].text, /The contact form does not submit/);
  assert.equal(emails[0][2], "support-ticket-created:" + TICKET_ID);
});

test("customers cannot trigger notifications for another customer's ticket", async () => {
  const { invoke, emails } = setup({ ownerId: "20000000-0000-4000-8000-000000000002" });
  const result = await invoke(USER_ID);
  assert.equal(result.status, 404);
  assert.equal(emails.length, 0);
});

test("support notification requires an opening message", async () => {
  const { invoke, emails } = setup({ message: null });
  const result = await invoke();
  assert.equal(result.status, 409);
  assert.equal(emails.length, 0);
});

test("support ticket remains saved when the email provider rejects the notification", async () => {
  const { invoke, emails } = setup({ emailResult: { data: null, error: new Error("provider unavailable"), provider: "resend" } });
  const result = await invoke();
  assert.equal(result.status, 503);
  assert.match(result.payload.error, /ticket is saved/i);
  assert.equal(emails.length, 1);
});
