import assert from "node:assert/strict";
import test from "node:test";
import { filterPlaceholderTestimonials } from "../src/lib/testimonialIntegrity.ts";

test("template identities and canned copy are hidden from website proof", () => {
  const visible = filterPlaceholderTestimonials([
    { name: "Verified Client", text: "Real sounding but generated copy." },
    { name: "Local Customer", text: "The team explained every step and helped us choose the right solution without pressure." },
    { name: "A. Tan", text: "The team explained the schedule clearly and arrived on time." },
  ]);

  assert.deepEqual(visible, [
    { name: "A. Tan", text: "The team explained the schedule clearly and arrived on time." },
  ]);
});

test("blank testimonial bodies are excluded", () => {
  assert.deepEqual(filterPlaceholderTestimonials([
    { name: "A. Tan", text: " " },
    { name: "A. Tan", text: "The process was clear and professional." },
  ]), [
    { name: "A. Tan", text: "The process was clear and professional." },
  ]);
});
