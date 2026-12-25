# Using Flow

1. [Install Flow](../DEPLOYMENT.md) on a test account. Use your own password and keep the recovery code offline.
2. Select a workspace, then New website. Choose a starter and open the website card. Pages are private until you publish.
3. Open the home page. Select a heading in the center or in Navigator and edit Text. Use the device icons to set separate phone and tablet styles. Drag a handle to reorder siblings. Choose a Parent to nest a block.
4. Add an img element, choose an image and enter alternative text. Large files are reduced to fit preview limits. Keep originals separately. Add a rich element for paragraphs with bold and italic text.
5. Under Page & SEO enter the title and description. Save draft. Use Versions to load an older revision, then save to create a new version. Close the designer with the arrow.
6. Blog → New post creates a draft under blog/. Add a link from another page using the internal path without an initial slash. Collections stores independent structured records. Use a collection element in the designer to publish selected fields.
7. Choose Publish and review every saved draft. Publish website makes all active pages public. Use View live website to verify. Under Releases you can activate a previous copy or take the site offline. Archiving a website keeps its published copy online.
8. People creates invitation links for existing or new accounts. Viewers read drafts, editors can save drafts and publishers can activate releases. Only share links privately. These accounts can also create independent workspaces.
9. Keep independent copies of D1 and R2. Revisions and release rollback do not protect against losing your Cloudflare account. See [update policy](../UPDATE_POLICY.md).

![Visual designer with a heading selected](designer.png)

## Site copies and recovery

Open a website → Backups → Create backup. Flow copies draft pages, posts, image bytes and collection records and checks the saved copy in storage. Download the JSON and keep it privately outside the account. Choose Restore copy, review counts and enter a new website name. The new site stays unpublished in the same workspace. Its new history starts at restoration. No credentials, grants, custom domains or live releases transfer. The preview supports 25 pages including archived drafts, 12 images, 10 collections, 40 collection records and 8 MB total. From All websites, select Import website, choose a destination workspace and select the downloaded JSON. Check the counts and name before importing. To copy saved content directly, open the source and choose Clone website. Both actions create a new private site. Only import files you trust.

For optional draft access from an external OAuth client, read [MCP setup](../MCP_SPECIFICATION.md).

## Shared design and collection lists

In Navigator, select an element. In Site library add a color, then Save style to turn the element’s current style into a named style. Optionally link text or background to a color token. Select a style name to attach or detach it from another element. Later styles override earlier ones at the same breakpoint. Local overrides win. Use Clear local overrides to return to the shared appearance. Library changes save immediately across drafts. Save the page separately to retain its assignments.

Save selection stores an element and its children under Components. **Copy** inserts an independent copy of the outer layout. **Link** adds an instance that follows changes to the library. An instance can override plain text, image descriptions and the root's responsive styles. Select it in the navigator and choose Detach instance to turn the full expanded layout into independent blocks. Copies and detached blocks keep shared style references.

Choose Edit beside a component to change its name or default text. To replace its layout, select a regular source element first and check Replace layout. Overrides follow element IDs and can disappear when the source layout changes. Under Library history, load one of the latest 30 library revisions and save the component to restore its definition. This creates a new library revision. The rest of the library stays current. A restored component uses the current definitions of any nested references.

You can include another linked component inside your selection. Flow rejects cycles. Check the expanded page limit of 150 elements, nesting depth of eight, and the existing collection and style limits. Reload other open editors to see library changes. Review every affected draft before publishing. Live releases remain unchanged until activation.

To display collection items, choose collection in the element list. Choose the collection and mark only fields safe to make public. The first field starts selected. Choose up to six fields and one to twelve recent rows. The editor loads records when opened. Reopen it after changing items elsewhere. Publishing uses the latest records at review time. New collection data requires another review.

## Posts and addresses
Use the copy icon next to a page or post to create an independent draft. The copy has its own path, history and title, and starts without old redirects. Select a heading, paragraph or link on the canvas, then double-click to edit the text. Press Enter to commit or Escape to discard. Save draft to persist edits.

For posts, fill in Post details to add an author, category, excerpt and comma-separated tags. Flow estimates reading time from the draft text. The published feed is at feed.xml relative to your public home page. Hide from search also removes a post from the feed. It remains public at its address.

After editing a path, choose Keep links from the previous path in Redirects, or add another old path and choose 301 or 302. Use site-relative paths such as old-news without a leading slash. Each one must be unique and cannot be the current address of any active page. Review, save and publish the site. Rolling back a release also restores its redirects.

## Stage, schedule or download a release

Publish opens a review of all saved active drafts. Choose Publish now, Stage privately, or Schedule publication. A staged release stays private until activated. Scheduling captures the reviewed files immediately. Later edits stay in drafts. Pick a date in the time zone shown on your device. Only one pending job is supported per site. The Worker checks one due job per five-minute tick across the installation, so busy installations can experience delays.

Open Releases to compare page revisions with current drafts, cancel pending work, activate a snapshot or download the static ZIP. Draft comparison covers page revisions. Comparing two releases also checks the shared input fingerprint and file hashes. A schedule marked conflict means the live pointer changed. Review the new state before scheduling again. Revoked means publishing permission or site access was unavailable. If a job failed, inspect storage and create another release.

Static ZIPs contain the HTML pages, published images, robots.txt, sitemap.xml, feed.xml and an optional _redirects file. Extract before opening index.html. Canonical, social and discovery addresses remain tied to the original site. Check the target host's routing before relying on redirects. Uploading assets to a hosting provider is separate from downloading the file. Legacy releases created without a file manifest do not offer export or comparison.

## Add a contact form
In the designer select form from Element type, then Add element. Set a title, up to eight labeled fields, the consent statement, button text and confirmation message. Use distinct field names. Save the draft and review it before publishing. The preview button is disabled. A site can have ten published forms across its pages. Test with sample data on the live page. If a newer release went live while the page was open, reload before sending.

Owners and admins can open Submissions, expand a message, download the current 50-row page as CSV or permanently delete a message. Use Older messages for additional pages. Expiration is disabled by default. Policies stay with the original site. Form settings travel in content backups and clones. Messages stay in the original site. Static ZIP downloads replace forms with links to the live page, which must remain available to accept responses.

## Interactions
Select a block, expand Interactions and choose a trigger. Page load and hover or focus use duration and delay in milliseconds. Enter viewport and Page scroll use start and end percentages on [CSS timelines](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/animation-timeline). Use Preview to replay. The editor suppresses motion. Visitors with reduced motion or unsupported timelines see static content.

For a click or keyboard disclosure, add a [details element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details), edit its summary and nest content inside it. The editor keeps it open for editing. Set the initial open state under Interactions. Choose one effect per block. Use Add keyframe for up to five intermediate poses. Adjust position, translation, scale, rotation and opacity, then replay in Preview. New frames start in the widest available interval. The selected effect supplies the endpoints. Stagger effects on different blocks by adjusting their delays.

## Understand traffic
Once the operator enables storage, open a site and choose Analytics → Enable analytics. Owners and administrators can compare active sites under Workspace analytics. Choose today, seven days or thirty days, including today in UTC. Expand daily counts for a table. Reports include up to 20 leading entries per dimension and ten sites per workspace page.

Views count successful HTML GET requests. Reloads can count twice. Known bots, prefetch requests, DNT and GPC opt-outs are excluded. Form conversions count accepted submissions while enabled, independently of message retention. Reports can miss requests if storage is unavailable. Devices, approximate country and traffic sources are estimates. Missing referrer data is grouped with direct traffic. Internal navigation may omit its referrer. Worker time ends before response streaming. Unique visitor counts, Core Web Vitals and third-party integrations are unavailable.

Choose a path in Popular pages to inspect its source and device breakdown. Changing the date window retains that path. Choose All pages to clear it. Today and seven-day reports show the preceding period when expanded. Both windows are UTC, and today is incomplete. A zero indicates no recorded traffic, including periods when measurement was disabled.

Download analytics CSV includes the selected filter, daily counts, current and available prior totals, and ranked dimensions. Each dimension is a separate breakdown of the same views. Do not sum across groups. Only site managers can export. The CSV contains no message fields.

## Verify an update notice
The installation owner can open Updates in the sidebar. With a trusted public key configured, choose the original flow.json manifest and matching flow.sig signature, then Verify release notice. The sidebar shows a verified version after a successful check. The optional GitHub check works when the operator enables it. Consult the installation owner’s [update policy](../UPDATE_POLICY.md) before installing. A verified notice alone does not change the CMS or any website.

## Translate a page or blog post
Open Page & SEO and enter a translation group such as about on the original. Save, duplicate the draft, give the copy a unique path such as fr/about, and assign the same group and a language code such as fr or fr-CA. Translate its title, description and content. Duplicating clears the group to avoid accidental conflicts. Linked components still share content unless overridden or detached.

Every group needs a version in the site language. Review flags missing languages and rejects duplicates within a page or post group. Publishing generates a language switcher, reciprocal hreflang links for indexed variants and x-default for the indexed default. Multilingual releases include sitemap-fr.xml or equivalent for each language with indexable pages. No automatic visitor redirection occurs.

## Check installation health
As installation owner, open Infrastructure and choose Refresh checks. A successful response confirms that the admin Worker and D1 can serve the report. The R2 check reads object metadata. Neither verifies writes or recovery. Scheduled publishing lists the last ten conflicts, failed jobs or revoked authorizations without exposing content or account details.

Snapshot counts cover active sites. The latest snapshot date and recorded byte totals include archived sites. A missing snapshot warrants a review in Backups. Keep independent recovery copies. For account usage, SSL, DNS, deployment health and charges consult your provider. A failed Worker or database may prevent the dashboard itself from opening.

## Organize media
Drop up to 12 PNG, JPEG or WebP images into Media. Files are resized and encoded as PNG locally. Uploads run one at a time and earlier successes remain if a later file fails. Use Image details to save a folder and suggested alt text for new placements. Reference counts show direct uses in active drafts and component definitions. Choose Crop image to adjust focus, aspect ratio and zoom, then save a separate copy. Identical files are deduplicated.

## Form presets, redirects and retention
The form builder offers newsletter signup and lead enquiry presets. These collect requests in Submissions. They do not send email or subscribe people to a mailing service. Enter an active path such as /thanks to redirect after success. In Submissions, open the current retention setting. A manager can confirm permanent removal after 7, 30, 90 or 365 days, including existing messages. Defaults to manual deletion. The scheduled Worker removes up to 250 expired messages per tick across all sites. Exported data is outside this policy.

## Review several websites
Select a workspace, then Review websites. Choose up to ten active sites and run checks. Expand the notes for draft SEO and link warnings. Managers also see logical file sizes and backup dates.

Choose the sites again after reading the results. Review staging creates private releases after confirmation. Review publishing requires a separate confirmation before all reviewed drafts go live. Each request checks current permissions and versions. A conflict on one website does not roll back other websites. If a request fails, inspect that site's release history before starting a new review.

## Read-only API access
Site managers can create expiring API keys for reading drafts, editing drafts, aggregate analytics or usage reports. See [the integration guide](API.md) for the server SDK, key rotation and OpenAPI discovery.

## Manage active sessions
Select your name in the sidebar and open Active sessions. Flow marks your current browser and lists expiry times and short references for other sessions. End session signs out one other session. Sign out all devices requires your password and invalidates your API keys. Changing your password also invalidates recovery codes. Sign in again to generate a new code. External OAuth grants must be revoked separately.

## Site extensions
See the [extension example](API.md#declarative-site-extensions) for a designer preset and SEO rules. A manager must enable each installed version. Reopen the designer after changing the extension list.

## Collection fields and exports

In New collection, select a type for each field. Enter one option per line for Select or Multi-select. Use 2–20 distinct names. The options stay with the saved collection.

- Date and time stores a local minute such as `2028-02-29T17:30`. It has no time zone conversion.
- Color accepts a six-digit hex value such as `#336699`. A slug accepts lowercase letters, digits and single separating hyphens. It does not create a route.
- Video stores an HTTPS address. Published collection lists show the address as text.
- JSON accepts up to 3,000 characters of valid JSON. The editor treats it as text. Multi-select stores a JSON array of option names as text. A blank optional selection stores null.

Editors can download up to 5,000 records and 4 MB of stored row data as CSV or JSON. JSON preserves the order of columns and exports arrays of values, oldest record first. Keep a copy of the schema separately. To move data, use a matching destination schema and split larger files into batches of at most 40 rows and 240 KB. For JSON and multi-select cells, preserve the encoded strings in the export.

## Import collection records
In Collections open a collection and choose Import records. Upload a JSON array of up to 40 arrays in schema order, such as [[5],[4]] for one numeric field. Review the parsed values before choosing Append records. Invalid rows stop the entire import. Separate uploads append separate batches. Records are displayed newest first. Stay within the backup limit of 40 records per site when using content snapshots.

## Blog navigation
In Post details, choose a featured image and check its description. Enable the contents list for links to H2 and H3 headings. Indexed posts link to a static /_archive page grouped by author, category and tag. Up to three other indexed posts with shared tags or category appear after the article. These links are created during release compilation.

## Authenticator app
With FLOW_MFA_KEY configured, open Account and choose Set up authenticator. Enter your current password. Add a time-based account to your authenticator app using the secret displayed. Store the replacement recovery code separately offline before confirming with a six-digit code. Sign in again with a fresh code. To disconnect use Disable authenticator with a password and fresh code. If you lose access, recovery resets the password and removes the authenticator.

## Conditional form fields
Choose an earlier unconditional checkbox under Show field. Required conditional answers are checked on submission. Hidden values can travel in the POST but are discarded before storage.

## Editorial and media tools
Grant editorial permission only to trusted clients. They can edit page structure and blog metadata, copy, archive and restore drafts, add redirects, upload images and change default alt text. The active release stays unchanged until publication.

## Reuse a page layout
Choose among 13 starters when creating a site. Replace sample business details before publishing. In the designer, open Page templates, choose a revision number and export a JSON file. The file includes draft text, form definitions and local links. Check these before sharing. Remove site-specific image references, linked classes, components and collections first. Files are limited to 200 KB.

Import a file and review the block list. Replace draft blocks preserves the destination page address and metadata. Undo reverses replacement before saving. Check consent language, links and the mobile view before publication. Revision numbers are assigned manually.

## Organize images and translations
Select up to 50 images in Media and enter a folder, or leave it blank to move them to Unfiled. Selection survives filtering. Moves retain alt text and fail as a group if another editor changed a selection.

The Pages and Blog lists show a language and translation group for each active draft. Coverage counts the default locale and languages in use across active pages and posts. Standalone pages have no group. Missing and duplicate languages are evaluated separately for pages and posts. Complete coverage does not verify translation quality.

## Workspace template history
Workspace owners and admins can open Page templates → Workspace templates in the designer. Load revisions, choose a name, and share the current blocks. Each name has its own sequential history. Select Review to inspect an older revision before replacing the current draft blocks. Undo remains available. To restore a prior version in the library, share it again as the next revision. File export revision labels are independent of this sequence.

Each workspace keeps up to 100 revisions of 85 KB each. History is append-only. Exclude sensitive content before sharing. Workspace layouts are separate from site snapshots. Export layouts individually for transfers.

## Form delivery
In Submissions, check the alert channels above retention settings. Each submission lists the status and attempt count for its own notifications. Refresh with Latest. Answers remain in the inbox. A sent status means the remote service accepted the request. It cannot confirm mailbox delivery. Deleting a submission removes its queued jobs. Requests already in flight may finish.

## Publish one page and review connected requests
After publishing a full release on this build, select a page or post under Release scope. The compiler uses live revisions for everything else, including pages now archived in the editor. Other unpublished drafts stay private. Generated navigation, feeds, archives and sitemaps reflect the resulting release. If shared settings, styles or collection data changed, review a whole-site release. Use the same staging and scheduling options for individual pages. Removing live pages requires a full release.

To review connected requests open MCP and refresh requests. Inspect the actual drafts or release history independently. Approval immediately publishes, schedules or switches releases. Rejection consumes the request. An expired or failed request requires a new review.

## Passkeys
Open Account → Passkeys on the installed HTTPS administration domain or localhost. Numeric loopback addresses use password sign-in. Confirm your current password and any enabled authenticator code, enter a device label and follow the browser prompt. Save up to ten discoverable passkeys. At login enter your authenticator code if enabled before choosing Sign in with a passkey.

Remove a lost key in Account and end any existing sessions separately. Password changes and successful recovery remove every registered passkey. Keep a password and recovery code available.

## Component properties, slots and variants
Save a selection in the designer, then edit the shared component. Open Properties, slots and variants to name a text or alt-text field, designate a non-root leaf as a slot, or add one of up to eight named color and padding variants. Save the component before choosing its variant on a linked instance.

An empty slot keeps the original content. Filling it substitutes another component for that leaf. Avoid references back to the containing component. Instance styles override variant values. Reset text overrides keeps slot and variant choices. Detaching converts the expanded result into editable blocks. Removing a variant reverts affected instances to the default style.

Under Transfer library, export a JSON copy of shared colors, classes and components. Review all text, form definitions and links before sharing. Remove image references and collection bindings first. In another site, choose the file, review the names and confirm Add to site library. Transfers are independent copies limited to 245 KB. Duplicate names or identifiers within each category block the merge. Existing drafts and live releases remain unchanged.

## Responsive images and conversion
In **Media → Image details**, choose the output width and quality. Save a smaller PNG to the library, download a WebP or AVIF, or save that format directly to Files. Encoding depends on browser support. You can also upload an existing still image in the files section of Media. Each alternative can use up to 1 MB and shares the 12-file, 2.1 MB site limit.

In the designer, choose an image and select **Modern alternative**. Use the same subject and proportions as the original. Flow includes the PNG fallback for browsers without support. A small image or mobile crop replaces the alternative. Replacing the original also clears the alternative.

Choose **Prioritize this image** for the main image visitors see when the page opens. A post cover takes precedence. Otherwise Flow uses the selected visible image or the first eligible image in the main content. The page preloads one matching source except when using a separate mobile crop. Preview on a phone and desktop before publishing. The static ZIP includes both image formats.

In the designer, choose a full image and then Choose small image. Use the same proportions. The browser selects a source based on the viewport and pixel density. Both files count toward release limits. Replacing the main image clears its small alternative. Check the alternative text after replacement.

Flow can import basic SVG artwork up to 150 KB with a viewBox, solid colors and basic paths or shapes. It rebuilds allowed geometry and uploads only the rasterized PNG. Export complex artwork to PNG before uploading.

## Hosted fonts and document downloads
Open Media → Fonts, documents and clips. Add up to 12 WOFF2, PDF, MP4, WAV or UTF-8 text files per site, totaling up to 2.1 MB. MP4 and WAV clips may be up to 1 MB each. The dashboard accepts other files up to 170 KB each. Upload trusted files only. Format checks do not scan for malware. Check that the font license permits web hosting and redistribution before sharing backups or static exports.

Choose Hosted font on an element to override its family. The browser displays fallback text while the font loads. To attach a document, select a link and choose Download document. Use descriptive link text that identifies the type and purpose of the file. Select Internal page to return to page navigation.

Files belong to the site. A library label can change without changing the file address. Upload a new file and update its references to replace content. Earlier files remain available for revision history. Publishing includes only referenced files. Content backups include the full file library. Template and design library transfers require removing these site-specific references first.

## Move content between sites

- In Pages or Blog, open New page or New post and optionally choose an HTML or WordPress XML file up to 4 MB. Select one matching WordPress entry, review text and image references, then check the title and address. Create draft opens the designer. Nothing publishes automatically.
- Flow keeps paragraphs and basic headings, plus the author, first category and tags for WordPress posts within Flow limits. Select up to 12 local images of 10 MB each to match filenames and WordPress thumbnail references. Review the matches before creating the draft. Images are converted through Media and uploaded once per matched file. Flow skips unmatched images unless you explicitly fetch eligible WordPress images before creating the draft. Recreate links, styling and embeds. Password-protected, trash and automatic drafts are skipped. Use JSON beside an existing draft to download its saved document.
- In Collections, export CSV for spreadsheet use. Formula-like text is escaped. Exports support up to 5,000 rows and 4 MB of stored records. Import records accepts JSON or UTF-8 CSV in batches of 40. Use exact field labels in order, decimal numbers and true or false for switches. Review the preview before confirming.
- In Backups, choose Media ZIP on a saved snapshot to download images, files and their index. Use the original backup JSON for site recovery.

## Read connected reports

Open Analytics and expand External reports as a site manager. Choose a configured service. Date ranges use completed days and provider reporting delays may affect totals. Chrome UX Report uses its own collection period. Missing values indicate unavailable data. Ask the deployment operator to configure connections using the [deployment guide](../DEPLOYMENT.md).

## Export a workspace

Select a workspace and choose Export workspace ZIP as an owner or administrator. The ZIP includes archived and active sites regardless of search filters. Each site has its own backup JSON for Import website. The index lists the site names, archive status and SHA-256 checksums. Treat the download as private because it contains drafts.

This export supports ten sites and 12 MB of combined backup JSON, subject to the individual backup limits. Larger workspaces require individual backups. Each site is captured separately, so pause edits for a coordinated copy. Memberships, domains, credentials, form responses and release history stay in the original installation.

For WordPress imports, include attachment records in the XML to match a featured image. A resized name such as photo-320x200.jpg can match photo.jpg. Check the imported description and select the previous address only if you want a permanent redirect. Review redirect conflicts before publishing. Files already transferred remain in Media if the draft fails to save.

## Account recovery and organization sign-in

When enabled by your administrator, use Account → Verify email to confirm your address. Keep your recovery code offline. For a forgotten password choose Forgot password, enter the verified address and request a code. Complete any security check again before submitting the code with the new password. An enrolled authenticator is still required.

For organization sign-in, choose Sign in with your organization and complete the provider prompt. On returning to Flow enter your authenticator code if enabled and continue. If the request expires or you enter an incorrect code, start again from sign-in.

## Translate collection entries

Add separate fields for the default text and each translation when creating a collection. Keep optional translations blank where needed. In the designer select the collection block and check only the default fields in Public fields. In Translate public fields, enter the page language code and choose a translation for each displayed value. For example, a page in fr-CA checks the fr-CA mapping, then fr, then the default field for each record. Zero and false are valid values. Selecting Use fallback removes a mapping. Removing a public field clears its mappings.

Review every mapped field before publishing because mapped values may be visible to visitors. Existing untranslated blocks keep their original field selections.

## Collaborators and unused invitations

A signed-in recipient can review a link and accept with the current account. A signed-out recipient can choose Sign in with an existing account or create an account. Links expire in 24 hours and can be used only once. In People, review unused links, revoke an invitation, or select a new collaborator role and confirm. A stale role change requires refreshing the list. Site roles do not modify workspace membership.

## Responsive layouts

Choose Desktop, Tablet, Phone landscape or Phone in the designer toolbar. Set styles on wider layouts first. The default maximum widths are 900, 740 and 540 pixels. The portrait layout inherits landscape styles unless you override them. Change these widths under Responsive breakpoints for the current page or reset all three together. The preview uses width ranges, so a narrow browser may need horizontal scrolling in the desktop canvas.

For fluid text, set a font size and a smaller fluid minimum in the same layout. Text scales between the minimum at 360 pixels and the selected size at 1200 pixels. Clear the minimum to return to a fixed size. Preview each layout before publishing.

## Reuse styles across sites

Open **Design variables** and choose **New variable**. Name a value for spacing, typography, corner radius or shadow. In a shared style, select it next to a compatible property. Elements using the class follow its values unless you override them locally. To change a color when visitors prefer a dark theme, edit the color token and set its dark color. Check both themes before publishing.

Workspace owners and admins with management access can share the saved library. Under **Transfer library**, open **Workspace libraries**, load the list, enter a title and choose **Share saved library**. Review component text and links before sharing. Remove site-specific media, downloads and collection bindings. Each workspace holds up to 100 revisions in total, each up to 245 KB.

In the destination site, load the list and review a revision. Choose **Add to site library** to merge it. Resolve conflicts before importing. Each revision is an independent copy. Later edits on the source site stay there until you share a new revision.

## Transfer one website

The workspace owner can open **Ownership** on an active website, choose an existing site collaborator and confirm an offer. Review private drafts, backups, submissions, extension settings and activity history before offering the site. Remove custom domain, release webhook and form delivery mappings and cancel scheduled releases first. Save any work and ask collaborators to close active editors.

The recipient opens **Ownership** on the same site within 24 hours and accepts or declines. The sender can cancel until acceptance. Removing the collaborator or archiving the site cancels the offer. Acceptance creates a new workspace named after the site on the same installation. The recipient becomes its owner. The same site ID, live release, files, history and private records remain. Existing collaborators, invitations, integration keys and MCP connections lose access. Reconnect integrations as needed. Cloudflare account ownership and workspace library snapshots stay with their existing owners.

## Download images during WordPress import

Choose an XML entry and expand **Fetch WordPress images**. Check each address before confirming. The source receives your browser's IP and Flow origin. Flow requests no cookies and follows no redirects. Only direct HTTPS PNG, JPEG, WebP and AVIF URLs under wp-content/uploads without query strings are eligible. The host must allow cross-origin reads. Fetch up to 12 files of 10 MB each. Downloads are matched by exact URL and uploaded through Media on draft creation. Choosing local files replaces the remote selection. Use local files for restricted hosts or nonstandard paths.

## Check a mapped domain

Open **Domains** on an active site and choose **Check HTTPS route** beside a configured hostname. The browser makes a single request to that hostname. A match means the response identifies the expected site and active release. Refresh the list after publishing. A mismatch can indicate stale routing or a newer release. An unavailable result can reflect DNS, TLS, browser restrictions or missing Worker routes. Check certificate expiry, domain ownership and actual page redirects separately in Cloudflare.

Installation owners can open **Infrastructure** to inspect aggregate counts of mapped hosts, inactive destinations, pending or failed alerts and release events, plus the presence of recent database tables. These checks do not query provider billing or certificate records.

## Daily recovery and selective restore

Open **Backups** on an active site as an owner or administrator. Under **Daily backups** enable the schedule, choose 1–30 copies and confirm. Check storage costs first. The installation processes one eligible site per scheduled tick. The next run is eligible 24 hours after success. Failures retry after an hour. Large sites can exceed the [content backup limits](../DEPLOYMENT.md#recovery-checkpoints). Archiving or transferring a site turns its schedule off.

Only older daily copies are retired after a replacement passes verification. Disabling the schedule keeps saved copies. Use **Create backup** or **Save pre-update copy** to retain a snapshot outside this rotation. Download independent copies. The list shows the newest 100 backups.

Choose **Review and restore** to recheck the stored bytes and see the page list. Keep the home page and select any other pages or posts. All design, collection, file and image dependencies are copied to a new private site. Check links and language groups after excluding pages. No site is overwritten or automatically published.

In release history, managers can choose **Back up original release** to download the original immutable files, hashes, routes, page versions, form definitions and storage metadata. This ZIP preserves original addresses and has no submission answers. It is separate from the static website ZIP and the editable content JSON.

## Responsive layout and interaction styles

Select an element and a device. Under **Style**, expand **Size and positioning**. Enter a length with px, em, rem, ch, vw, vh, dvh or %. For example, try `calc(100% - 2rem)` or `clamp(12rem, 50vw, 42rem)`. Use spaces around the arithmetic operator. Grid column presets use fractional tracks. Set an ancestor's container type to inline-size and a nested grid's compact threshold to 480 to stack the columns when the ancestor is 480 px wide or narrower.

Use **Borders, type and effects** for line height, spacing, opacity, blur, rotation, scaling, transition timing and two-color linear gradients. Set a border style as well as its width and color. Check fixed or absolute positions on small screens. Test focus outlines, contrast, and content overflow on each device.

Under **Interaction states**, choose a state and set its colors or text decoration. Before and after create decorative rules. Visited colors apply to links. Disabled styles apply to disabled controls. Use a preview to check keyboard behavior. Transitions respect the visitor's reduced-motion preference.

Under **Shared styles**, apply up to five classes. Use **Class order** to move a class earlier. Later rules override earlier ones. Local overrides take precedence. Duplicate a style to change it independently. **Check style usage** counts saved drafts, archived pages and component definitions. Hiding an unused class keeps its definition available for older drafts. Use **Hidden styles** to bring it back.

## Insert a section

In Navigator expand **Section patterns**, choose a pattern and select **Insert pattern**. It appends editable blocks. Use Undo to remove the whole insertion. Replace sample copy, page paths, image descriptions and pricing before publishing. A hero includes a level-one heading. Check for duplicates if the page already has one.

Preview shows the visitor controls. The editable canvas exposes nested blocks. **Section behavior** turns a section or div into a group of disclosures, tabbed panels, slides or a dialog. Each direct child becomes a panel or slide. Tabs use native radio controls with arrow-key navigation. Set panel labels on child articles or edit their headings. The carousel scrolls horizontally and offers numbered links. Accordion items are details blocks. A mobile menu uses a native summary and links.

For a lightbox choose an image inside the group. Dialogs and lightboxes use native HTML invoker commands. Test target browsers for support before using them for essential information. Breadcrumbs and pagination are editable navigation links that need the correct destinations for your site.

## Linking and filtering collection records

Create the source collection first. For example, add a Name field to Authors, then enter each author's name. In Articles add a Reference field and choose Authors · Name. A Multi-reference field accepts up to 20 records. Search by the display value when editing an article and select the matching records. Only choose fields suitable for public display. Publishing a collection element that includes the link renders the selected values as text. Changes to linked records take effect on the public site after a new release.

Use Search records and Apply filters to search stored values. Choose a field for numeric or text sorting. With All fields, ascending and descending use the first field. Exports include the entire collection and keep linked IDs. Use a complete site backup to move related records together.

Default values fill blank cells on save. Set Show field to an earlier checkbox to reveal a field conditionally. Unchecking it clears the dependent value when you save. In CSV leave that cell blank. In JSON supply null.

## Comparing two stored releases

Open Website releases and select a destination under Compare this release to. The comparison runs from the listed release to the selected one. It covers page revisions, changes to shared inputs, redirects and stored file hashes. The shared input indicator combines several settings. Compare drafts checks page revisions only.

Publishers can choose Verify stored files to read each stored object and check its checksum against the release manifest without activating the release. Each verification uses storage reads. Older releases without checksums have no comparison or verification controls.

## Applying a change to several records

In Collections, select individual rows or Select this page. Click Edit selected, choose the field and enter the replacement. Review changes shows the old and new values, including dependent fields that will clear. Apply updates at most 25 rows together. If any selected version is stale, refresh and review all rows again. The encoded update must fit in 240 KB. Link fields accept stored UUIDs during bulk edits. Use the individual editor to search by name.

## Browsing a published blog

Follow All posts on a published post to open the archive. Each archive page lists up to eight indexable posts in order of most recent edit. The first page also holds author, category and tag sections. Numbered pages appear automatically on the next release. They are included in the static ZIP.

## Starting and previewing pages

Choose New page or New blog post. Page template offers the 13 starter layouts and, for workspace managers, saved layout revisions. A saved layout copies its editable blocks into the draft. Imported content and duplicate drafts keep their own layout. Use a path such as team/design to nest a page.

Preview opens the latest saved draft in a new tab. Share this link with signed-in site members. It follows the current draft path and never activates a release. Forms are disabled. The preview compiles the site, so invalid drafts elsewhere may need attention first.

## Protecting a page or post

Choose Access next to an active draft. Enter a separate password of 12–256 characters. Review the website and publish a full release. The current public version stays available until you replace it. Password rotation takes effect immediately for an already protected page. Removing protection invalidates the old password. Publish a new release to make the page public.

Use text and layout blocks. Remove images, custom fonts, downloads, forms and media fields from protected pages. The regular static ZIP contains a notice in place of private content. Restored or duplicated protected pages need a fresh password. Use Protected next to the page to set one.

## Collection media and formatted text

Upload PNG images and PDF or text documents under Media. Add a Rich text, Image, Image gallery or Document field to a collection. Galleries support up to 12 distinct images per record. Set the default alt text in Media before publishing. Rich text supports paragraphs and inline formatting. Publishing a collection element includes the attachments in its selected fields and rendered rows. Keep private files out of public fields.

## Create pages from records

In Collections, select records on one results page and choose **Create draft pages**. Choose fields for the title and the variable part of the address. A pattern such as `services/{slug}/details` places each draft under a common path. Include up to six plain fields as labeled paragraphs. Review the full set before creating drafts.

The drafts are copies. Future record edits leave their addresses and content unchanged. Review the new pages in Pages and add links before publishing. If a path is already taken, a selected version changed or the site would exceed 25 active pages, refresh and adjust your selection. No drafts from that batch will have been added by the failed request.

## Hosted clips

Upload a trusted MP4 under Media → Fonts, documents and clips. Choose **Hosted video (MP4)** when defining a collection and select the clip in the record editor. Give it a meaningful label and supply captions in the video or a transcript alongside it. Add the field to a collection list to include the clip in a public release. Playback depends on browser codec support. The editor accepts clips up to 1 MB. There is no transcoding or streaming service. The size report counts each selected clip once per page at full size, even if the browser fetches only part of it.

## Addresses and search

Use **Use title** for a lowercase address or choose Latin transliteration to simplify common accented Latin characters. Other scripts remain intact. Separate nested levels with a slash. Revision history shows earlier paths. Under Redirects, review available former paths and select one to add a permanent redirect. Save and publish for the route to take effect.

Use Search and sharing to designate a different canonical page when publishing duplicate content. Choose an indexable page on the same site. Flow checks the destination when compiling the release and omits duplicate addresses from sitemaps and feeds. The nofollow, nosnippet and noimageindex directives are requests to crawlers. Use page access controls to restrict readers.

## Find content across websites

Choose **Find and open** in the dashboard or press Ctrl K or Command K. Type part of a page title, path, collection, image description, file label, website, workspace or action. Use the arrow keys and Enter to open a match. Escape closes the panel. Results include active websites you can access. The shortcut stays off while the designer or another dialog is open.

Choose **Notifications** to review recent form counts, publication conflicts and failures, backup problems and failed deliveries across websites you manage. The panel shows the past 24 hours of forms and seven days of scheduling issues. Open a row to visit the affected website. Refresh to check again. Submission answers stay in the site's inbox.

## Compare workspace traffic

Open Workspace analytics to see daily views, accepted forms and a previous period when available. Reports include stored counts for sites where collection has since been disabled. Each report and CSV covers the displayed group of up to ten active websites. Use Next for more sites. A disabled collector or an empty period cannot establish that nobody visited.

## Add a video to a page

Upload the MP4 under Media. In the designer choose **video** in Element type and add the element. Select a hosted clip and provide a descriptive video name. An optional transcript appears in an expandable section under the player. Include synchronized captions in the source video when necessary. Save and preview before publication. To keep a video out of a release, remove its placements from the pages and collection lists in that release.

## Add audio, lists and tables

- Upload an uncompressed WAV in Media. Select **audio** in Element type, add the element, choose the recording and enter a descriptive name. Provide a transcript for speech. The player uses browser controls. Flow accepts mono or stereo PCM WAV with 8-bit or 16-bit samples at 8–192 kHz, up to 1 MB. Audio shares storage with videos, fonts and documents.
- Choose **Bulleted list** or **Numbered list**. Enter one item per line. Blank lines are skipped. The published list uses native list markup.
- Choose **table** and add a short caption. Enter meaningful names in Headings, then fill in each row. Add up to eight columns and 30 body rows. The published table has column headers and a keyboard-focusable scrolling area for narrow screens. Publication requires a caption and nonempty column headings.

## Editing groups and checking layouts

Press Ctrl+K or Command+K while editing, or right-click a layer to open **Designer commands**. Search by name or text and press Enter for the first match. A layer lock protects the contents of that subtree in this editing session. Unlock it before modifying those contents or undoing changes to them. Locks are local editing aids and confer no access rights. Hide sets CSS display to none for the selected breakpoint. Clear hidden display removes that override. Use Undo to restore a previous grid or flex setting. Hidden content remains in the HTML.

Choose a layer, then open **Selection tools** in the Navigator. The path buttons move up the tree. Check siblings to include their entire subtrees. Grouping wraps the selection in a div at the first selected position. Cut and copy use a private clipboard in the open editing panel. Paste inserts fresh copies inside a selected container or beside a leaf. Undo can restore cut elements. Paste before opening Preview or closing the editor.

Choose a zoom percentage to change the display scale. Drag **Canvas width** or press its arrow keys to test widths between 320 and 1920 pixels. Auto width returns to the selected device. Styles still apply to the device selected in the toolbar. Fullscreen is available in supporting browsers.

## Interactive elements and media

- Add a **Comparison slider** pattern and set both images and descriptions. Use similar framing for both. In Preview, pick a percentage or use the arrow keys to reveal the second image in quarter steps.
- Choose **Mobile crop** on an image to supply a different composition at the page's phone breakpoint. The main image supplies the alternative text for both. A small image uses the same proportions as the main image and lets the browser select a resolution.
- Nest content under a figure and set its caption. For an SVG icon, pick a built-in shape and give it an accessible name or leave it empty for decoration.
- Add a button and place its popover content underneath it in the tree. In Preview, open it with Enter and close with Escape. Use a link for page navigation.
- Use an embed for a static HTML fragment. Enter balanced lowercase tags from the list in the inspector. Use plain text between tags. Flow escapes text and rejects attributes, scripts and external frames. The limit is 400 tags and 12 levels.

## Form choices

Select **radio** or **select** as the field type. Enter 2 to 12 distinct choices, one per line, up to 80 characters each. Conditional choices can depend on an earlier unconditional checkbox. The live form checks submitted values against the published options and discards answers hidden by an unchecked condition.

## Visitor analytics permission

Add a **consent** element to any page and review a full release. This requires permission across that release, including pages without the element. Edit its introductory text if needed. Visitors open **Privacy choices** to allow analytics for 180 days or withdraw permission. Flow stores only a yes flag scoped to the site and host. Declining deletes it. Do Not Track and Global Privacy Control still suppress metrics.

The operator must also configure analytics storage and a manager must enable counting. Missing cookies can reduce counts. Messages are delivered independently of analytics permission. The setting covers Flow analytics only. Removing the last consent element or activating a release without one restores the site's ordinary analytics behavior. Check this before rollback. Exported pages link to live preferences.

## Find search issues before publishing

Open **SEO audit** beside Releases to check up to 25 saved pages and posts. Expand a page to see its sitemap eligibility, incoming links, suggested places to add links and page warnings. The report works even when a conflicting redirect or incomplete structured data prevents publication. It checks explicit internal links in the expanded document. Generated menus, external destinations and search engine indexing can differ.

## Review performance and set workspace limits

Open **Publish** or **Review site**, then expand **Page sizes**. The byte estimate includes uncompressed HTML, unique referenced images, fonts and full media clips. CSS and inline script sizes are components of the HTML total. Unsized media can cause layout shifts. Static warnings do not measure visitor loading time.

Workspace owners and administrators can expand **Performance Guard**, choose a maximum of 1,000 to 200,000 bytes per page, optionally select **Enforce workspace budget**, and save. This applies to every site in the workspace. Advisory mode lists warnings. Strict mode also blocks building oversized releases and activating oversized or unmeasured releases, including scheduled switches. Review any pending schedules first. Other diagnostics remain advisory.

## Reuse CSS dimensions

Under **Size and positioning**, enter one name and dimension per line, such as `--flow-card: 24rem`. Use `var(--flow-card, 80%)` as a width on the same element or its children. Change the property at another breakpoint to override it there. Each style can define up to 12 properties. Values must be literal dimensions. Use lowercase letters, digits and hyphens after the required `--flow-` prefix, starting with a letter.

## Global header and footer

Create a header or footer in the designer, add its contents and save that selection as a component. Remove the original from the page if you only want one copy. In **Site library → Global header and footer**, select the matching component. The choice saves to the shared site library immediately. Choose None to clear it. The editing canvas shows local elements. Preview includes the global layout.

Review and publish the whole website to apply a changed shared layout. Global elements count toward the existing size, nesting and form limits. Protected pages still require text-only layouts. Headers and footers appear outside the main landmark on authored pages and posts. Generated blog archives, password prompts and system pages keep their own layout. Merging a shared library keeps the destination site's selections.

### Protected forms and owner checks

Enable Turnstile on individual forms after the operator registers the site domain. Review the site before publishing. The form opens separately so only visitors opening it load Cloudflare's challenge. If verification expires, open the form again and complete a fresh check. A draft preview cannot send responses.

Open Infrastructure as installation owner to check public form configuration, backup failures, schedules overdue by over an hour and recent schema changes. Refresh for today's Worker estimates if configured. For CPU failures, review the Worker logs at the affected time before changing capacity. An empty report can also mean an incorrect Worker name.

The draft SEO report compares at least 160 characters of normalized heading and paragraph text within the same language setting. It excludes shared headers and footers, collection pages, canonical alternatives and pages excluded from indexing. Review suggested matches before choosing a canonical URL. Redirect sources must be unique and must go directly to live pages.

### Find the right tool

On the last website setup screen, choose whether to plan a domain or connect an MCP client. Review the language, time zone, template and optional steps before creating your workspace. These choices open a checklist for the new private site. Dismissing it or refreshing leaves the tools available in the website dashboard.

Open **Task guide** on the overview for account and workspace help. Open a website for role-specific tasks. Search for a topic, expand it and choose **Open tool**. For a shortcut, use Control+K or Command+K and enter the task name. Use arrow keys, Home and End to switch the Pages, Blog, Media and Collections tabs. On a narrow screen, Escape closes the navigation menu while focus is inside it.

**Site usage** shows recorded storage, revisions and submission counts for managers. The backup meters include archived pages and all collection records. Warnings start at 80%. A full meter still fits the count limit. An over-limit website needs a separate database and object backup. File encoding and content can exceed the eight million byte snapshot limit even when individual counts fit.

In **Domains**, enter only a hostname such as www.example.org and choose **Check mapping**. Share the proposed entry with the operator to merge with existing mappings. The check cannot verify DNS ownership or issue certificates. Once configured, check the active release address and use **Check HTTPS route**. In **MCP**, review registered clients, then start the connection from your chosen client and approve its permissions separately.

### Working across drafts in the designer

Choose **Browse drafts** to search active pages and posts in the current website. Save or undo changes before switching. Switching starts a new undo history. In **Versions**, compare a saved revision to the current draft. The list reports changes to page settings and individual layers. Loading an earlier revision changes the editor copy. Save to make it a new draft revision.

Use **CMS collections** to choose a source, up to six fields and a record limit. Start with fields that are safe to publish. The list is inserted into the selected container or alongside the selected element. The binding settings let you change fields later.

Select an unlocked layer and drag it onto an unlocked sibling with a mouse or pen to reorder them. The marker shows where the layer will go. Escape cancels. Touch and keyboard users can reorder layers in the navigator. Preview and published pages have no editor drag handlers.

**Review release** checks the saved revision before opening the website review. The default includes every active draft. Choose **Only this draft** when a live website already exists. Confirm the scope, review performance and resolve warnings before staging, scheduling or publishing. Only authorized publishers and managers can confirm a release.

## Adding markup and styles

- To style an element, select it and the intended breakpoint, then open **Paste CSS declarations**. Try `padding: 12px; color: #234567; line-height: 1.5;`. Use semicolons between declarations, six-digit hex colors, pixels for spacing, and ordinary CSS property names. Width and height support the dimensions available in Style. Review the validated list and choose **Apply CSS**. Undo reverses the whole change. Other style properties stay in place.
- For page metadata, open **Page & SEO → Search and sharing → Page head metadata**. Enter one tag per line, for example `<meta name="theme-color" content="#245872">`. The other supported names are `application-name`, `author` and `color-scheme`. Use plain text for names and light or dark for color schemes. Clear the field and apply to remove these tags.
- Use the embed element for simple body markup such as `<blockquote>Fresh daily<br><cite>Garden Café</cite></blockquote>`. The source view highlights tags. Check nesting, use lowercase tag names and omit attributes.

Review the result at every breakpoint before saving. Text may become unreadable or controls may disappear with an unsuitable declaration. Never put private details in published metadata. The editors accept a restricted vocabulary and reject executable markup, remote resources and arbitrary stylesheet rules.

## Reviewing MCP activity

Open the website and choose **Activity**. Choose **MCP and OAuth** to review tool access and authorization events. A tool call can be a preview, an unsuccessful save or a retry. Choose **MCP draft receipts** to see committed edits made with a request UUID. Each saved action includes the tool, connection, page and revision. Duplicate requests for the same edit produce a single saved action. Older and newer controls navigate within the current filter. Use page history to compare the revision before restoring it. Ordinary draft edits and older clients without request UUIDs still appear under All activity.

## Customize a static export

1. With publishing access, open Releases and choose **Customize ZIP** on a verified release. Keep a copy of the original release.
2. Choose **All public pages** or one page path under **Apply to**. Shared code precedes page code. The error document and protected placeholders are excluded.
3. Choose a **Code section**. Head HTML accepts meta and link tags. Body HTML goes at the end of the body. Close all non-void tags. Use the CSS and JavaScript sections for styles and classic scripts. The highlighted editor loads on demand. Select **Plain text editor** for a standard text area.
4. Use **Save settings** to keep a local JSON copy before closing. **Load settings** replaces your current work after confirmation. Review imported files like source code. Flow keeps edits in this open dialog only.
5. Choose **Validate and build ZIP**. Fix syntax errors, review warnings and size changes, then confirm your review and select **Download customized ZIP**. CSS and minified, deferred scripts are separate files under _custom. Preserve the directory structure.
6. Test the archive on an isolated static host. Check keyboard navigation, accessibility, third-party requests and loading time. Anyone can read the added code. Keep secrets out of it and never serve the customized archive on the Flow administration origin. This process leaves the live release unchanged.

## Guide people through a form

In the form builder, use **Help text** for a short example or format instruction (up to 240 characters). For a text input, choose **Autofill purpose** when the field has a matching meaning. Email and telephone fields already supply their purposes. Check each conditional checkbox using the keyboard and verify the follow-up fields appear in the expected order.

## Check a website address

In **Domains**, check the primary and published URLs first. If the installation owner enabled provider monitoring and has site management rights, **Check DNS and certificates** shows the zone, binding, relevant record types, conflicts and available certificate dates. Check HTTPS separately after propagation. In **Infrastructure**, expand a deployment to see which Worker versions received traffic. See the [operator guide](../DEPLOYMENT.md#domain-operator-commands) for permissions, external registrars and public review sites.

## If password sign-in asks you to wait

Wait for the number of seconds shown before retrying. Check the email, password and current authenticator code. Moving to another network does not clear the email limit. If you enrolled a passkey, you can use it instead. Use a recovery code only when you need to reset your password.

### Check an MCP connection

Open your website’s **MCP** dialog and expand **Client setup and diagnostics**. Choose the client and copy its settings. For Codex, add the snippet to your client configuration and supply a short-lived access token through FLOW_MCP_TOKEN. The Claude Code command registers the server. Registration alone grants no website access.

Use **Check MCP discovery** to verify the public challenge and issuer information. This check does not sign in. If it fails, check the administration URL and issuer settings. If it succeeds but tools are unavailable, check the token audience, expiry, client identity and site grant. See the [MCP guide](../MCP_SPECIFICATION.md).

## Manage designs and translations

Open a website and choose one of the content tabs. You can also use Find and open.

- **Components** lists the saved blocks, variants, properties and slots in the current design. Expand a component to rename it without breaking links. Refresh before editing if someone changed the library.
- **Localization** shows active pages and posts. Filter by language or expand a title to edit its language and translation group. Use a code like `fr-CA`. A blank language inherits the website default. A blank group makes the page standalone. Coverage compares each group with the languages used on this website. Saving creates a draft revision. Review the translated content before publication.
- **Templates** lists starter structures and available workspace layouts. Select a layout, check the template in New page, enter a title and address, then create a private draft. Existing content stays unchanged.

## Take a website copy offline

In **Backups → Export website ZIP**, managers can download their current portable content, recorded page and design revisions, release files, backups, schedules and available analytics. Private form responses are opt-in. Treat every copy as confidential. The ZIP is unencrypted. Check that you can open the archive and store it somewhere access-controlled.

- `index.json` records the original site, mapped domains, active release, sizes and SHA-256 digests. Published bytes are stored once under `objects/` by digest. Match each key and hash in the release manifests in `history.json`.
- `site.json` holds the current portable content. The history also includes forms, extension settings and any requested responses. Separate backup files live in `backups/`. When available, `analytics.json` is a separately read 30-day report.
- At **All websites → Import website**, select the original ZIP to verify its contents and preview the import. Only the current portable data goes to Flow. Create a private copy under a new name. History, old backups, analytics, responses and release files stay in the ZIP. Review access, passwords, integrations and domains independently before publishing.
- Keep exports within 16 MB of payload, including an 8 MB portable snapshot, at most 50 releases and 96 total release file references plus backups combined. History is bounded to 500 page revisions, 100 design revisions, 500 form definitions and 1,000 responses with separate byte limits. Flow rejects oversized copies. Use the [offline installation export](../DEPLOYMENT.md) for larger recovery jobs. An installation export includes sensitive account data and requires installation-owner controls.

## Recover from a publication error

Choose **Check release status** after a failed publication. Compare the active release and any schedule before retrying. If the desired release exists, verify its files and use the normal activation controls. A missing acknowledgement can follow a successful switch. If a file could not be staged, check storage access and capacity. If a database write was uncertain, check recent releases and wait for database access to recover. The installation owner can inspect recent publication errors under Infrastructure.

## Review hosting options

Choose a workspace → Review websites. Select up to ten active websites and open **Plan dedicated hosting**. Workspace managers can preview and download a separate Worker, D1 and R2 naming proposal for each site. The plan contains site and workspace identifiers. Keep it private. This planning tool leaves current resources, traffic, deployment bindings and billing unchanged. Domain control can be verified separately using the [TXT challenge](../DEPLOYMENT.md#verify-control-of-a-custom-domain).

## Work with collaborators

Choose a website → People. Invite one person with the role they need. Check active links, revoke unused invitations and review membership after each handoff. A person can have different roles on different websites.

| Site role | What the person can do |
|---|---|
| Viewer | Read drafts and previews |
| Client | Read drafts, leave review notes and see their own notes |
| SEO Manager | Use Edit SEO to change search title, description and indexing preference |
| Content Editor | Use Edit text to change the draft title and plain text. Manage collection records and revisions |
| Designer | Edit layouts, page documents, media, components and styles. Review notes |
| Editor | Edit full drafts, media, designs and collections. Review notes |
| Publisher | Review, stage, schedule and activate releases |
| Site Admin | Edit the website, publish and manage site collaborators |

All site roles can see drafts. A review invitation is appropriate only when the recipient may read the website's unpublished content. Site Admins can delegate the same site role. Workspace settings, website exports, account-level integrations and transfer controls have separate restrictions.

Under **Pages** or **Blog**, choose **Review notes** to leave feedback on the current draft revision. Editors can resolve feedback. A client sees only their own notes. If a draft changed, reopen it and check the new revision before commenting.

### Delegate administration

Ask the person to open Account and give you their ID and email through a trusted channel. Verify both directly. An invitation alone does not establish identity.

- A workspace owner can choose the workspace → Workspace Admins to grant or revoke management across all its websites. This includes the ability to publish, invite people and manage integrations. Any separate site role still applies after revocation.
- The installation owner can open Super Admins to delegate infrastructure monitoring. This role can read the Infrastructure report across the installation. It grants no website membership, update authority or Cloudflare credentials. The installation owner retains control of these grants.

### Restore a collection record

Open **Collections**, choose a collection, then **Record history** beside a record. Select a revision to compare its values with today's draft. Confirm Restore revision to create a new draft version. Changed references or concurrent edits may require a fresh review. Values marked At upgrade are the first available snapshot of a record that existed before revision tracking. Website ZIP exports support up to 500 record revisions within 1 MB of record values.

### Set a website color palette

Open **Themes**, preview Forest, Iris or Clay and adjust the light and dark text and background colors. Save a new shared style with a unique name, then use the style on elements in the designer. Flow checks a minimum preview contrast of 4.5 to 1. Review actual pages too, especially elements with local styling. Changing an existing pair updates all draft styles that use its tokens on this website. Publication remains a separate step.

## Manage installation access and activity

- As the installation owner, press Ctrl+K, search for **Installation settings** and open it. You can show a short message to everyone who signs in. Save an empty message to clear it. If another owner session saves first, reopen the settings before retrying.
- Clear **Allow new invitations** or **Allow new MCP connections** to pause creation across workspaces. Review pending invitations and active connections separately. They stay valid until they expire or you revoke them.
- **Mark as read** acknowledges your current notification summary. A newer summary can appear again. This action leaves the underlying messages and events intact.
- In **Domains**, check a hostname and choose **Save domain plan** to keep it for later. Site managers can save up to 50 plans per site. Removing a plan leaves DNS and website traffic unchanged.
- Open **Site usage** and expand **Scheduled publishing history** to inspect a release and its state changes. Owners can also expand **Release check history** in Updates. A verified update notice means a check succeeded. Installation is a separate step.
- To back up custom CSS or JavaScript, keep the original filename from **Save settings**. Include the file in a [private recovery copy](../DEPLOYMENT.md#include-static-code-in-a-private-recovery-copy). To resume, open the same release, choose **Customize ZIP** and **Load settings**, and review your code.
