# Open Food Facts snapshot

A short list of product records taken from the Open Food Facts database and bundled with the app, so that these products answer with no network.

Records: 0
Compared with the pack in hand: nothing to compare, the list is empty.

The two lines above are read by a test (`src/food/snapshot.test.ts`) and rewritten by `scripts/snapshot.mjs`. Keep their wording up to the colon.

## What is in it

`products.json` is a JSON list. Each entry is one record in the shape `FoodRecord` of `src/food/normalize.ts`:

| Field | Holds |
|---|---|
| `code` | The barcode digits as Open Food Facts gives them |
| `name` | The product name, or null |
| `brands` | The brands, or null |
| `ingredients` | The ingredient texts: the product language first, the English text second |
| `labels` | `labels_tags`, lower case |
| `states` | `states_tags`, lower case |

No image, no nutrition data, no contributor name and nothing from the Open Food Facts taxonomy file is copied.

The list ships empty. It stays empty until the owner approves the fetch (spec section 12.1, N2) and names the contact address for the request (N4).

## How it is filled

```
node scripts/snapshot.mjs --yes --contact <address> <barcode> [<barcode> ...]
```

The script refuses to start without `--yes` and a real contact address. It sends one request per barcode to `world.openfoodfacts.org`, 4 seconds apart, with the User-Agent `tawfiq/<version> (<address>)`. Each answer goes through the same `normalizeOff` the app and the Worker use. Records already in the list are kept, and a fetched record replaces its older copy. To remove a record, delete it from `products.json` by hand and correct the count above.

## The rule for a record

The app answers from this list before it asks the network, so a wrong record here is wrong for every user and no later edit on Open Food Facts corrects it.

A record belongs in the list only when a person has held the pack and compared it with the record: the barcode, the product name, the full ingredient list and any halal mark. After each fetch the script sets the line "Compared with the pack in hand" to "not yet". The person who did the comparison replaces it with their name and the date. A build with a non-empty list and that line unsigned is not ready to ship.

## License

The records are a derivative of the Open Food Facts database. See `LICENSE-ODbL.md` for the license and `ATTRIBUTION.md` for the credit. The code that reads them is MIT, like the rest of the repository.
