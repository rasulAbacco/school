// Background map. Put it inside a <MapContainer> in place of a <TileLayer>.
import { useEffect } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";
import { ATTRIBUTION, loadMapStyle } from "./mapStyle";

const MAX_ZOOM = 19;

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

export default function BaseMap() {
  const map = useMap();

  useEffect(() => {
    let layer = null;
    let closed = false;
    map.setMaxZoom(MAX_ZOOM);

    const show = (next) => {
      layer?.remove();
      layer = next.addTo(map);
    };
    // Old phones without WebGL, or the map service is down: plain
    // OpenStreetMap pictures (these do contain healthcare icons), so the bus
    // never drives over an empty map.
    const showFallback = () => {
      if (closed) return;
      show(
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: MAX_ZOOM,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }),
      );
    };

    (async () => {
      if (!hasWebGL()) return showFallback();
      try {
        // Loaded only when a map is opened, to keep the other pages light
        const [{ maplibreGL }, style] = await Promise.all([
          import("@maplibre/maplibre-gl-leaflet"),
          loadMapStyle(),
          import("maplibre-gl/dist/maplibre-gl.css"),
        ]);
        if (closed) return;
        show(maplibreGL({ style, attributionControl: { customAttribution: ATTRIBUTION } }));
        const gl = layer.getMaplibreMap();
        let loaded = false;
        gl.once("load", () => (loaded = true));
        gl.on("error", () => {
          if (!loaded && !closed && layer?.getMaplibreMap) setTimeout(showFallback);
        });
      } catch {
        showFallback();
      }
    })();

    return () => {
      closed = true;
      layer?.remove();
    };
  }, [map]);

  return null;
}
