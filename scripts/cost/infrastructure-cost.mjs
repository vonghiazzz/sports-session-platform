import { pathToFileURL } from "node:url";

#!/usr/bin/env node

export const DEFAULT_HOST_COUNTS = Object.freeze([5, 10, 50, 100, 500, 1000]);
export const DEFAULT_PACKAGE_PRICES_VND = Object.freeze([99000, 199000, 299000]);

const VERIFIED_ZERO_COSTS = Object.freeze({
  vercel: 0,
  render: 0,
});

const REQUIRED_COST_KEYS = Object.freeze([
  "supabase",
  "domain",
  "monitoring",
  "backup",
]);

function parseNonNegativeNumber(name, value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return number;
}

function parsePositiveNumber(name, value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new Error(`${name} must be greater than 0`);
  }
  return number;
}

function parseList(name, value, validator) {
  const items = String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => validator(name, item));
  if (items.length === 0) {
    throw new Error(`${name} must contain at least one value`);
  }
  return items;
}

export function buildCostInput(overrides = {}) {
  const costs = {
    ...VERIFIED_ZERO_COSTS,
    supabase: overrides.supabase ?? null,
    domain: overrides.domain ?? null,
    monitoring: overrides.monitoring ?? null,
    backup: overrides.backup ?? null,
    other: overrides.other ?? 0,
  };

  for (const [key, value] of Object.entries(costs)) {
    if (value !== null) {
      costs[key] = parseNonNegativeNumber(key, value);
    }
  }

  const unknownCostKeys = REQUIRED_COST_KEYS.filter((key) => costs[key] === null);
  const knownMonthlyCostVnd = Object.values(costs)
    .filter((value) => value !== null)
    .reduce((sum, value) => sum + value, 0);

  return {
    costs,
    unknownCostKeys,
    knownMonthlyCostVnd,
    isComplete: unknownCostKeys.length === 0,
  };
}

export function buildScenario({
  hostCount,
  packagePriceVnd,
  sessionsPerHost = 20,
  playersPerSession = 16,
  monthlyCostVnd,
}) {
  const hosts = parsePositiveNumber("hostCount", hostCount);
  const price = parseNonNegativeNumber("packagePriceVnd", packagePriceVnd);
  const sessions = parseNonNegativeNumber("sessionsPerHost", sessionsPerHost);
  const players = parseNonNegativeNumber("playersPerSession", playersPerSession);
  const monthlyCost = parseNonNegativeNumber("monthlyCostVnd", monthlyCostVnd);

  const monthlyRevenueVnd = hosts * price;
  const monthlySessions = hosts * sessions;
  const monthlyPlayerEntries = monthlySessions * players;
  const monthlyMarginVnd = monthlyRevenueVnd - monthlyCost;

  return {
    hostCount: hosts,
    packagePriceVnd: price,
    monthlyRevenueVnd,
    monthlySessions,
    monthlyPlayerEntries,
    monthlyMarginVnd,
    costPerHostVnd: monthlyCost / hosts,
    costPerSessionVnd: monthlySessions === 0 ? null : monthlyCost / monthlySessions,
    costPerPlayerEntryVnd: monthlyPlayerEntries === 0 ? null : monthlyCost / monthlyPlayerEntries,
    breakEvenHosts: price === 0 ? null : Math.ceil(monthlyCost / price),
  };
}

export function buildReport({
  costs = {},
  hostCounts = DEFAULT_HOST_COUNTS,
  packagePricesVnd = DEFAULT_PACKAGE_PRICES_VND,
  sessionsPerHost = 20,
  playersPerSession = 16,
} = {}) {
  const costInput = buildCostInput(costs);
  const normalizedHosts = hostCounts.map((value) => parsePositiveNumber("hostCounts", value));
  const normalizedPrices = packagePricesVnd.map((value) => parseNonNegativeNumber("packagePricesVnd", value));

  const scenarios = costInput.isComplete
    ? normalizedPrices.flatMap((packagePriceVnd) =>
        normalizedHosts.map((hostCount) =>
          buildScenario({
            hostCount,
            packagePriceVnd,
            sessionsPerHost,
            playersPerSession,
            monthlyCostVnd: costInput.knownMonthlyCostVnd,
          }),
        ),
      )
    : [];

  return {
    currency: "VND",
    verifiedAccountFacts: {
      vercelPlan: "Hobby",
      vercelMonthlyBaseVnd: 0,
      renderPlan: "Free",
      renderMonthlyBaseVnd: 0,
    },
    publicUpgradeReferences: {
      vercelProUsdPerMonth: 20,
      supabaseProUsdPerMonthFrom: 25,
    },
    assumptions: {
      sessionsPerHost: parseNonNegativeNumber("sessionsPerHost", sessionsPerHost),
      playersPerSession: parseNonNegativeNumber("playersPerSession", playersPerSession),
    },
    ...costInput,
    scenarios,
  };
}

function parseArgs(argv) {
  const args = {};
  for (const token of argv) {
    if (!token.startsWith("--") || !token.includes("=")) {
      throw new Error(`Unknown argument: ${token}`);
    }
    const [rawKey, ...rawValue] = token.slice(2).split("=");
    args[rawKey] = rawValue.join("=");
  }
  return args;
}

function cli() {
  const args = parseArgs(process.argv.slice(2));
  const costs = {
    supabase: args["supabase-vnd"],
    domain: args["domain-vnd"],
    monitoring: args["monitoring-vnd"],
    backup: args["backup-vnd"],
    other: args["other-vnd"] ?? 0,
  };

  const report = buildReport({
    costs,
    hostCounts: args["hosts"]
      ? parseList("hosts", args["hosts"], parsePositiveNumber)
      : DEFAULT_HOST_COUNTS,
    packagePricesVnd: args["packages"]
      ? parseList("packages", args["packages"], parseNonNegativeNumber)
      : DEFAULT_PACKAGE_PRICES_VND,
    sessionsPerHost: args["sessions-per-host"] ?? 20,
    playersPerSession: args["players-per-session"] ?? 16,
  });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.isComplete) {
    process.stderr.write(
      `Cost model incomplete: provide ${report.unknownCostKeys
        .map((key) => `--${key}-vnd=<monthly VND>`)
        .join(", ")}\n`,
    );
    process.exitCode = 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli();
}
