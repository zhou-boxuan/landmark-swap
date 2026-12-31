# Credits

## Buildings

Map: [OpenCities](https://opencities.dev), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), data under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)

The buildings come from the [OpenCities repository](https://github.com/william-wei-zhu/opencities) and were shaped by its contributors. The page loads them from there, at one exact commit. Landmark Swap turns their shapes into blocks and changes nothing else.

- [data/buildings.json](data/buildings.json) is a list made from OpenCities' data, with some outlines straight from OpenStreetMap through the [Overpass API](https://overpass-api.de/). It names the maker and the license of every building, and the sources of every place. **This list is under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)**, and so is the copy of it inside `landmark-swap.html`.
- Most buildings are under the ODbL too. Some 3D models are under the MIT License, CC BY 4.0 or CC0. The page shows which one, with links to the maker and the source.
- [test/st-botolph-s-church.json](test/st-botolph-s-church.json) is St Botolph's Church in Cambridge by [jasoncartwright](https://github.com/jasoncartwright), from OpenCities, under the ODbL. Its shape follows open height data of the [Environment Agency](https://environment.data.gov.uk/survey).
- The buildings in the pictures were shaped by [jasoncartwright](https://github.com/jasoncartwright) as well.

Every new world gets a `CREDITS.txt` that names each building, its maker, license and source, and the other sources of its place. **Keep it with the world when you share it.**

## Arnis

[Arnis](https://github.com/louis-e/arnis) by Louis Erbkamm (louis-e) makes the worlds. To find the right spot in a world, [src/place.js](src/place.js) follows the arithmetic of Arnis (Apache License 2.0), written anew in JavaScript. No code or files of Arnis are in this repository, apart from the example world that it made.

## The example world

[example/cambridge.zip](example/cambridge.zip) was made with Arnis 3.6.0. Its sources are in [example/CREDITS.txt](example/CREDITS.txt), and in the zip file itself.

## Minecraft

NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.

No textures, code or other files of the game are in this repository. "Minecraft" is a trademark of Microsoft.

## Code

The code is under the [MIT License](LICENSE), © 2026 zhou-boxuan. Written with [Claude Code](https://claude.com/claude-code).
