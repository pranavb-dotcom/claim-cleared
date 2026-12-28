import { connection } from "next/server";
import { hasKey, modelName, provider } from "@/lib/ai";

export async function GET() {
  await connection(); // read the keys at request time, not at build time
  return Response.json({ ai: hasKey(), provider: provider(), model: modelName() });
}
