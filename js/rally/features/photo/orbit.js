export const VIEW_LIMITS = {
  minElevation: 0.35,
  maxElevation: 1.45,
  minZoom: 0.7,
  maxZoom: 3.5,
  maxPan: 40,
};
const FIELDS = ["azimuth", "elevation", "zoom", "panX", "panY"];
const EASE_RATE = 14;
const SETTLE_TOLERANCE = 0.002;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function emptyView() {
  return { azimuth: 0, elevation: 0, zoom: 1, panX: 0, panY: 0 };
}

export function createOrbit() {
  const target = emptyView(),
    current = emptyView();
  let distance = 1;

  function limit() {
    target.elevation = clamp(target.elevation, VIEW_LIMITS.minElevation, VIEW_LIMITS.maxElevation);
    target.zoom = clamp(target.zoom, VIEW_LIMITS.minZoom, VIEW_LIMITS.maxZoom);
    const reach = Math.hypot(target.panX, target.panY);
    if (reach <= VIEW_LIMITS.maxPan) return;
    target.panX *= VIEW_LIMITS.maxPan / reach;
    target.panY *= VIEW_LIMITS.maxPan / reach;
  }

  return {
    get zoom() {
      return current.zoom;
    },
    begin(offsetX, offsetY, offsetZ, leadX, leadY, leadZ, zoom) {
      distance = Math.hypot(offsetX, offsetY, offsetZ);
      target.azimuth = Math.atan2(offsetX, offsetZ);
      target.elevation = Math.asin(offsetY / distance);
      target.zoom = zoom;
      const sinAzimuth = Math.sin(target.azimuth),
        cosAzimuth = Math.cos(target.azimuth),
        sinElevation = Math.sin(target.elevation),
        cosElevation = Math.cos(target.elevation);
      target.panX = leadX * cosAzimuth - leadZ * sinAzimuth;
      target.panY =
        -leadX * sinAzimuth * sinElevation + leadY * cosElevation - leadZ * cosAzimuth * sinElevation;
      limit();
      Object.assign(current, target);
    },
    rotate(azimuthDelta, elevationDelta) {
      target.azimuth += azimuthDelta;
      target.elevation += elevationDelta;
      limit();
    },
    zoomBy(factor) {
      target.zoom *= factor;
      limit();
    },
    pan(deltaX, deltaY) {
      target.panX += deltaX;
      target.panY += deltaY;
      limit();
    },
    step(dt, eased) {
      const blend = 1 - Math.exp(-EASE_RATE * dt);
      let settled = true;
      for (let i = 0; i < FIELDS.length; i++) {
        const field = FIELDS[i];
        const gap = target[field] - current[field];
        if (!eased || Math.abs(gap) < SETTLE_TOLERANCE) current[field] = target[field];
        else {
          current[field] += gap * blend;
          settled = false;
        }
      }
      return settled;
    },
    place(pivot, out) {
      const sinAzimuth = Math.sin(current.azimuth),
        cosAzimuth = Math.cos(current.azimuth),
        sinElevation = Math.sin(current.elevation),
        cosElevation = Math.cos(current.elevation);
      out.focusX = pivot.x + cosAzimuth * current.panX - sinAzimuth * sinElevation * current.panY;
      out.focusY = pivot.y + cosElevation * current.panY;
      out.focusZ = pivot.z - sinAzimuth * current.panX - cosAzimuth * sinElevation * current.panY;
      out.x = out.focusX + sinAzimuth * cosElevation * distance;
      out.y = out.focusY + sinElevation * distance;
      out.z = out.focusZ + cosAzimuth * cosElevation * distance;
      out.zoom = current.zoom;
      return out;
    },
  };
}
