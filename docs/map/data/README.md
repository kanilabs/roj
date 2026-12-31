<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
# Data of the events map

The map at <https://kanilabs.github.io/roj/map/> takes the titles, dates and the Sorani, Kurmanji and English descriptions of its events from `extension/data/events/kurdish.json`. The files here add the rest.

| File | What is in it |
| --- | --- |
| `events.json` | `places`: coordinates (latitude, longitude) and names in six languages. `events`, by the `id` in `kurdish.json`: the place, the part of Kurdistan (`bakur`, `bashur`, `rojava`, `rojhilat`, `outside` or `none`), the kind (`attack`, `politics`, `life` or `culture`), the Turkish title, the Persian, Arabic and Turkish descriptions, the picture with its credit, and the sources |
| `geography.json` | Land, lakes, rivers, the globe and the three outlines of Kurdistan with their parts and provinces, as SVG paths in Web Mercator, 50 units to a degree of longitude |
| `cities.json` | The cities and towns shown in gray, the largest first: coordinates (latitude, longitude) and names in six languages. The map shows those inside the chosen outline |
| `../images/` | One picture for an event, at most 480 px, named in `events.json` |

## A new event

Add it to `kurdish.json` first, then add an entry with the same `id` here. The first source is the English Wikipedia article when there is one. Use only pictures with a free licence and fill in `by`, `license` and `page`. `make test` checks that nothing is missing. Holidays without a place in Kurdistan (New Year and the two Eids) are left out on purpose.

## Where the shapes come from

The outlines and provinces are estimates, not official borders.

| Data | Source | Licence |
| --- | --- | --- |
| Kurdish-speaking area | [Kurdish language map](https://github.com/kanilabs/Zimanyar/raw/main/assets/maps/kurdish-geographic-overview.jpg) by Sheyholislami, Anonby and Stone, simplified, then extended by Roj: Lake Urmia, Mosul, Shingal and the land south of Qamishli, Kobani and Ras al-Ayn, Afrin to the Euphrates, Hatay, Koçgiri, and Ardahan, Kars and Iğdır up to the state border, and Khorramabad | CC BY 4.0 |
| Greater Kurdistan | [Greater_Kurdistan.png](https://commons.wikimedia.org/wiki/File:Greater_Kurdistan.png), Wikimedia Commons, simplified | CC0 |
| Kurdish-inhabited area | [CIA map of 1992](https://commons.wikimedia.org/wiki/File:Kurdish_lands_92.jpg), Wikimedia Commons, simplified | public domain |
| Cities | [Wikidata](https://www.wikidata.org/), with some names corrected or transliterated by Roj | CC0 |
| Land, borders, provinces, lakes and rivers | [Natural Earth](https://www.naturalearthdata.com/) | public domain |

The pictures are from Wikimedia Commons, resized. Each one keeps its own licence, shown under it on the map and in `events.json`.
