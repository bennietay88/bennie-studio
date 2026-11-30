import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";

const redirects = [
  ["/images/case-studies/photography/tuition-centre.jpg", "/template-assets/flagship-education.jpg", "c2f9245fb7a3515a1cd9db2cc39c16e4eb3c86a2cf45ae2714d289335a0c43af"],
  ["/images/case-studies/photography/dental-clinic.jpg", "/template-assets/flagship-clinic.jpg", "bdb914e391dde24af5c7564275b3a99d036c81a1f5197826662ebda4c5dfa5d1"],
  ["/images/case-studies/photography/beauty-wellness.jpg", "/template-assets/flagship-beauty.jpg", "7d831867a259e9e770fea25a87cceca48e7350888ee156cb3dbddff2a13c6aa7"],
  ["/images/case-studies/photography/professional-advisory.jpg", "/template-assets/flagship-professional.jpg", "d402e0adcd8e9dc4602dc1596d5e97a068d29a0d7f91e1360aa649eac8ffd9d0"],
  ["/images/case-studies/photography/renovation-contractor.jpg", "/template-assets/flagship-renovation.jpg", "20d97fde34b4ec93a46d6940e37afc3e10fd7cc2b5584a77aeb025f890f7645e"],
] as const;

test("duplicate public image URLs redirect to byte-identical canonical files", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  for (const [source, destination, expectedSha256] of redirects) {
    const sourceFile = `public${source}`;
    const destinationFile = `public${destination}`;
    assert.equal(existsSync(sourceFile), false, `${source} duplicate should be removed`);
    assert.equal(existsSync(destinationFile), true, `${destination} canonical image should exist`);
    const redirect = config.redirects.find((item: any) => item.source === source);
    assert.deepEqual(redirect, { source, destination, permanent: true });
    const digest = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
    assert.equal(digest(destinationFile), expectedSha256, `${source} was byte-identical to its canonical image before consolidation`);
  }
});
