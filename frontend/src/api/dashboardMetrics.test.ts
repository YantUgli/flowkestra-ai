import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { INITIAL_BUSINESSES } from "./mock.ts";
import {
  buildDashboardActionRows,
  buildFunnelComparisonData,
  buildPeriodTrendSeries,
} from "./dashboardMetrics.ts";

describe("dashboard metrics and chart reconciliation", () => {
  const ws = INITIAL_BUSINESSES[0];

  it("reconciles 30d, 7d, and 1y chart series strictly to recorded/target totals", () => {
    const d30 = buildPeriodTrendSeries(ws, "30d");
    assert.equal(d30.points.length, 4);
    assert.equal(
      d30.points.reduce((sum, p) => sum + p.klikWa, 0),
      d30.totalClicks,
    );
    assert.equal(
      d30.points.reduce((sum, p) => sum + p.order, 0),
      d30.totalOrders,
    );
    assert.equal(d30.totalClicks, 318);
    assert.equal(d30.totalOrders, 64);

    const d7 = buildPeriodTrendSeries(ws, "7d");
    assert.equal(d7.points.length, 7);
    assert.equal(
      d7.points.reduce((sum, p) => sum + p.klikWa, 0),
      ws.briefs[0].isi.target_klik_wa,
    );
    assert.equal(
      d7.points.reduce((sum, p) => sum + p.order, 0),
      ws.briefs[0].isi.target_order,
    );

    const d1y = buildPeriodTrendSeries(ws, "1y");
    assert.equal(d1y.points[3].klikWa, 318);
    assert.equal(d1y.points[3].order, 64);
  });

  it("builds funnel percentages and operational action rows with valid links", () => {
    const funnel = buildFunnelComparisonData(ws);
    assert.equal(funnel.length, 3);
    assert.equal(funnel[0].tahap, "TOFU");
    assert.equal(funnel[0].capaianPersen, 71);
    assert.equal(funnel[1].capaianPersen, 106);
    assert.equal(funnel[2].capaianPersen, 107);

    const rows = buildDashboardActionRows(ws);
    assert.ok(rows.length >= 6);
    assert.ok(rows.every((r) => r.href.startsWith("/")));
  });
});
