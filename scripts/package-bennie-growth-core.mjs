import { createHash } from "node:crypto";
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";

const root = resolve("wordpress/bennie-growth-core");
const outputDir = resolve("dist/downloads");
const output = join(outputDir, "bennie-growth-core.zip");

function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
  }
  return (value ^ 0xffffffff) >>> 0;
}

async function walk(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error("Plugin package cannot contain symbolic links.");
    if (entry.isDirectory()) result.push(...await walk(path));
    else if (entry.isFile()) result.push(path);
    else throw new Error("Unsupported plugin package entry: " + entry.name);
  }
  return result;
}

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name.replace(/\\/g, "/"), "utf8");
    const bytes = file.bytes;
    const crc = crc32(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(33, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, bytes);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(33, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(bytes.length, 20);
    central.writeUInt32LE(bytes.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + bytes.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const paths = (await walk(root)).sort((a, b) => relative(root, a).localeCompare(relative(root, b), "en"));
if (!paths.some((path) => basename(path) === "bennie-growth-core.php")) {
  throw new Error("Main Bennie Growth Core plugin file is missing.");
}
const files = await Promise.all(paths.map(async (path) => {
  const relativePath = relative(root, path).split(sep).join("/");
  return {
    name: "bennie-growth-core/" + relativePath,
    bytes: await readFile(path),
  };
}));
const archive = zip(files);
if (archive.length > 2 * 1024 * 1024) throw new Error("Bennie Growth Core plugin archive exceeds the 2 MiB delivery limit.");
await mkdir(outputDir, { recursive: true });
await writeFile(output, archive);
const digest = createHash("sha256").update(archive).digest("hex");
await writeFile(output + ".sha256", digest + "  bennie-growth-core.zip\n", "utf8");
process.stdout.write(JSON.stringify({
  output: relative(process.cwd(), output),
  bytes: archive.length,
  files: files.map((file) => file.name),
  sha256: digest,
}) + "\n");
