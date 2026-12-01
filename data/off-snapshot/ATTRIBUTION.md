# Attribution

The product records in `products.json` come from Open Food Facts, a database of food products made by its contributors.

- Source: Open Food Facts, https://world.openfoodfacts.org
- Credit line: "Product data from Open Food Facts contributors, https://world.openfoodfacts.org, available under the Open Database License."
- Database license: Open Database License (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/
- License of the individual contents: Database Contents License (DbCL) 1.0, https://opendatacommons.org/licenses/dbcl/1-0/
- Terms of use: https://world.openfoodfacts.org/terms-of-use

## What was changed

Each record is reduced to six fields (code, product name, brands, ingredient texts, label tags, state tags) by `normalizeOff` in `src/food/normalize.ts`: white space is collapsed, control characters are removed, tags are put in lower case and long text is cut. Nothing else is edited. A person compares each record with the pack in hand before it ships (see `README.md`).

## Where the app shows the credit

The source view credits Open Food Facts on every food verdict (spec section 9.6). The fixed sentence there also says that the record was not checked against JAKIM's register.

## What is not from Open Food Facts

The word lists in `src/food/terms.ts` are hand-written and MIT. Nothing in this repository is copied or derived from the Open Food Facts taxonomy file.

## Status of this notice

The license names and addresses above are the ones Open Food Facts publishes. Nobody opened those pages during the build run that wrote this file, so treat them as UNVERIFIED until a person confirms them, and confirm them before a record ships.
