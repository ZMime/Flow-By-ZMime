# Using Flow

1. [Install Flow](../DEPLOYMENT.md) on a test account. Use your own password and keep the recovery code offline.
2. Select a workspace, then New website. Choose a starter and open the website card. Pages are private until you publish.
3. Open the home page. Select a heading in the center or in Navigator and edit Text. Use the device icons to set separate phone and tablet styles. Drag a handle to reorder siblings. Choose a Parent to nest a block.
4. Add an img element, choose an image and enter alternative text. Large files are reduced to fit preview limits. Keep originals separately. Add a rich element for paragraphs with bold and italic text.
5. Under Page & SEO enter the title and description. Save draft. Use Versions to load an older revision, then save to create a new version. Close the designer with the arrow.
6. Blog → New post creates a draft under blog/. Add a link from another page using the internal path without an initial slash. Collections stores independent structured records. Collection data is not rendered into pages yet.
7. Choose Publish and review every saved draft. Publish website makes all active pages public. Use View live website to verify. Under Releases you can activate a previous copy or take the site offline. Archiving a website keeps its published copy online.
8. People creates invitation links for new accounts. Viewers read drafts, editors can save drafts and publishers can activate releases. Only share links privately. These accounts can also create independent workspaces.
9. Keep independent copies of D1 and R2. Revisions and release rollback do not protect against losing your Cloudflare account. See [update policy](../UPDATE_POLICY.md).

![Visual designer with a heading selected](designer.png)

## Site copies and recovery

Open a website → Backups → Create backup. Flow copies draft pages, posts, image bytes and collection records and checks the saved copy in storage. Download the JSON and keep it privately outside the account. Choose Restore copy, review counts and enter a new website name. The new site stays unpublished in the same workspace. Its new history starts at restoration. No credentials, grants, custom domains or live releases transfer. The preview supports 25 pages including archived drafts, 12 images, 10 collections, 40 collection records and 8 MB total. From All websites, select Import website, choose a destination workspace and select the downloaded JSON. Check the counts and name before importing. To copy saved content directly, open the source and choose Clone website. Both actions create a new private site. Only import files you trust.

For optional draft access from an external OAuth client, read [MCP setup](../MCP_SPECIFICATION.md).
