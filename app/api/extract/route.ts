import { extractPolicy, hasKey, friendlyError } from "@/lib/ai";

export const maxDuration = 60;
const MAX_BYTES = 4 * 1024 * 1024; // Vercel limits request bodies to 4.5 MB

export async function POST(req: Request) {
  if (!hasKey()) {
    return Response.json({ error: "Uploading your own policy needs an AI key on the server. Try the sample policy instead." }, { status: 503 });
  }
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file received." }, { status: 400 });
  if (file.type !== "application/pdf") return Response.json({ error: "Please upload a PDF." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "That PDF is over 4 MB." }, { status: 400 });

  try {
    const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const policy = await extractPolicy(b64);
    // The PDF is not stored anywhere. It is sent back so the browser can keep it for questions.
    return Response.json({ policy, pdf: b64 });
  } catch (e) {
    console.error(e);
    return Response.json(friendlyError(e, "We couldn't read this policy. Check that it's the full policy wording, not just the schedule, and try again."), { status: 500 });
  }
}
