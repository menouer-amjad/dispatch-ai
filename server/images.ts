import { writeFile } from "node:fs/promises";

/** Decode a `data:image/...;base64,...` URI to raw bytes. */
export function decodeDataUri(uri: string): { buffer: Buffer; ext: string } {
  const m = /^data:image\/([\w+.-]+);base64,(.+)$/s.exec(uri);
  if (!m) throw new Error("not a base64 image data URI");
  const ext = m[1]!.toLowerCase().replace("jpeg", "jpg");
  return { buffer: Buffer.from(m[2]!, "base64"), ext };
}

/** Write a data URI (or bare base64) to `path`. Returns the path written. */
export async function saveImage(uri: string, path = "out.png"): Promise<string> {
  const buffer = uri.startsWith("data:")
    ? decodeDataUri(uri).buffer
    : Buffer.from(uri, "base64");
  await writeFile(path, buffer);
  return path;
}
