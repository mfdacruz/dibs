/**
 * Region awareness for the multi-region story.
 *
 * Aurora DSQL multi-Region clusters must stay within ONE region set (no
 * cross-continent clusters). The demo uses the documented US set:
 *   peers   us-east-1 (N. Virginia) + us-east-2 (Ohio)
 *   witness us-west-2 (Oregon)        <- witness Regions are US-only today
 * Both peers expose a strongly-consistent endpoint and present one logical DB.
 *
 * For planet-scale we DON'T pretend one cluster spans continents — we geo-partition
 * inventory across per-continent region sets (see SETUP.md "Going global"). Within a
 * cluster, VERCEL_REGION tells us which endpoint served a write, which we stamp onto
 * reservations/orders so the dashboard can show "Virginia won this one, Ohio got the
 * sold-out" — making strong consistency visible rather than theoretical.
 */
const VERCEL_TO_AWS: Record<string, { aws: string; label: string }> = {
  iad1: { aws: "us-east-1", label: "N. Virginia" },
  cle1: { aws: "us-east-2", label: "Ohio" },
  pdx1: { aws: "us-west-2", label: "Oregon (witness)" },
  // Single-region / other-continent endpoints (used for geo-partitioned pools):
  fra1: { aws: "eu-central-1", label: "Frankfurt" },
  dub1: { aws: "eu-west-1", label: "Ireland" },
  hnd1: { aws: "ap-northeast-1", label: "Tokyo" },
  bom1: { aws: "ap-south-1", label: "Mumbai" },
};

export function currentRegion(): { code: string; aws: string; label: string } {
  const code = process.env.VERCEL_REGION ?? process.env.REGION_LABEL ?? "iad1";
  const mapped = VERCEL_TO_AWS[code];
  return { code, aws: mapped?.aws ?? "us-east-1", label: mapped?.label ?? code };
}
