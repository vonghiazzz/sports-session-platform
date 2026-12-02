import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCostInput,
  buildReport,
  buildScenario,
  DEFAULT_HOST_COUNTS,
  DEFAULT_PACKAGE_PRICES_VND,
} from "./infrastructure-cost.mjs";

test("verified Vercel and Render costs stay zero while provider/account gaps remain explicit", () => {
  const input = buildCostInput();
  assert.equal(input.costs.vercel, 0);
  assert.equal(input.costs.render, 0);
  assert.deepEqual(input.unknownCostKeys, ["supabase", "domain", "monitoring", "backup"]);
  assert.equal(input.isComplete, false);
  assert.equal(input.knownMonthlyCostVnd, 0);
});

test("complete inputs produce the required Host/package scenario matrix", () => {
  const report = buildReport({
    costs: {
      supabase: 500000,
      domain: 30000,
      monitoring: 0,
      backup: 70000,
      other: 0,
    },
  });

  assert.equal(report.isComplete, true);
  assert.equal(
    report.scenarios.length,
    DEFAULT_HOST_COUNTS.length * DEFAULT_PACKAGE_PRICES_VND.length,
  );
  assert.equal(report.knownMonthlyCostVnd, 600000);

  const scenario = report.scenarios.find(
    (item) => item.hostCount === 10 && item.packagePriceVnd === 199000,
  );
  assert.ok(scenario);
  assert.equal(scenario.monthlyRevenueVnd, 1990000);
  assert.equal(scenario.monthlySessions, 200);
  assert.equal(scenario.monthlyPlayerEntries, 3200);
  assert.equal(scenario.monthlyMarginVnd, 1390000);
  assert.equal(scenario.breakEvenHosts, 4);
  assert.equal(scenario.costPerHostVnd, 60000);
  assert.equal(scenario.costPerSessionVnd, 3000);
  assert.equal(scenario.costPerPlayerEntryVnd, 187.5);
});

test("zero-session assumptions do not fabricate per-session or per-player costs", () => {
  const scenario = buildScenario({
    hostCount: 5,
    packagePriceVnd: 99000,
    sessionsPerHost: 0,
    playersPerSession: 16,
    monthlyCostVnd: 100000,
  });

  assert.equal(scenario.monthlySessions, 0);
  assert.equal(scenario.monthlyPlayerEntries, 0);
  assert.equal(scenario.costPerSessionVnd, null);
  assert.equal(scenario.costPerPlayerEntryVnd, null);
});

test("negative monetary inputs are rejected", () => {
  assert.throws(
    () =>
      buildCostInput({
        supabase: -1,
        domain: 0,
        monitoring: 0,
        backup: 0,
      }),
    /supabase must be a non-negative number/,
  );
});
