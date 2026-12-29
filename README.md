# Impact Landscapes, rebuilt with AI

See from the air what your food does to the planet. Every product is a landscape, and every field is one step in making it. The larger and drier the field, the larger its share of the impact. Click a field to fly in and see what that step is made of.

**Live:** https://mscheve.github.io/impact-landscapes-rebuilt-with-ai/

![The 2022 version and the 2026 version next to each other, both showing the same three pizzas](pics/2022-and-2026-laptop.jpg)

In 2022 Martijn Scheve built [Impact Landscapes](https://mscheve.github.io/ImpactLandscapes/) as the graduation project for his master's at the Jheronimus Academy of Data Science. It was on the longlist of the [Information is Beautiful Awards 2022](https://www.informationisbeautifulawards.com/showcase/5212-impact-landscapes). At the end of 2026 he had Claude, the AI model made by Anthropic, build it again from the ground up. The idea is his and has not changed: a Voronoi treemap drawn as a landscape. The [original](https://github.com/mscheve/impactlandscapes) is left exactly as it was, so you can compare the two.

## What is different

The first six rows are points the 2022 thesis itself lists as not finished.

| | 2022 | 2026 |
|:--|:--|:--|
| Fields when you go deeper | Rearranged at every step | Keep their place, so going deeper is a flight |
| Colour blindness | Not checked | A second set of colours, not yet tried by someone who is colour-blind |
| Phone and Safari | Made for a laptop, does not work in Safari | Laid out for a phone, written to web standards. Not yet tried in Safari itself |
| Your own data | By changing the code | Choose a CSV file or drop it on the page |
| Saving an image | Not possible | One button |
| Cost next to impact | Not possible | Still not possible, there is no data for it |
| Data | 11 products, climate only | The same 11, plus 2,451 foods with 17 kinds of impact |
| Sharing | One address for everything | The link opens the view you are looking at |

The 2022 version was tested with five experts. The new one has not been tested with people yet.

## Data

- **The 11 products of 2022** (`data/2022`): contribution trees from Agribalyse 3.0.1, exported with openLCA, copied unchanged from the original. They go up to 16 layers deep.
- **2,451 foods** (`data/foods`): [Agribalyse 3.2](https://doc.agribalyse.fr/documentation), from the open tables of ADEME, the French agency for ecological transition: [by ingredient](https://data.ademe.fr/datasets/agribalyse-31-detail-par-ingredient) and [by step](https://data.ademe.fr/datasets/agribalyse-31-detail-par-etape). Published under the Licence Ouverte / Open Licence. The ingredient names were translated from French for this project, see `scripts/ingredients-en.json`.

The two sets come from different versions of the database and are counted differently, so do not compare a number from one with a number from the other. These are averages for products as eaten in France.

Some choices that affect what you see:

- The size of a field follows its share of the impact. Over the 3,004 fields that were measured, the average error is 0.07 percentage points and the largest 0.3.
- Steps with a negative amount, such as CO₂ that is taken up, cannot be drawn as a field and are left out.
- Where the parts of a step do not add up to the whole, the rest is shown as "Smaller steps".
- A chain of steps that all have the same size is drawn as one field.

## Your own data

Open "Your own data" and choose a CSV file, one per product. Nothing is uploaded: the file stays in your browser. The columns are those of 2022, separated by commas or semicolons:

| Column | Needed | What it holds |
|:--|:--|:--|
| `id` | yes | The number of the step |
| `parent_id` | yes | The number of the step it belongs to. Empty for the product itself |
| `Process` | yes | The full name |
| `Amount` | yes | The impact, including everything below it |
| `Process_shorthand` | no | A short name for on the map |
| `Unit` | no | For example `kg CO2 eq` |
| `Phase`, `Location` | no | The phase and the place |

[An example](data/2022/TableApple1kg_ClimateChange.csv).

## Running it

There is no build step. The page is HTML, CSS and JavaScript modules, and GitHub Pages serves the files as they are.

```bash
npm start        # http://localhost:8080
npm test         # Node 20 or later, no packages needed
npm run data     # downloads the Agribalyse tables and writes data/foods again
```

- `js/tree.js` turns tables into trees, `js/layout.js` divides a circle into fields, `js/draw.js` paints them.
- `js/data.js` holds the products and the explanations, `js/app.js` the page itself.

## Licence

The code is under the [Mozilla Public License 2.0](LICENSE), like the original. The Voronoi calculation is [d3-voronoi-map](https://github.com/Kcnarf/d3-voronoi-map) by Franck Lebeau, see `vendor/LICENSES.txt`. The typeface is Work Sans, under the SIL Open Font License, see `fonts/OFL.txt`. The data belongs to ADEME and keeps its own terms.
