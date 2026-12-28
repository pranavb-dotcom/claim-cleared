import { askPolicy, hasKey, friendlyError } from "@/lib/ai";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!hasKey()) return Response.json({ error: "Questions about your own policy need an API key on the server." }, { status: 503 });
  const { pdf, question, history } = await req.json();
  if (typeof pdf !== "string" || typeof question !== "string" || !question.trim()) {
    return Response.json({ error: "Missing policy or question." }, { status: 400 });
  }
  try {
    const answer = await askPolicy(pdf, question.slice(0, 1000), Array.isArray(history) ? history : []);
    return Response.json({ answer });
  } catch (e) {
    console.error(e);
    return Response.json({ error: friendlyError(e, "Something went wrong answering that. Please try again.") }, { status: 500 });
  }
}
