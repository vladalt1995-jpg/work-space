export const REACT_ISLAND_ID = "workspace-react-island";
export const UPDATE_HOST_ID = "ws-update-root";
export const GRIDS_HOST_ID = "ws-onec-read";

/** Inserts a host once. Returns null when the anchor is missing or the host is already there. */
export function placeHost(doc: Document, id: string, place: (host: HTMLElement) => void): HTMLElement | null {
  if (doc.getElementById(id)) return null;
  const host = doc.createElement("div");
  host.id = id;
  place(host);
  if (!host.isConnected) {
    host.remove();
    return null;
  }
  return host;
}

export function placeUpdateHost(doc: Document): HTMLElement | null {
  return placeHost(doc, UPDATE_HOST_ID, (host) => {
    doc.querySelector(".settings-grid")?.prepend(host);
  });
}

export function placeGalleryHost(doc: Document): HTMLElement | null {
  return placeHost(doc, REACT_ISLAND_ID, (host) => {
    const update = doc.getElementById(UPDATE_HOST_ID);
    if (update) update.after(host);
    else doc.querySelector(".settings-grid")?.append(host);
  });
}

export function placeGridsHost(_doc: Document): HTMLElement | null {
  return null;
}
