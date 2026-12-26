# VertexForge Assets — Storefront preparation

## Brand
- Store name: VertexForge Assets
- Positioning: curated 3D assets for games, simulations and real-time production.
- Tone: technical, premium, clear and product-focused.

## Initial catalogue
The current F-22 Raptor GLB is represented in `public/catalog.json`. It remains unpublished until ownership, redistribution rights and a commercial licence are verified.

## Storefront implementation phases
1. Catalogue browsing, categories, search and filters.
2. Product detail pages with interactive 3D preview, screenshots, technical specifications and file variants.
3. Licence selection, pricing, checkout and tax handling.
4. Customer accounts, purchase history and secure download delivery.
5. Seller/admin tools for uploads, versioning, moderation and product publishing.

## Product record requirements
Every product should include a unique slug, title, description, category, supported formats, file size, geometry statistics, dimensions, material/texture information, compatibility, preview media, version, price and licence.

## File hygiene
The GLB export command removes generator and custom extras metadata from the JSON chunk. Required glTF structure, object/material names and legal copyright/licence fields are retained. Legal attribution and rights information must not be removed to disguise ownership.

## Release gate
Do not publish a product or charge for it until the asset has been inspected, its files validated, its rights documented and its licence terms approved.
