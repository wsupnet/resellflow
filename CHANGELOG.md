# Changelog

What's new in each ResellFlow version. The app shows the entries newer than the
last version you saw, once, the next time you sign in after an update.

Format: one `## <version> — <date>` heading per release (newest first), then
`- **Title**: description` bullets. The newest heading is the app's version, so
bump `package.json` to match when you add one.

## 0.8.1 — 2026-12-17

- **Large backups restore**: a backup over 30 MB (roughly 50 or more photos) downloaded fine but couldn't be restored. Backups up to 10 GB now restore, with progress shown while they upload. Backups you already have work too, whatever version made them.
- **"Not the same product" choices are restored**: products you had marked as not the same on a lot page came back as suggestions after a restore. They now stay dismissed.
- **Restore tells you about missing photos**: if a photo is missing or damaged in the backup, the result now says how many and which items they belong to, instead of skipping them silently. Messages for unreadable or incomplete files are clearer, and the result stays on screen.

## 0.8.0 — 2026-12-16

- **Filter by text**: **Inventory → Filters** has a new **Text** filter. Choose **Contains**, **Starts with** or **Does not contain**, then type the text to look for in names, lot names and SKUs. Separate several with commas: "japan, sealed" with **Does not contain** hides items with either one. Works in By item and By product, and together with search and the other filters.

## 0.7.0 — 2026-12-09

- **Past updates in Settings**: **Settings → What's new** lists every version's changes as short titles, newest first. Click one to read more. The version you're running also shows at the bottom of the sidebar and in the top bar's **More** menu, and clicking it opens the list.
- **No sideways scrolling on Inventory**: when the screen isn't wide enough for the add form and the list side by side (more often with the sidebar), the form folds into **+ Add inventory** above a full-width list, so every column fits without scrolling.

## 0.6.0 — 2026-12-09

- **Copy photos to several items at once**: in **Inventory**, tick the items that need photos (plus the one that has them), then **Copy photos →** in the bar above the list. Pick which item and photos to copy, and every ticked item that has no photos gets them. Items that already have photos are left alone.
- **Inventory list fits the window**: on mid-size screens the items list no longer pushes the page wider than the window; the table scrolls sideways inside its box instead.

## 0.5.0 — 2026-12-09

- **Copy photos from another item**: bought a duplicate? On the item page, under Photos, click **Copy photos from another item…**. Other units of the same product are listed first, or search any item by name. Untick any photos you don't want, then copy. The copies are separate, so deleting one later leaves the original alone.

## 0.4.0 — 2026-12-09

- **Sidebar menu**: prefer the menu down the left side? Choose **Sidebar** under **Settings → Preferences → Menu layout**. Collapse it to a strip of icons with the button at the bottom; it stays the way you left it. Switch back to the top bar any time. Phones keep the top bar.
- **Bold text in What's new**: words meant to be bold in this popup (like menu names) now show in bold instead of with stray asterisks around them.

## 0.3.1 — 2026-11-17

- **Tidier By product list**: a product's family now shows as a small line under its name instead of a large badge, and the Rename button is a small pencil icon.
- **Better family name suggestions**: a suggested family keeps words that are part of the title, so "Pink Floyd - The Wall" is no longer suggested as "Floyd - The Wall".
- **No more duplicate or empty families**: typing the name of a family you already have adds to it instead of making a second one, and a family left with no products after a move or merge is removed.
- **Family fixes**: moving a product to another family clears its old version label; the Deal Checker's family list shows each version's condition; and the family highlights in Insights and the Deal Checker are no longer bright white in dark mode.
- **Empty products are cleaned up**: deleting a product's last item, or the purchase it came from, now removes the empty product as well, so it no longer lingers in its family with nothing in stock.

## 0.3.0 — 2026-11-09

- **Product families**: group different products that are really the same thing, like the US and Japan releases of an album or the colours of a console. Each keeps its own barcode and profits; the family shows them side by side with combined totals ("sold 5 across US, Japan, Mexico"). Find them under **Inventory → By family**.
- **Family suggestions**: the app spots products with matching names (for example "New 3DS LL - Blue" and "NEW 3DS LL - Burgundy") and offers to group them. Accept, rename, or say **Not a family**.
- **Families in Insights**: switch Insights to **Families** to rank each family as one combined row.
- **Deal Checker uses family sales**: scan a version you've never sold, and if another version in its family has sold, you can use that as the benchmark for a verdict.
- **Clearer privacy settings**: Settings → Locations and the "What leaves your server" list show their descriptions on screen again instead of behind a **?**.
- **Roomier dropdowns**: the arrow on every dropdown now sits a little in from the edge.
- **See your sessions**: Settings → Account → Sessions lists every browser and device signed in to your account, marks **This session**, and lets you sign any other one out.

## 0.2.1 — 2026-11-09

- **Tidier Settings**: the long explanations are gone. Hover over or tap the **?** next to a setting to see what it does.

## 0.2.0 — 2026-11-09

- **Edit purchase details from the item page**: change an item's purchase date, best-guess flag, source, location and (for single buys) what you paid, right on its page. For an item from a lot, the change applies to the whole lot.
- **Pick which unit to edit**: if you have more than one of something, the item page lists every unit so you can pick the right one. Clicking a product in Inventory → By product opens a new product page listing every unit.
- **Timezone setting**: Settings now has a timezone, filled in from your browser. It decides what "today" is when you leave a date blank, and where days, months and years start in reports.
- **See what's behind a product's numbers**: on Analytics → Insights, click a product (its name or its bar) to see every sale behind it: what you paid, its share of a lot, each fee and expense, and how the net and ROI were worked out.
- **Settings, reorganised**: Settings is split into clear sections (fees, currency, preferences, privacy, data, account and more) with a menu down the side. Each section saves on its own.
- **Deal checker shows sold items only**: the search only lists products you've actually sold, so every result has real sale history behind it.
- **What's new**: this popup. After each update you'll see what changed, once.

## 0.1.0 — 2026-11-08

- **Inventory**: track single buys and lots, with photos, barcodes, conditions, and stock grouped by product.
- **Lots that split themselves**: a lot's cost is shared across its items in proportion to what each one sells for, so profit always rolls back to the lot it came from.
- **Sales and bundles**: record eBay, Mercari, Facebook and other sales, including bundles that mix items from different lots. Fees are worked out from your Settings.
- **Expenses**: log shipping supplies, import fees and other costs, attached to an item, lot or sale, or kept general.
- **Dashboard and reports**: profit, ROI, days to sell, best sources and locations, monthly trends, and CSV exports for your accountant.
- **Dollars and yen**: work in USD, yen or both, with rates locked at each purchase and sale.
- **Deal checker**: scan a barcode in the store and see whether the asking price is a good buy, based on your own sales.
- **Backups**: download everything (with photos) and restore it on another install.
