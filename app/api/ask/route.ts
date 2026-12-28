import { askPolicy, friendlyError, hasKey } from "@/lib/ai";
import { PolicyFactsSchema } from "@/lib/schema";
import type { PolicyFacts } from "@/lib/types";
import { readDocs } from "@/lib/uploads";

export const maxDuration = 60;

function parseJsonField(form: FormData, name: string): unknown {
  const v = form.get(name);
  if (typeof v !== "string") return undefined;
  try {
    return JSON.parse(v);
  } catch {
    return undefined;
  }
}

export async function POST(req: Request) {
  if (!hasKey()) return Response.json({ error: "Questions about your own policy need an AI key on the server." }, { status: 503 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "That question didn't come through. Please try again." }, { status: 400 });
  }
  const question = form.get("question");
  if (typeof question !== "string" || !question.trim()) return Response.json({ error: "Please type a question." }, { status: 400 });
  const read = await readDocs(form);
  if ("error" in read) return Response.json({ error: read.error }, { status: 400 });

  const rawHistory = parseJsonField(form, "history");
  const history = Array.isArray(rawHistory)
    ? rawHistory
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .map((m) => ({ role: m.role as "user" | "assistant", content: String(m.content).slice(0, 4000) }))
    : [];
  const facts = PolicyFactsSchema.safeParse(parseJsonField(form, "facts"));

  try {
    const answer = await askPolicy(read.docs, question.slice(0, 1000), history, facts.success ? (facts.data as PolicyFacts) : undefined);
    return Response.json({ answer });
  } catch (e) {
    console.error(e);
    return Response.json(friendlyError(e, "Something went wrong answering that. Please try again."), { status: 500 });
  }
}
