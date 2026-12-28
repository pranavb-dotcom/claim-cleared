import { connection } from "next/server";
import { hasKey, MODEL } from "@/lib/claude";

export async function GET() {
  await connection(); // read the key at request time, not at build time
  return Response.json({ ai: hasKey(), model: hasKey() ? MODEL : null });
}
