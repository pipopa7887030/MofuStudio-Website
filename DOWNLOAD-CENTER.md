# Download Center manager handoff
Production route `/download/` is a standalone page in the original `pipopa7887030/MofuStudio-Website` Pages deployment. Manager publishes its download dataset to the same repository with a separate publish action.
Manage data/download-center.json through existing Manager. Preserve site-config logo references. Products have id, name, subtitle, logoKey, system, published, status, latestReleaseId, releases. Each release: id, version, date, published, installer and portable objects {url, published, size}. Only HTTPS URLs. Keep drafts unpublished; build filters unpublished products/releases. Manager must validate unique IDs, latestReleaseId references and public assets, strip unpublished asset URLs before public build, and provide preview and atomic publishing. Do not modify existing official site layout.
## Manager integration

The production checkout includes the user-supplied MofuLink installer and portable links from `7b9963e`. Their existing version, date and size remain blank until supplied. New public releases require a version, date and file sizes for public assets. Google Drive downloads must point to individual files. Drafts and hidden URLs remain in Manager. The build filters them again.

Product and release order follows their arrays. Products can override their existing `logoKey` via the optional hashed `logo` reference and add an optional `description`. Releases can include `notes`. Product status and visibility are separate. A released product with no public versions can show that downloads are unavailable.

Keep the standalone route at `/download/`. There is no inbound link from the public site's navigation, product pages or sitemap. Its `noindex` directive is a search-indexing preference. Anyone with the URL can access it. Manager uses the same page for local preview and applies both data sets through the existing guarded Git publication flow.
