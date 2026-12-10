// The background map of every dashboard (Parent, Admin, Super Admin, Bus Head).
//
// Tiles: OpenFreeMap, style "bright". Free, also for commercial use, no API key,
// no request limit, but no uptime guarantee. Attribution is required.
// https://openfreemap.org
const STYLE_URL =
  import.meta.env?.VITE_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/bright";

export const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
  '&copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> ' +
  'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

const HEALTHCARE = [
  "hospital",
  "clinic",
  "doctors",
  "dentist",
  "pharmacy",
  "chemist",
  "medical_supply",
  "nursing_home",
  "health_centre",
  "healthcare",
];
const notHealthcare = (field) => [
  "!",
  ["in", ["coalesce", ["get", field], ""], ["literal", HEALTHCARE]],
];

/**
 * Takes healthcare places out of the points-of-interest layers and nothing else.
 * Place names, roads, water and all other points stay as they are.
 */
export function withoutHealthcare(style) {
  return {
    ...style,
    layers: style.layers.map((layer) =>
      layer["source-layer"] !== "poi"
        ? layer
        : {
            ...layer,
            filter: [
              "all",
              ...(layer.filter ? [layer.filter] : []),
              notHealthcare("class"),
              notHealthcare("subclass"),
            ],
          },
    ),
  };
}

let stylePromise = null;
export function loadMapStyle() {
  stylePromise ??= fetch(STYLE_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`Map style: HTTP ${r.status}`);
      return r.json();
    })
    .then(withoutHealthcare)
    .catch((e) => {
      stylePromise = null; // try again next time a map opens
      throw e;
    });
  return stylePromise;
}
