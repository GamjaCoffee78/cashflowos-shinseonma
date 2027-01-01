# Cart upsell for okmayaofficial.com (live)

Suggestions inside the cart drawer of the live Shopify theme. The owner approved
the design and asked for it to be built. It must not go live (`theme_publish`)
until they say yes.

Status: LIVE since 2027-01-01, in the theme `[Z21] Reviews Styling [25/11]`.
The owner approved publishing. Ample's own cart upsell is switched off in the
theme, so only this one shows in the cart. Any other theme copy that goes live
later needs these files too.

## How it is installed (live theme: San Francisco 2.4.3, role MAIN)
1. `cart-upsell.liquid` -> `snippets/`, the `.css` and `.js` -> `assets/`.
2. Render the snippet as the first child of `.cart-drawer__footer`, so it is
   redrawn with the drawer (`#CartDrawer`, `.drawer__inner`).
3. Load the CSS and JS once from the layout, not from the snippet: scripts
   inside a redrawn drawer do not run.
4. Add a "Cart upsell" group to `config/settings_schema.json` and set the values
   in `config/settings_data.json`.

## Settings the snippet reads
| id | type | value |
| --- | --- | --- |
| `upsell_enabled` | checkbox | true |
| `upsell_heading` | text | Complete your Korean meal |
| `upsell_heading_shipping` | text | Add 1 more for free shipping |
| `upsell_threshold` / `upsell_near` | number | 60 / 20 (RM) |
| `upsell_shipping_tag` | text | Unlocks free shipping |
| `upsell_set` | product | best-selling-set |
| `upsell_set_a` / `upsell_set_b` | product | soft-tofu-stew-paste / korean-seaweed-soup |
| `upsell_set_label` | text | Make it a Best Selling Set |
| `upsell_bundle_label` | text | Make it a bundle |
| `upsell_full_set` | product | all-in-one-set |
| `upsell_full_set_items` | product_list | the four pastes/sauces and premium-rice-cake-tteok (confirm against the product page) |
| `upsell_product_1`..`7` | product | korean-bulgogi-sauce, premium-chilli-flakes-powder, korean-tteokbokki-sauce, premium-rice-cake-tteok, korean-seaweed-soup, soft-tofu-stew-paste, premium-korean-stone-bowl-with-tray |
| `upsell_note_1`..`7` | text | blank, except 2: Extra heat for stews |

## Bundles and new products

- Two products sold together each need a variant with the **same title**, ending in
  `Bundle`, e.g. `A & B Bundle`. Each pair is tracked by that title, so several
  pairs can be on sale at once.
- `upsell_new_product`, `upsell_new_label`, `upsell_new_note`: one new product shown
  first, offered as its bundle while the bundle is in stock. A draft, unpublished or
  sold-out product is skipped, so it can be set before launch day.
- `upsell_product_8` and `upsell_product_9` (with notes) extend the suggestion list.
