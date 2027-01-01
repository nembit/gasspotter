import { boundsAround, type CreateMap } from "./types";

declare global {
  interface Window {
    gm_authFailure?: () => void;
    onGoogleMapsReady?: () => void;
  }
}

let loading: Promise<void> | undefined;

function loadGoogleMaps(key: string): Promise<void> {
  return (loading ??= new Promise((resolve, reject) => {
    window.onGoogleMapsReady = resolve;
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({
      key, v: "weekly", loading: "async", region: "US", callback: "onGoogleMapsReady",
    })}`;
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(new Error("Google Maps failed to load"));
    };
    document.head.append(script);
  }));
}

export const createGoogleMap =
  (key: string): CreateMap =>
  async (container, { dark, onSettle, onFail }) => {
    window.gm_authFailure = onFail; // Google calls this global when it rejects the key
    await loadGoogleMaps(key);

    const map = new google.maps.Map(container, {
      center: { lat: 38.5, lng: -96 },
      zoom: 4,
      disableDefaultUI: true,
      zoomControl: true,
      clickableIcons: false,
      gestureHandling: "greedy",
      colorScheme: dark ? "DARK" : "LIGHT",
    });

    /** Positions our own HTML on the map. An empty one is also used for pixel math. */
    class HtmlOverlay extends google.maps.OverlayView {
      constructor(private readonly element?: HTMLElement, private readonly at?: google.maps.LatLngLiteral) {
        super();
      }
      onAdd() {
        if (!this.element) return;
        this.element.style.position = "absolute";
        google.maps.OverlayView.preventMapHitsFrom(this.element);
        this.getPanes()!.overlayMouseTarget.append(this.element);
      }
      draw() {
        const point = this.element && this.getProjection().fromLatLngToDivPixel(this.at!);
        if (!point) return;
        this.element!.style.left = `${point.x}px`;
        this.element!.style.top = `${point.y}px`;
      }
      onRemove() {
        this.element?.remove();
      }
    }
    const pixels = new HtmlOverlay();
    pixels.setMap(map);

    // "idle" doesn't say who moved the map, so remember when the app did.
    let movedByApp = true;
    map.addListener("idle", () => {
      onSettle(movedByApp ? "app" : "user");
      movedByApp = false;
    });
    const resized = new ResizeObserver(() => onSettle("resize"));
    resized.observe(container);

    return {
      fit(center, radiusMiles, padding) {
        movedByApp = true;
        const [west, south, east, north] = boundsAround(center, radiusMiles);
        map.fitBounds({ west, south, east, north }, padding);
      },
      addMarker(element, at) {
        const overlay = new HtmlOverlay(element, at);
        overlay.setMap(map);
        return () => overlay.setMap(null);
      },
      project: (at) => pixels.getProjection()?.fromLatLngToContainerPixel(new google.maps.LatLng(at)) ?? null,
      unproject: (x, y) =>
        pixels.getProjection()?.fromContainerPixelToLatLng(new google.maps.Point(x, y))?.toJSON() ?? null,
      destroy() {
        resized.disconnect();
        google.maps.event.clearInstanceListeners(map);
        pixels.setMap(null);
        container.replaceChildren();
      },
    };
  };
