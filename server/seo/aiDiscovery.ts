export const AI_DISCOVERY_CRAWLERS = ["OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"] as const;

type RobotsGroup = { agents: string[]; rules: Array<{ directive: "allow" | "disallow"; path: string }> };

function parseRobotsGroups(input: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    if (!line) continue;
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current && value.startsWith("/")) {
      current.rules.push({ directive: key, path: value });
    }
  }
  return groups;
}

function isBlockedByRobots(groups: RobotsGroup[], agent: string): boolean {
  const matching = groups.filter((group) => group.agents.includes(agent.toLowerCase()));
  const selected = matching.length ? matching : groups.filter((group) => group.agents.includes("*"));
  const rules = selected.flatMap((group) => group.rules).filter((rule) => rule.path === "/");
  if (!rules.length) return false;
  const mostSpecific = rules.reduce((max, rule) => Math.max(max, rule.path.length), 0);
  const winners = rules.filter((rule) => rule.path.length === mostSpecific);
  return winners.some((rule) => rule.directive === "disallow") && !winners.some((rule) => rule.directive === "allow");
}

export function analyzeAiDiscovery(input: { robotsTxt?: string; llmsTxt?: string }) {
  const robotsTxt = String(input.robotsTxt || "");
  const llmsTxt = String(input.llmsTxt || "").trim();
  const groups = parseRobotsGroups(robotsTxt);
  const blockedAgents = AI_DISCOVERY_CRAWLERS.filter((agent) => isBlockedByRobots(groups, agent));
  const usefulLlmsTxt = llmsTxt.length >= 80 && /(^|\n)\s*#\s+\S/m.test(llmsTxt);
  const checks = {
    robotsPolicyFound: Boolean(robotsTxt.trim()),
    aiCrawlerAccessNotBlocked: blockedAgents.length === 0,
    llmsTxtFound: Boolean(llmsTxt),
    llmsTxtHasUsefulContent: usefulLlmsTxt,
  };
  const recommendations: Record<string, string> = {
    robotsPolicyFound: "Publish a robots.txt file that clearly defines your preferred crawl policy. Do not block important search crawlers accidentally.",
    aiCrawlerAccessNotBlocked: "Review robots.txt rules for OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended. Allow access only where it matches your publishing and privacy policy.",
    llmsTxtFound: "Consider publishing /llms.txt with a concise, maintained guide to your business, services and most useful public pages. This is an emerging convention, not a ranking requirement.",
    llmsTxtHasUsefulContent: "Expand llms.txt with a clear heading, factual business description, core services and links to canonical public resources. Keep it accurate and current.",
  };
  const passed = Object.values(checks).filter(Boolean).length;
  return {
    score: Math.round((passed / Object.keys(checks).length) * 100),
    checks,
    recommendations,
    blockedAgents,
  };
}
