import { friendlyError, hasKey, readBill } from "@/lib/ai";
import { readDocs } from "@/lib/uploads";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!hasKey()) return Response.json({ error: "Reading a hospital estimate needs an AI key on the server." }, { status: 503 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "That upload didn't come through. Please try again." }, { status: 400 });
  }
  const read = await readDocs(form);
  if ("error" in read) return Response.json({ error: read.error }, { status: 400 });
  try {
    const bill = await readBill(read.docs);
    return Response.json({ bill });
  } catch (e) {
    console.error(e);
    const msg = e instanceof Error ? e.message : "";
    const fallback = msg.startsWith("No amounts found")
      ? "No amounts found. Make sure the photo shows the hospital's cost estimate or bill, with the amounts readable."
      : "We couldn't read this estimate. Try a clearer photo, or type the amounts in.";
    return Response.json(friendlyError(e, fallback), { status: 500 });
  }
}
