# Landmark Swap

**Doesn't look right? Fix it.**

[Arnis](https://github.com/louis-e/arnis) turns any place on Earth into a Minecraft world. If a building in your world doesn't look right, this tool swaps it for one that people shaped for [OpenCities](https://opencities.dev): 8,481 buildings in 377 places.

| Made by Arnis | Swapped |
| --- | --- |
| ![A church drawn as a dark box without a tower](pictures/st-botolphs-arnis.png) | ![The same church with its tower and tiled roof](pictures/st-botolphs-swapped.png) |
| ![A college in mixed white and yellow walls](pictures/queens-arnis.png) | ![The same college in red brick](pictures/queens-swapped.png) |

St Botolph's Church and Queens' College in Cambridge, shaped by [jasoncartwright](https://github.com/jasoncartwright). Drawn by this tool, without the game's textures. Map: [OpenCities](https://opencities.dev), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), data under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)

## Use it

1. **[Download landmark-swap.html](https://github.com/zhou-boxuan/landmark-swap/releases/latest/download/landmark-swap.html)** and open it with a double click. It opens in your browser. There is nothing to install.
2. Choose the folder of your world. No world yet? Press "Try an example".
3. Compare the pictures, and choose the buildings that you like better.
4. Press "Make my new world", unzip the file, and move the folder into your saves folder.

Your world stays on your computer and is never changed. You get a new copy.

It runs in the browser, so Windows, macOS and Linux all work. It was tested in Chrome on a Mac. You need the internet, because the buildings come from GitHub.

## Good to know

- **Only for Java Edition**, and only for worlds made by Arnis. They have a file, `metadata.json`, that says where on Earth they are.
- **Sometimes Arnis looks better.** It has good landmarks of its own, such as the Arc de Triomphe. That's why you see both and choose.
- The whole building must be inside your world, and lower than the world's height limit. The Burj Khalifa is too tall at full scale.
- A larger scale in Arnis gives more detail.
- Rooms are empty, with plain floors in glass towers.
- Buildings right next to it stay. If a wall of the old building is left over, or a piece of a neighbor is gone, please [open an issue](https://github.com/zhou-boxuan/landmark-swap/issues) with the name of the building.
- **Not tried inside the game yet.** The new worlds were checked with another program that reads Minecraft worlds. Keep your first world, as always.

## Is a building missing?

You can shape it yourself in OpenCities, also with an AI assistant such as Claude Code. [See how](https://github.com/william-wei-zhu/opencities/blob/main/CONTRIBUTING.md). When it's there, it can come into this list too.

## For developers

No dependencies. You need Node 22 or later.

```sh
npm test                          # the tests
npm run build                     # src and data into landmark-swap.html
npm run index -- ../opencities    # a new list, from your copy of OpenCities
node scripts/pictures.mjs         # the pictures above
```

| File | What it does |
| --- | --- |
| [src/swap.js](src/swap.js) | Turns a shape into blocks, clears the old building, puts the new one there |
| [src/place.js](src/place.js) | Finds a spot on Earth in an Arnis world |
| [src/world.js](src/world.js), [region.js](src/region.js), [nbt.js](src/nbt.js) | Read and write Minecraft worlds |
| [src/blocks.js](src/blocks.js) | Chooses the block for a color |
| [src/app.js](src/app.js), [work.js](src/work.js) | The page, and the work behind it |

## Credits and licenses

The code is [MIT](LICENSE). The list of buildings is [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). [CREDITS.md](CREDITS.md) has everything, with the example world's sources. Keep the `CREDITS.txt` in your new world when you share it.

This isn't part of Arnis or OpenCities, and neither of them made or endorses it.

NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.
