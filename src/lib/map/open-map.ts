import "maplibre-gl/dist/maplibre-gl.css";
import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import { boundsAround, type CreateMap } from "./types";

// OpenStreetMap data served by OpenFreeMap: no key and no usage fee.
const STYLES = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

export const createOpenMap: CreateMap = async (container, { onSettle }) => {
  setWorkerUrl("/vendor/maplibre-gl-worker.mjs");
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const style = () => (dark.matches ? STYLES.dark : STYLES.light);

  const map = new MapLibreMap({
    container,
    style: style(),
    // On phones the search form covers the top half, so aim north to keep the US in view below it.
    center: [-96, container.clientWidth < 768 ? 51 : 38.5],
    zoom: container.clientWidth < 768 ? 2.4 : 3.4,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: { compact: false },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
  map.on("moveend", (event) => onSettle("originalEvent" in event && event.originalEvent ? "user" : "app"));
  map.on("resize", () => onSettle("resize"));
  // Missing tiles only leave gaps in the background; the stations still work.
  map.on("error", (event) => console.warn("[map]", event.error?.message));

  const restyle = () => map.setStyle(style());
  dark.addEventListener("change", restyle);

  return {
    fit(center, radiusMiles, padding) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      map.resize(); // the container may have changed size in this same update
      map.fitBounds(new LngLatBounds(boundsAround(center, radiusMiles)), { padding, duration: still ? 0 : 700 });
    },
    addMarker(element, at) {
      const marker = new Marker({ element }).setLngLat([at.lng, at.lat]).addTo(map);
      return () => void marker.remove();
    },
    project: (at) => map.project([at.lng, at.lat]),
    unproject: (x, y) => map.unproject([x, y]),
    destroy() {
      dark.removeEventListener("change", restyle);
      map.remove();
    },
  };
};
