import test from "node:test";
import assert from "node:assert/strict";
import { media, tour } from "../src/components/property/model";
import { buildPagesFromBlueprint } from "../src/constants/pageBlueprints";
test("real estate home offers layouts without invented inventory", () => {
  for (const sourceDriven of [false, true]) {
    const [home] = buildPagesFromBlueprint({
      businessName: "Example",
      nicheId: "real-estate-v1",
      plan: "business",
      sourceDriven,
    });
    assert.deepEqual(
      home.sections.find((s) => s.type === "hero")?.content.propertyShowcase,
      { layout: "residence", units: [], video: "" },
    );
  }
});
test("tours only embed validated video IDs or native media", () => {
  assert.equal(
    tour("https://youtu.be/abcdefghijk")?.src,
    "https://www.youtube-nocookie.com/embed/abcdefghijk",
  );
  assert.equal(tour("https://example.org/a.mp4?v=1")?.embed, false);
  for (const v of [
    "javascript:alert(1)",
    "http://example.org/a.mp4",
    "//host/a.mp4",
    "https://user:password@example.org/a.mp4",
    "",
  ])
    assert.equal(media(v), "");
  assert.equal(
    tour("https://youtube.com.example.org/watch?v=abcdefghijk"),
    null,
  );
});
