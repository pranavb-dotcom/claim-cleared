import { extractPolicy, friendlyError, hasKey } from "@/lib/ai";
import { readDocs } from "@/lib/uploads";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!hasKey()) {
    return Response.json({ error: "Uploading your own policy needs an AI key on the server. Try the sample policy instead." }, { status: 503 });
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "That upload didn't come through. Please try again." }, { status: 400 });
  }
  const read = await readDocs(form);
  if ("error" in read) return Response.json({ error: read.error }, { status: 400 });

  try {
    // The files are read once and not stored anywhere.
    const policy = await extractPolicy(read.docs);
    return Response.json({ policy });
  } catch (e) {
    console.error(e);
    return Response.json(
      friendlyError(e, "We couldn't read this policy. Check that it's the policy wording or clear photos of it, and try again."),
      { status: 500 },
    );
  }
}
