# KingdomCoder developer homepage

## Files

- `index.html` — homepage markup.
- `css/styles.css` — homepage and globe styling.
- `js/download-data.js` — store download country lists and display-name fallbacks.
- `js/iso3166.js` — complete ISO 3166-1 alpha-3 to numeric-code mapping (249 entries).
- `js/global-reach.js` — D3 globe rendering, store colours, tooltips, country selection and rotation controls.

## Updating store download data

Edit `js/download-data.js`. Add ISO 3166-1 alpha-3 codes to the relevant store array. The globe, country count, legend membership and country list are generated from these arrays.

## Store colours

The palette is in `js/global-reach.js` in the `storeColors` object. Countries appearing in more than one store use the `multipleStoresColor` colour.

## Reduced motion and rotation

Automatic rotation starts off when the visitor's operating system/browser requests reduced motion. Otherwise, it starts on. The visitor can change it with the Auto-rotation button. If the reduced-motion preference changes to enabled while the page is open, automatic rotation is stopped.

## ISO code coverage and map geometry

`js/iso3166.js` contains all 249 ISO 3166-1 alpha-3 entries and their three-digit numeric identifiers. The world-atlas geometry does not necessarily contain a separate drawable polygon for every ISO entry (some territories are too small, grouped, or omitted by the map source). The complete ISO mapping is still available for validating and maintaining the store data.
