import assert from "node:assert/strict";
import test from "node:test";
import { analyzeAiDiscovery } from "../server/seo/aiDiscovery.js";

test("AI discovery audit detects explicit wildcard blocks", () => {
  const result = analyzeAiDiscovery({
    robotsTxt: "User-agent: *\nDisallow: /",
    llmsTxt: "",
  });
  assert.equal(result.checks.aiCrawlerAccessNotBlocked, false);
  assert.equal(result.blockedAgents.length, 4);
});

test("specific AI crawler allow rules override wildcard block rules", () => {
  const result = analyzeAiDiscovery({
    robotsTxt: "User-agent: *\nDisallow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: Google-Extended\nAllow: /",
    llmsTxt: "# Bennie Studio\n\nA practical website and digital growth service for small businesses.\n\n## Services\n- Managed websites\n- Custom websites",
  });
  assert.equal(result.checks.aiCrawlerAccessNotBlocked, true);
  assert.equal(result.checks.llmsTxtHasUsefulContent, true);
  assert.equal(result.blockedAgents.length, 0);
});

test("missing optional discovery files are reported without throwing", () => {
  const result = analyzeAiDiscovery({});
  assert.equal(result.checks.robotsPolicyFound, false);
  assert.equal(result.checks.llmsTxtFound, false);
  assert.equal(result.score, 25);
});

test("an empty llms.txt is not treated as useful content", () => {
  const result = analyzeAiDiscovery({ llmsTxt: "Welcome to our website" });
  assert.equal(result.checks.llmsTxtFound, true);
  assert.equal(result.checks.llmsTxtHasUsefulContent, false);
});
