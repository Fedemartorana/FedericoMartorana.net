# Home spatial background

The homepage renders one decorative point cloud behind the portfolio. It responds to a mouse pointer on desktop and relative device tilt on mobile. No webcam, face preview, microphone request, or input selection dialog is part of the site. Legacy tracking modules remain only as historical development assets; no public page imports them.

Motion data is used automatically when the browser already supplies it. The site never asks for sensor permission: if the browser withholds the data, a horizontal drag moves the point field without blocking normal scroll. The first valid sample is neutral, and screen rotation recalibrates it. Motion stays on the page, pauses in hidden tabs and respects reduced-motion preferences. WebGL or data failure falls back to the original page. Device Orientation API: https://www.w3.org/TR/orientation-event/.

## Data and future imports

Active runtime assets live in `assets/point-clouds/<id>/`. To add a cloud, put its `.bin` and `.json` in a new uniquely named folder and add `{ "id": "new-cloud", "metadata": "new-cloud/new-cloud.json", "binary": "new-cloud/new-cloud.bin", "motionScale": 1 }` to the `clouds` array in `assets/point-clouds/manifest.json`. Maintain the metadata's source reference and checksums. To hide a cloud, remove only its manifest entry; the files can remain available for later. If deleting the default entry, update `default` to an existing ID. Keep at least one cloud. Uploaded ZIP manifests are inventories and must not replace this runtime manifest verbatim.

Mobile scroll stability: the decorative canvas uses `100lvh` on narrow/touch screens, so browser toolbar animation does not change its framing. GPU dimensions and projection follow the canvas CSS bounds; unchanged buffer dimensions skip resizing, while actual layout/rotation changes resize correctly. The viewport regression test simulates toolbar-height changes and rotation; a physical-phone scroll check remains necessary.

1. Inspect ZIP entries before extraction (reject traversal, absolute paths and symlinks); extract into a separate staging folder. Preserve uploaded sources.
2. Validate every cloud: metadata schema, width × height = count, exactly count × 8 bytes, four little-endian uint16 channels (u,v,inverse-depth,luminance). Inspect depth/preview quality and orientation. Do not execute uploaded scripts automatically.
3. Copy runtime `.bin` and `.json` files into `assets/point-clouds/`; maintain correct relative `source` paths for provenance, or copy sources to an appropriate separate source directory. Preview PNGs and build dependencies are not required by the runtime.
4. Update `assets/point-clouds/manifest.json`: version 1, `default` cloud ID, `clouds` entries with unique `id`, `metadata`, `binary`, paths relative to the manifest. The incoming package manifest is an inventory, not assumed to be this runtime schema: convert explicitly.
5. `selection: "random-per-visit"` loads one cloud on each home entry, avoiding an immediate repeat when session storage is available. There is no automatic slideshow or eager download of all nine clouds. `?cloud=<known-id>` allows deterministic review without visible controls. Per-cloud `motionScale` limits displacement; Overpass uses 0.35 because the supplied depth estimate flattens the glass facade.
6. Check the real home at desktop/tablet/mobile widths and scroll positions, with and without motion permission, reduced motion and unavailable WebGL. Check existing links, console, accessibility and measured performance before publication. No Lighthouse score is assumed.

## Development checks

Run `node --test assets/spatial/tests/*.test.mjs`. Desktop browser tests and injected tilt events verify the UI and interaction paths, not actual phone sensors.

The home applies a glass pass to the live point field. A mask follows the actual Helvetica heading contours, and only the background samples inside that mask are displaced. Without the second WebGL pass, the CSS translucency remains.
