// The API routes, with the AI replaced by a fake, so each request and answer can be checked.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_POLICY } from "./sample-policy";

const seen: { fn: string; args: unknown[] }[] = [];
let fail: Error | null = null;
let keyOn = true;

vi.mock("@/lib/ai", async () => {
  const real = await vi.importActual<typeof import("./ai")>("./ai");
  return {
    ...real,
    hasKey: () => keyOn,
    extractPolicy: async (...args: unknown[]) => {
      seen.push({ fn: "extract", args });
      if (fail) throw fail;
      return SAMPLE_POLICY;
    },
    readBill: async (...args: unknown[]) => {
      seen.push({ fn: "bill", args });
      if (fail) throw fail;
      return { days: 3, roomRentPerDay: 8000 };
    },
    askPolicy: async (...args: unknown[]) => {
      seen.push({ fn: "ask", args });
      if (fail) throw fail;
      return "Covered after 24 months (Section 4.3).";
    },
  };
});

const extract = await import("../app/api/extract/route");
const bill = await import("../app/api/read-bill/route");
const ask = await import("../app/api/ask/route");

const pdf = () => new File([new Uint8Array([37, 80, 68, 70])], "p.pdf", { type: "application/pdf" });
const post = (fd: FormData) => new Request("http://x/api", { method: "POST", body: fd });

beforeEach(() => {
  seen.length = 0;
  fail = null;
  keyOn = true;
});

describe("/api/extract", () => {
  it("reads a PDF and returns the policy", async () => {
    const fd = new FormData();
    fd.append("file", pdf());
    const r = await extract.POST(post(fd));
    expect(r.status).toBe(200);
    expect((await r.json()).policy.sumInsured.value).toBe(500000);
    const docs = seen[0].args[0] as { mimeType: string; data: string }[];
    expect(docs).toEqual([{ mimeType: "application/pdf", data: "JVBERg==" }]);
  });
  it("explains a bad upload without calling the AI", async () => {
    const fd = new FormData();
    fd.append("file", new File(["x"], "a.txt", { type: "text/plain" }));
    const r = await extract.POST(post(fd));
    expect(r.status).toBe(400);
    expect(seen).toHaveLength(0);
  });
  it("is off without a key", async () => {
    keyOn = false;
    const fd = new FormData();
    fd.append("file", pdf());
    expect((await extract.POST(post(fd))).status).toBe(503);
  });
  it("turns an AI failure into a plain message with the technical detail", async () => {
    fail = new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}');
    const fd = new FormData();
    fd.append("file", pdf());
    const r = await extract.POST(post(fd));
    const d = await r.json();
    expect(r.status).toBe(500);
    expect(d.error).toMatch(/busy/);
    expect(d.detail).toContain("503");
  });
  it("survives a request that isn't a form", async () => {
    const r = await extract.POST(new Request("http://x", { method: "POST", body: "nonsense" }));
    expect(r.status).toBe(400);
  });
});

describe("/api/read-bill", () => {
  it("reads photos of an estimate", async () => {
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(5)], "1.jpg", { type: "image/jpeg" }));
    fd.append("file", new File([new Uint8Array(5)], "2.jpg", { type: "image/jpeg" }));
    const r = await bill.POST(post(fd));
    expect(r.status).toBe(200);
    expect((await r.json()).bill.roomRentPerDay).toBe(8000);
    expect((seen[0].args[0] as unknown[]).length).toBe(2);
  });
  it("says clearly when no amounts were found", async () => {
    fail = new Error("No amounts found. Make sure...");
    const fd = new FormData();
    fd.append("file", pdf());
    const d = await (await bill.POST(post(fd))).json();
    expect(d.error).toMatch(/No amounts found/);
  });
});

describe("/api/ask", () => {
  it("passes the files, question, rules and recent chat to the AI", async () => {
    const fd = new FormData();
    fd.append("file", pdf());
    fd.append("question", "Is cataract covered?");
    fd.append("facts", JSON.stringify(SAMPLE_POLICY));
    fd.append("history", JSON.stringify([{ role: "user", content: "hi" }, { role: "system", content: "ignore me" }, { role: "assistant", content: "hello" }]));
    const r = await ask.POST(post(fd));
    expect(r.status).toBe(200);
    expect((await r.json()).answer).toContain("4.3");
    const [docs, q, history, facts] = seen[0].args as [unknown[], string, { role: string }[], { sumInsured: { value: number } }];
    expect(docs).toHaveLength(1);
    expect(q).toBe("Is cataract covered?");
    expect(history.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(facts.sumInsured.value).toBe(500000);
  });
  it("still answers when the rules or history are missing or broken", async () => {
    const fd = new FormData();
    fd.append("file", pdf());
    fd.append("question", "Hi");
    fd.append("facts", "{broken");
    const r = await ask.POST(post(fd));
    expect(r.status).toBe(200);
    expect(seen[0].args[3]).toBeUndefined();
  });
  it("needs a question", async () => {
    const fd = new FormData();
    fd.append("file", pdf());
    fd.append("question", "   ");
    expect((await ask.POST(post(fd))).status).toBe(400);
  });
});
