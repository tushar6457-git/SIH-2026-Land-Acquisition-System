/**
 * RFC 7946 GeoJSON validator for Polygon and MultiPolygon geometries (WGS 84 [lon, lat]).
 * Used for the Windows GeoJSON/JSONB fallback — NOT PostGIS.
 */

const MAX_TOTAL_VERTICES = 2000;
const EARTH_RADIUS_M = 6378137;
const DEG_TO_RAD = Math.PI / 180;

function orient(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(ax, ay, bx, by, px, py) {
  const eps = 1e-12;
  return (
    px >= Math.min(ax, bx) - eps &&
    px <= Math.max(ax, bx) + eps &&
    py >= Math.min(ay, by) - eps &&
    py <= Math.max(ay, by) + eps
  );
}

function segmentsIntersect(p1, p2, p3, p4) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const [x3, y3] = p3;
  const [x4, y4] = p4;
  const d1 = orient(x1, y1, x2, y2, x3, y3);
  const d2 = orient(x1, y1, x2, y2, x4, y4);
  const d3 = orient(x3, y3, x4, y4, x1, y1);
  const d4 = orient(x3, y3, x4, y4, x2, y2);
  const eps = 1e-12;

  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
      ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    return true;
  }
  if (Math.abs(d1) <= eps && onSegment(x1, y1, x2, y2, x3, y3)) return true;
  if (Math.abs(d2) <= eps && onSegment(x1, y1, x2, y2, x4, y4)) return true;
  if (Math.abs(d3) <= eps && onSegment(x3, y3, x4, y4, x1, y1)) return true;
  if (Math.abs(d4) <= eps && onSegment(x3, y3, x4, y4, x2, y2)) return true;
  return false;
}

function ringHasSelfIntersection(ring) {
  const edgeCount = ring.length - 1;
  for (let i = 0; i < edgeCount; i += 1) {
    const a1 = ring[i];
    const a2 = ring[i + 1];
    for (let j = i + 1; j < edgeCount; j += 1) {
      if (j === i) continue;
      // Adjacent edges share a vertex (including first & last)
      if (j === i + 1 || (i === 0 && j === edgeCount - 1)) continue;
      const b1 = ring[j];
      const b2 = ring[j + 1];
      if (segmentsIntersect(a1, a2, b1, b2)) {
        return true;
      }
    }
  }
  return false;
}

function ringSignedAreaSqm(ring) {
  // Spherical polygon area approximation (Chamberlain-Duquette)
  let total = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    total += (lon2 - lon1) * DEG_TO_RAD * (2 + Math.sin(lat1 * DEG_TO_RAD) + Math.sin(lat2 * DEG_TO_RAD));
  }
  return (total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2;
}

function validateLinearRing(ring, pathLabel, state) {
  if (!Array.isArray(ring)) {
    throw new Error(`${pathLabel} must be an array of positions`);
  }
  if (ring.length < 4) {
    throw new Error(`${pathLabel} must contain at least 4 positions`);
  }

  for (let i = 0; i < ring.length; i += 1) {
    const pos = ring[i];
    if (!Array.isArray(pos) || pos.length < 2 || pos.length > 3) {
      throw new Error(`${pathLabel}[${i}] must be a [lon, lat] position array`);
    }
    const [lon, lat] = pos;
    if (typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat)) {
      throw new Error(`${pathLabel}[${i}] coordinates must be finite numbers`);
    }
    if (lon < -180 || lon > 180) {
      throw new Error(`${pathLabel}[${i}] longitude ${lon} out of range [-180, 180]`);
    }
    if (lat < -90 || lat > 90) {
      throw new Error(`${pathLabel}[${i}] latitude ${lat} out of range [-90, 90]`);
    }

    state.vertexCount += 1;
    if (state.vertexCount > MAX_TOTAL_VERTICES) {
      throw new Error(`Geometry exceeds maximum vertex limit (${MAX_TOTAL_VERTICES})`);
    }
    if (lon < state.minLon) state.minLon = lon;
    if (lon > state.maxLon) state.maxLon = lon;
    if (lat < state.minLat) state.minLat = lat;
    if (lat > state.maxLat) state.maxLat = lat;
  }

  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw new Error(`${pathLabel} must be closed (first and last positions must match)`);
  }

  if (ringHasSelfIntersection(ring)) {
    throw new Error(`${pathLabel} must not self-intersect`);
  }

  const absArea = Math.abs(ringSignedAreaSqm(ring));
  if (absArea < 0.01) {
    throw new Error(`${pathLabel} has zero or degenerate area`);
  }
  return absArea;
}

function validatePolygonCoordinates(rings, label, state) {
  if (!Array.isArray(rings) || rings.length === 0) {
    throw new Error(`${label} must contain at least one linear ring`);
  }
  const outerArea = validateLinearRing(rings[0], `${label}[0]`, state);
  let holeArea = 0;
  for (let i = 1; i < rings.length; i += 1) {
    holeArea += validateLinearRing(rings[i], `${label}[${i}]`, state);
  }
  if (holeArea >= outerArea) {
    throw new Error(`${label} interior rings exceed exterior ring area`);
  }
  return outerArea - holeArea;
}

/**
 * Validates GeoJSON Polygon or MultiPolygon and returns normalized bbox + approx area.
 * Never replaces recorded_area_sqm.
 */
function validateGeoJsonGeometry(geometry, explicitBbox = null) {
  if (!geometry || typeof geometry !== 'object' || Array.isArray(geometry)) {
    throw new Error('Geometry must be a GeoJSON object');
  }
  const { type, coordinates } = geometry;
  if (type !== 'Polygon' && type !== 'MultiPolygon') {
    throw new Error('Geometry type must be Polygon or MultiPolygon');
  }
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    throw new Error('Geometry coordinates must be a non-empty array');
  }

  const state = {
    vertexCount: 0,
    minLon: Infinity,
    minLat: Infinity,
    maxLon: -Infinity,
    maxLat: -Infinity
  };

  let totalAreaSqm = 0;
  if (type === 'Polygon') {
    totalAreaSqm = validatePolygonCoordinates(coordinates, 'coordinates', state);
  } else {
    for (let i = 0; i < coordinates.length; i += 1) {
      totalAreaSqm += validatePolygonCoordinates(coordinates[i], `coordinates[${i}]`, state);
    }
  }

  const computedBbox = [
    Number(state.minLon.toFixed(7)),
    Number(state.minLat.toFixed(7)),
    Number(state.maxLon.toFixed(7)),
    Number(state.maxLat.toFixed(7))
  ];

  const bboxToCheck = explicitBbox !== null ? explicitBbox : (Array.isArray(geometry.bbox) ? geometry.bbox : null);
  if (bboxToCheck !== null) {
    if (!Array.isArray(bboxToCheck) || bboxToCheck.length !== 4 || bboxToCheck.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
      throw new Error('bbox must be an array of 4 finite numbers [minLon, minLat, maxLon, maxLat]');
    }
    const tol = 1e-6;
    if (
      Math.abs(bboxToCheck[0] - state.minLon) > tol ||
      Math.abs(bboxToCheck[1] - state.minLat) > tol ||
      Math.abs(bboxToCheck[2] - state.maxLon) > tol ||
      Math.abs(bboxToCheck[3] - state.maxLat) > tol
    ) {
      throw new Error('Provided bbox does not match geometry coordinate bounds');
    }
  }

  return {
    geometry: {
      type,
      coordinates
    },
    bbox: computedBbox,
    calculatedAreaSqm: totalAreaSqm.toFixed(2),
    areaCalculationMethod: 'APPROXIMATE_SPHERICAL_GEOJSON_FALLBACK',
    vertexCount: state.vertexCount,
    spatialStorageNote: 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS'
  };
}

module.exports = {
  MAX_TOTAL_VERTICES,
  validateGeoJsonGeometry
};
