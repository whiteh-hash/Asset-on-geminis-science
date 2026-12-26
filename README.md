# VertexForge Assets

**Production-ready 3D assets for games, simulations and real-time experiences.**

VertexForge Assets is a growing digital asset catalogue focused on clean geometry, practical formats and interactive product previews. The repository currently includes an aircraft asset and its browser-based inspection viewer.

## Featured asset

### F-22 Raptor — Real-time 3D aircraft

- **Download:** [F-22 Raptor GLB](public/models/f22-raptor-game-ready.glb)
- **Format:** Binary glTF 2.0 (.glb)
- **Geometry:** 72,364 triangles
- **Scale:** 1:1 metres (approx. 18.9 m long; 13.56 m wingspan)
- **Materials:** PBR with embedded PNG texture maps
- **Compatible with:** Blender, Godot, Unity, Unreal Engine and Three.js

The model includes the airframe, cockpit interior, control surfaces, intakes, exhaust nozzles, landing gear and internal bays. The interactive viewer supports camera presets, lighting changes, component inspection and GLB export.

## Preview and development

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Create a production build:

```bash
npm run build
```

Regenerate and clean the GLB export:

```bash
npm run export:glb
```

## Catalogue structure

- `public/models/` — downloadable 3D assets.
- `public/catalog.json` — public catalogue data used by the future storefront.
- `src/` — interactive preview application and model construction code.
- `scripts/` — asset export and file-cleanup utilities.

## Asset standards

Each listing should document its supported formats, triangle count, dimensions, texture maps, material setup, compatibility, preview media and licence terms. Product availability and licence status must be verified before an asset is offered for commercial distribution.

## Licensing

The repository does not currently declare a commercial redistribution licence for the featured aircraft asset. Do not sell, sublicense or redistribute it commercially until the asset's ownership and applicable rights have been verified and an explicit licence has been published.

Third-party trademarks and product names are used only to identify the subject represented by the asset. This project is independent and is not affiliated with or endorsed by their respective owners.

## Storefront status

This repository is being prepared as the foundation for the VertexForge Assets storefront. Product discovery, checkout, customer accounts, order delivery and seller administration are not yet implemented.
