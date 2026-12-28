// Checks the files sent with a request: one PDF, or up to 10 photos, 4 MB in all.
// Vercel refuses request bodies over 4.5 MB, so the browser shrinks photos before sending.
import type { DocPart } from "./types";

export const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
export const MAX_PHOTOS = 10;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function readDocs(form: FormData): Promise<{ docs: DocPart[] } | { error: string }> {
  const files = form.getAll("file").filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f);
  if (files.length === 0) return { error: "No file received." };
  const pdfs = files.filter((f) => f.type === "application/pdf");
  const images = files.filter((f) => IMAGE_TYPES.includes(f.type));
  if (pdfs.length + images.length !== files.length) return { error: "Please upload a PDF, or photos in JPG, PNG or WebP format." };
  if (pdfs.length > 1 || (pdfs.length === 1 && images.length > 0)) return { error: "Upload either one PDF or up to 10 photos, not both." };
  if (images.length > MAX_PHOTOS) return { error: `Please upload at most ${MAX_PHOTOS} photos.` };
  const total = files.reduce((s, f) => s + f.size, 0);
  if (total > MAX_TOTAL_BYTES) return { error: "That's over 4 MB in total. Try a smaller PDF, or fewer photos." };
  const docs = await Promise.all(files.map(async (f) => ({ mimeType: f.type, data: Buffer.from(await f.arrayBuffer()).toString("base64") })));
  return { docs };
}
