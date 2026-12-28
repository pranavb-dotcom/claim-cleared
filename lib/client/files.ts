// Prepares files in the browser before upload: one PDF as it is, or photos shrunk to JPEG.
// Shrinking keeps a 10-photo upload under Vercel's 4.5 MB request limit.

export const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
export const MAX_PHOTOS = 10;
const MAX_SIDE = 1800;

export type Prepared = { files: File[] } | { error: string };

async function shrink(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`Couldn't open "${file.name}". Try a JPG or PNG, or take a screenshot of it.`);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't process that photo.");
  ctx.fillStyle = "#ffffff"; // transparent PNGs become white, not black
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82));
  if (!blob) throw new Error("Your browser couldn't process that photo.");
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

export async function prepareFiles(list: FileList | File[]): Promise<Prepared> {
  const files = Array.from(list);
  if (files.length === 0) return { error: "No file chosen." };
  const pdfs = files.filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
  if (pdfs.length > 0) {
    if (files.length > 1) return { error: "Upload either one PDF or up to 10 photos, not both." };
    const pdf = pdfs[0];
    if (pdf.size > MAX_TOTAL_BYTES) return { error: "That PDF is over 4 MB. Try the policy wording without scanned pages, or upload photos of the key pages." };
    return { files: [pdf.type === "application/pdf" ? pdf : new File([pdf], pdf.name, { type: "application/pdf" })] };
  }
  const images = files.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
  if (images.length !== files.length) return { error: "Please choose a PDF, or photos (JPG, PNG or HEIC)." };
  if (images.length > MAX_PHOTOS) return { error: `Please choose at most ${MAX_PHOTOS} photos.` };
  try {
    const shrunk = await Promise.all(images.map(shrink));
    const total = shrunk.reduce((s, f) => s + f.size, 0);
    if (total > MAX_TOTAL_BYTES) return { error: "Those photos are too large together. Try fewer photos." };
    return { files: shrunk };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't open those photos." };
  }
}
