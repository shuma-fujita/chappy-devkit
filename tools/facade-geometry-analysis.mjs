/** Geometry-only observations for the read-only OSM facade diagnostic.
 * No alternate logo-selection algorithm is applied here.
 */
const rad2deg = 180 / Math.PI;
const rounded = value => Math.round(value * 100) / 100;
export function turnDegrees(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return null;
  const dot = a[0] * b[0] + a[1] * b[1];
  const cross = a[0] * b[1] - a[1] * b[0];
  return rounded(Math.abs(Math.atan2(cross, dot) * rad2deg));
}

/** Translate a selector road hit back to the input way and highway type.
 * The selector uses the first nearest road segment when distances tie.
 */
export function roadSource(edge, segments) {
  if (!edge?.road || !Array.isArray(edge.mid) || !Array.isArray(edge.normal)) return null;
  let nearest = null;
  for (const segment of segments) {
    const [a, b] = segment.pair;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1,
      ((edge.mid[0] - a[0]) * dx + (edge.mid[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const point = [a[0] + dx * t, a[1] + dz * t];
    const vx = point[0] - edge.mid[0], vz = point[1] - edge.mid[1];
    const forward = vx * edge.normal[0] + vz * edge.normal[1];
    const lateral = Math.abs(vx * edge.normal[1] - vz * edge.normal[0]);
    if (forward <= .01 || forward > 35 || lateral > edge.len / 2 + 3) continue;
    const distance = Math.hypot(vx, vz);
    if (!nearest || distance < nearest.distance)
      nearest = {way_id: segment.way_id, highway: segment.highway, distance};
  }
  // Fail closed on mismatches: do not invent a road attribution.
  if (!nearest || Math.abs(nearest.distance - edge.road.distance) > 1e-5) return null;
  return {way_id: nearest.way_id, highway: nearest.highway,
    distance_m: rounded(nearest.distance)};
}

/** Explain which polygon edges the real Komorebi selector grouped and chose.
 * `groups` is the actual selector's frontageGroups output; not a reimplementation.
 */
export function analyzeFrontages(allEdges, groups, chosenLogoEdges,
  {microWallMaxM = .75, cornerDegrees = 70, parallelDegrees = 25} = {}) {
  const byIndex = new Map(allEdges.map(edge => [edge.i, edge]));
  const count = allEdges.length;
  const chosen = new Set(chosenLogoEdges);
  const microJogs = [];
  if (count >= 3) for (let i = 0; i < count; i++) {
    const left = byIndex.get((i - 1 + count) % count);
    const wall = byIndex.get(i);
    const right = byIndex.get((i + 1) % count);
    if (!left || !right || !wall || left.blocked || wall.blocked || right.blocked ||
      wall.len > microWallMaxM) continue;
    const entry = turnDegrees(left.normal, wall.normal);
    const exit = turnDegrees(wall.normal, right.normal);
    const net = turnDegrees(left.normal, right.normal);
    if (entry >= cornerDegrees && exit >= cornerDegrees && net <= parallelDegrees)
      microJogs.push({edge_index: i, length_m: rounded(wall.len),
        entry_turn_degrees: entry, exit_turn_degrees: exit,
        neighboring_directions_diff_degrees: net});
  }
  const frontageGroups = groups.map((run, groupIndex) => {
    const length = run.reduce((sum, edge) => sum + edge.len, 0);
    const midArc = length / 2;
    let offset = 0;
    let midpointEdgeIndex = null;
    let chosenMidpointOffset = null;
    for (const edge of run) {
      if (midpointEdgeIndex === null && midArc <= offset + edge.len + 1e-8)
        midpointEdgeIndex = edge.i;
      if (chosen.has(edge.i))
        chosenMidpointOffset = Math.abs(offset + edge.len / 2 - midArc);
      offset += edge.len;
    }
    const turnSequence = run.slice(1).map((edge, i) => turnDegrees(run[i].normal, edge.normal));
    const net = run.length > 1 ? turnDegrees(run[0].normal, run.at(-1).normal) : 0;
    const cumulative = turnSequence.reduce((sum, angle) => sum + angle, 0);
    return {
      group_index: groupIndex,
      edge_indices: run.map(edge => edge.i),
      length_m: rounded(length),
      road_eligible: run.some(edge => edge.roadEligible),
      drawable_edges: run.filter(edge => edge.len >= 1.2).map(edge => edge.i),
      chosen_logo_edges: run.filter(edge => chosen.has(edge.i)).map(edge => edge.i),
      frontage_midpoint_edge: midpointEdgeIndex,
      chosen_wall_midpoint_offset_m: chosenMidpointOffset === null ? null : rounded(chosenMidpointOffset),
      chosen_wall_contains_frontage_midpoint: run.some(edge => chosen.has(edge.i) && edge.i === midpointEdgeIndex),
      net_heading_change_degrees: net,
      cumulative_turn_degrees: rounded(cumulative),
      max_adjacent_turn_degrees: rounded(Math.max(0, ...turnSequence)),
      gradual_major_bend: net >= cornerDegrees &&
        turnSequence.length > 0 && turnSequence.every(angle => angle < cornerDegrees)
    };
  });
  return {actual_frontage_groups: frontageGroups,
    geometry_observations: {
      micro_jog_edges: microJogs,
      gradual_major_bend_groups: frontageGroups.filter(g => g.gradual_major_bend).map(g => g.group_index),
      logo_wall_center_offset_over_2m_groups: frontageGroups.filter(g =>
        g.chosen_wall_midpoint_offset_m !== null && g.chosen_wall_midpoint_offset_m > 2).map(g => g.group_index)
    }};
}
