import { LiRAError } from "../contracts/errors.js";
import { LocalExtractor, MAX_BYTES } from "./importer.js";

const [, , format, sourceId] = process.argv;
if ((format !== "pdf" && format !== "png" && format !== "jpeg") || !/^[A-Za-z0-9_-]{1,96}$/.test(sourceId ?? "")) process.exit(2);
let size = 0;
const pieces: Buffer[] = [];
try {
  for await (const chunk of process.stdin) {
    size += (chunk as Buffer).length;
    if (size > MAX_BYTES) throw new LiRAError(413, "SOURCE_TOO_LARGE");
    pieces.push(chunk as Buffer);
  }
  const bytes = Buffer.concat(pieces, size);
  try {
    const result = await new LocalExtractor().extract(bytes, format, sourceId!);
    process.stdout.write(JSON.stringify(result));
  } finally { bytes.fill(0); }
} catch (error) {
  const safe = error instanceof LiRAError ? { status: error.status, code: error.code } : { status: 503, code: "SOURCE_WORKER_UNAVAILABLE" };
  process.stdout.write(JSON.stringify({ error: safe }));
}

