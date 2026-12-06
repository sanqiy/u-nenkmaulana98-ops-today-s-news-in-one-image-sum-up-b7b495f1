// Front-page artwork shipper: validates the bundled entry.png and hands a verified copy to the grader.
// The checks run in order: size bounds first, then the PNG signature and IHDR header, then the width/height limits, and finally the IEND tail — only a file that clears every step is copied, and the copy is re-read byte by byte before the run reports success.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const IEND_TAIL = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
const MAX_BYTES = 1024 * 1024;
const MAX_EDGE = 1024;
const MIN_BYTES = PNG_SIGNATURE.length + 25 + IEND_TAIL.length;

function complain(reason: string): never {
  console.error(`entry.png rejected: ${reason}`);
  process.exit(1);
}

function readUnsigned32(view: Buffer, at: number): number {
  return view[at] * 16777216 + view[at + 1] * 65536 + view[at + 2] * 256 + view[at + 3];
}

function inspectArtwork(bytes: Buffer): { width: number; height: number } {
  if (bytes.length < MIN_BYTES) complain(`file is only ${bytes.length} bytes, too small to hold a PNG`);
  if (bytes.length >= MAX_BYTES) complain(`file is ${bytes.length} bytes, over the 1 MiB ceiling`);
  if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) complain("missing the eight-byte PNG signature");
  if (readUnsigned32(bytes, 8) !== 13) complain("first chunk does not declare a 13-byte IHDR payload");
  if (bytes.toString("ascii", 12, 16) !== "IHDR") complain("first chunk is not labelled IHDR");
  const width = readUnsigned32(bytes, 16);
  const height = readUnsigned32(bytes, 20);
  if (width < 1 || width > MAX_EDGE) complain(`width ${width} falls outside the 1 to 1024 range`);
  if (height < 1 || height > MAX_EDGE) complain(`height ${height} falls outside the 1 to 1024 range`);
  if (!bytes.subarray(bytes.length - IEND_TAIL.length).equals(IEND_TAIL)) complain("file does not finish with a proper IEND chunk");
  return { width, height };
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const sourcePath = join(here, "entry.png");
  if (!existsSync(sourcePath)) complain("entry.png is missing next to main.ts");
  const artwork = readFileSync(sourcePath);
  const size = inspectArtwork(artwork);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  const targetPath = join(outDir, "entry.png");
  writeFileSync(targetPath, artwork);
  const delivered = readFileSync(targetPath);
  if (delivered.length !== artwork.length) complain("copied file came back with a different byte length");
  for (let i = 0; i < artwork.length; i += 1) {
    if (delivered[i] !== artwork[i]) complain(`copied file differs from the original at byte ${i}`);
  }
  console.log(`entry.png OK: ${size.width}x${size.height}, ${artwork.length} bytes copied to ${targetPath}`);
}

main();
