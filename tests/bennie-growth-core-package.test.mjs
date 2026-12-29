import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const archivePath = "dist/downloads/bennie-growth-core.zip";

function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function unzipStore(buffer) {
  const files = new Map();
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const method = buffer.readUInt16LE(offset + 8);
    const expectedCrc = buffer.readUInt32LE(offset + 14);
    const size = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString("utf8");
    const start = offset + 30 + nameLength + extraLength;
    const bytes = buffer.subarray(start, start + size);
    assert.equal(method, 0, "plugin package uses deterministic store compression");
    assert.equal(crc32(bytes), expectedCrc, "ZIP CRC must match each file");
    files.set(name, bytes.toString("utf8"));
    offset = start + size;
  }
  assert.equal(buffer.readUInt32LE(offset), 0x02014b50, "central directory must exist");
  assert.equal(buffer.readUInt32LE(buffer.length - 22), 0x06054b50, "end of central directory must exist");
  assert.equal(buffer.readUInt16LE(buffer.length - 12), files.size);
  return files;
}

test("Bennie Growth Core builds a valid, installable WordPress plugin ZIP", async () => {
  execFileSync(process.execPath, ["scripts/package-bennie-growth-core.mjs"], { stdio: "pipe" });
  const archive = await readFile(archivePath);
  assert.ok(archive.length > 1000 && archive.length < 2 * 1024 * 1024);
  const files = unzipStore(archive);
  assert.ok(files.has("bennie-growth-core/bennie-growth-core.php"));
  assert.ok(files.has("bennie-growth-core/assets/form.js"));
  assert.ok(files.has("bennie-growth-core/assets/form.css"));
  assert.ok(files.has("bennie-growth-core/uninstall.php"));
  const main = files.get("bennie-growth-core/bennie-growth-core.php");
  assert.match(main, /Plugin Name: Bennie Growth Core/);
  assert.match(main, /register_rest_route/);
  assert.match(main, /manage_options/);
  assert.ok(main.includes("hash_hmac('sha256'"));
  assert.ok(main.includes("wp_privacy_personal_data_exporters"));
  assert.ok(main.includes("retained_until"));
  assert.ok(main.includes("consent_text"));
  assert.ok(main.includes("consented_at"));
  assert.ok(main.includes("delete_data_on_uninstall"));
  assert.ok(main.includes("delete_transient($token_key)"));
  assert.ok(!main.includes("sitefoundry/v1"));
  assert.ok(!main.includes("wp_remote_post") && !main.includes("wp_remote_get"));
  const digest = createHash("sha256").update(archive).digest("hex");
  assert.equal(digest.length, 64);
});
