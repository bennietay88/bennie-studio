import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";

const cases = [
  { name: "concept-renovation-v2.jpg", width: 1586, height: 992, bytes: 452_655 },
  { name: "concept-beauty-v2.jpg", width: 1672, height: 941, bytes: 411_604 },
];

function jpegDimensions(buffer: Buffer) {
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) { offset++; continue; }
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

test("large public concept images retain their URLs, dimensions and JPEG format under 500 KB", () => {
  for (const asset of cases) {
    const path = new URL(`../public/template-assets/${asset.name}`, import.meta.url);
    const buffer = readFileSync(path);
    assert.equal(buffer.subarray(0, 3).toString("hex"), "ffd8ff", asset.name);
    assert.equal(statSync(path).size, asset.bytes, asset.name);
    assert.ok(statSync(path).size < 500_000, asset.name);
    assert.deepEqual(jpegDimensions(buffer), { width: asset.width, height: asset.height }, asset.name);
  }
});

test("resource catalog and template definitions keep referencing the established public URLs", () => {
  const resources = readFileSync(new URL("../src/content/resources.ts", import.meta.url), "utf8");
  const templates = readFileSync(new URL("../src/constants/nicheTemplates.ts", import.meta.url), "utf8");
  for (const asset of cases) {
    assert.match(resources, new RegExp(`/template-assets/${asset.name}`));
    assert.match(templates, new RegExp(`/template-assets/${asset.name}`));
  }
});
