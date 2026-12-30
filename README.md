# Impact Landscapes, rebuilt with AI

See from the air what your food does to the planet. Every product is a landscape, and every field is one step in making it. The larger and browner the field, the larger its share of the impact. Click a field to fly in and see what that step is made of.

**Live:** https://mscheve.github.io/impact-landscapes-rebuilt-with-ai/

![The 2022 version and the 2026 version next to each other, both showing the same three pizzas](pics/2022-and-2026-laptop.jpg)

In 2022 Martijn Scheve built [Impact Landscapes](https://mscheve.github.io/ImpactLandscapes/) as the graduation project for his master's at the Jheronimus Academy of Data Science. At the end of 2026 he had Claude, the AI model made by Anthropic, build it again from the ground up. The idea is his and has not changed: a Voronoi treemap drawn as a landscape. The [original](https://github.com/mscheve/impactlandscapes) is left exactly as it was, so you can compare the two.

## How to read it

A light step is a green field. Heavier ones turn yellow and then brown, in the colours of 2022. A lighter product sits in a dashed ring that has the size of the heaviest one next to it.

Each kind of harm also has its own kind of land, so you can tell from the picture what is being counted.

![Two lasagnas next to each other. Each is divided into climate, water, land, air, raw materials and health, every one with its own kind of ground](pics/kinds-of-harm.jpg)

| Ground | Harm |
|:--|:--|
| Parched grain | Climate change, ozone layer |
| Water | Water scarcity, algae in fresh water and in the sea, poison in fresh water |
| Ploughed land | Land use, acid rain, too much nitrogen on land |
| Fields under smog | Fine dust, summer smog |
| Quarry | Fossil energy, metals and minerals |
| Purple heather with bare patches | Substances harmful to people, radiation |

In 2022 the heavy fields were brown and looked like earth, while land use was also one of the things you could measure. An early version drew water around the smaller circles, which looked like water use. Now water only appears where water is counted, and ploughed soil where land is. Climate keeps its brown, but as a grain field that dried out.

The numbered circles above the landscapes show where you are, as they did in 2022. Click a field and it joins the route with its name. Click an earlier step to go back, or a higher number to see more layers at once. If one of the products does not have the step you clicked, it turns grey: it is not part of that comparison. "Settings and help" holds the settings, a guide, what a point means and where the figures come from. The products of 2022 are there too, under "2022 version".

What stands on a field shows what happens there: farms with cows, pigs, chickens or sheep, orchards, cleared forest, fishing, factories, power lines, roads, chemicals, packaging, shops and kitchens. It follows from the name of the step and is there to help you find your way. It is not data.

**Only climate can be counted in CO₂ equivalents.** Water is counted in cubic metres, land in points, fine dust in cases of disease. "All kinds of harm, side by side" puts them in one landscape by comparing each with what an average person in the world causes in a year, and then weighing it as the European Commission does in its Environmental Footprint (EF 3.1). A person's whole year is a million points. How heavily each kind weighs is a choice made by experts, not a measurement.

## What is different

The first six rows are points the 2022 thesis itself lists as not finished.

| | 2022 | 2026 |
|:--|:--|:--|
| Fields when you go deeper | Rearranged at every step | Keep their place, so going deeper is a flight |
| Colour blindness | Not checked | A second set of colours, not yet tried by someone who is colour-blind |
| Phone and Safari | Made for a laptop, does not work in Safari | Laid out for a phone, written to web standards. Not yet tried in Safari itself |
| Your own data | By changing the code | Paste from a spreadsheet, choose a file or drop it on the page |
| Saving | Not possible | The landscapes as an image, the figures as a table |
| Cost next to impact | Not possible | Still not possible, there is no data for it |
| Data | 11 products | The same 11, plus 2,451 foods |
| Kinds of harm | Climate | 16, apart or side by side in one landscape |
| What the ground means | Green to brown | Green to brown for climate, and land of its own for every other kind of harm |
| Fields | Flat colour with rows | The same colours and thick hedges, with rows along the longest side, headlands, trees, farms, animals and roads |
| Where you are | Numbered circles that choose how deep you look | The same circles as a route. Every step you took has its name and takes you back, the numbers after it show more layers |
| A product without the step you click | Stays as it is | Turns grey and says what it does not have |
| Your own meal | Not possible | Build it in grams, copy it, change one thing and compare |
| A fair comparison | Per product | Also per 100 grams of protein or per 1,000 kilocalories |
| Alternatives | None | Lighter foods of the same kind, and where a food stands among all others |
| In plain words | The figures | One sentence with the main finding, where the difference comes from, and how far you would drive for it |
| How sure it is | Not shown | The data quality score of Agribalyse, per food |
| Finding a food | A list | Search with help for spelling, or browse by group |
| Sharing | One address for everything | The link opens the view you are looking at, your meal included |

The 2022 version was tested with five experts. The new one has not been tested with people yet.

## Data

- **The 11 products of 2022** (`data/2022`): contribution trees from Agribalyse 3.0.1, exported with openLCA, copied unchanged from the original. They go up to 16 layers deep.
- **2,451 foods** (`data/foods`): [Agribalyse 3.2](https://doc.agribalyse.fr/documentation), from the open tables of ADEME, the French agency for ecological transition: [by ingredient](https://data.ademe.fr/datasets/agribalyse-31-detail-par-ingredient) and [by step](https://data.ademe.fr/datasets/agribalyse-31-detail-par-etape). Published under the Licence Ouverte / Open Licence. The ingredient names were translated from French for this project, see `scripts/ingredients-en.json`.
- **Protein and energy per food**: the [Ciqual table](https://ciqual.anses.fr) of 2025 by Anses, the French food safety agency. The 2020 table was published under the Licence Ouverte. For 2025 we did not find the terms spelled out, so check them before you reuse these two columns.
- **Weights for all kinds of harm together**: the European Commission's Environmental Footprint 3.1. Added up this way, 2,421 of the 2,451 foods come within 2% of the single score that Agribalyse publishes itself. Putting the 16 kinds into six families is a choice of this project.
- **Driving**: 214 grams of CO₂ per kilometre for a petrol or diesel car, fuel only, from [Impact CO₂](https://impactco2.fr) by ADEME.
- **The bakery** (`data/example-bakery.csv`): made-up figures, only there to show how your own data works.

The two sets come from different versions of the database and are counted differently, so do not compare a number from one with a number from the other. These are averages for products as eaten in France.

Some choices that affect what you see:

- The size of a field follows its share of the impact. Over the 3,004 fields that were measured, the average error is 0.07 percentage points and the largest 0.4.
- Steps with a negative amount, such as CO₂ that is taken up, cannot be drawn as a field and are left out.
- Where the parts of a step do not add up to the whole, the rest is shown as "Smaller steps".
- A chain of steps that all have the same size is drawn as one field.

## Your own data

Open "Your data" and paste cells from a spreadsheet, choose a CSV file or drop one on the page. Nothing is uploaded: the figures stay in your browser. It works for anything that adds up, such as emissions, energy or costs.

The simplest table has one column per level, and the amounts last:

| Department | Kind | Amount (kWh) |
|:--|:--|--:|
| Office | Heating | 1,200 |
| Office | Lighting | 300 |
| Vans | Diesel | 2,000 |

The unit comes from the heading of the last column. Both 1,234.5 and 1.234,5 are understood. [An example](data/example-bakery.csv).

The files of 2022 work as well. They have a row per step: `id`, `parent_id` (empty for the product itself), `Process` and `Amount`, and if you like `Process_shorthand`, `Unit`, `Phase` and `Location`. "Save table" gives you this format. [An example](data/2022/TableApple1kg_ClimateChange.csv).

## Running it

There is no build step. The page is HTML, CSS and JavaScript modules, and GitHub Pages serves the files as they are. Every change to the `main` branch is published there automatically, usually within a minute.

```bash
npm start        # http://localhost:8080
npm test         # Node 20 or later, no packages needed
npm run data     # downloads the Agribalyse tables and writes data/foods again
```

- `js/tree.js` turns tables into trees, `js/layout.js` divides a circle into fields.
- `js/draw.js` paints them, with the grounds and signs from `js/terrain.js` and the colours from `js/colour.js`.
- `js/data.js` holds the products, the kinds of harm and the explanations. `js/rank.js` finds lighter foods.
- `js/choose.js` is the bar at the top, `js/app.js` the rest of the page.

## Licence

The code is under the [Mozilla Public License 2.0](LICENSE), like the original. The Voronoi calculation is [d3-voronoi-map](https://github.com/Kcnarf/d3-voronoi-map) by Franck Lebeau, see `vendor/LICENSES.txt`. The typeface is Work Sans, under the SIL Open Font License, see `fonts/OFL.txt`. The data belongs to ADEME and Anses and keeps its own terms.
