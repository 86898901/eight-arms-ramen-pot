[![make.fun bounty](https://make.fun/badge/u-bryanphan-eight-arms-one-ramen-pot-918097a0.svg)](https://make.fun/bounty/u-bryanphan-eight-arms-one-ramen-pot-918097a0)
[![rank](https://make.fun/badge/u-bryanphan-eight-arms-one-ramen-pot-918097a0/86898901/eight-arms-ramen-pot/rank.svg)](https://make.fun/bounty/u-bryanphan-eight-arms-one-ramen-pot-918097a0)
[![reward](https://make.fun/badge/u-bryanphan-eight-arms-one-ramen-pot-918097a0/86898901/eight-arms-ramen-pot/reward.svg)](https://make.fun/bounty/u-bryanphan-eight-arms-one-ramen-pot-918097a0)

# Eight Arms, No Waiting

![An octopus chef lifts noodles, sprinkles sesame and rings the bell at a lantern-lit ramen counter.](out/entry.png)

Three bowls up, one bell ringing, and a single bead of sweat. In this original make.fun entry, the chef still has a tentacle free to slide your order across the counter.

## Approach

The white headband and dark brows frame the chef’s stare. The arms fan out around the face so the action stays visible at thumbnail size. A teal bowl in the foreground echoes the shop curtains.

`main.ts` draws every shape from coordinates. A scanline rasterizer fills Bézier paths at three times the final resolution on each axis. It averages each nine-sample block into one pixel, chooses a PNG filter per row, and compresses the result with Node’s built-in zlib. Rendering runs offline without dependencies or asset files.

## Render and test

Use Node.js 22.6 or later with built-in TypeScript support.

```sh
OUTPUT_DIR=./out node --experimental-strip-types main.ts
node --experimental-strip-types tests/render.test.mjs
```

The renderer writes `entry.png` to `OUTPUT_DIR`, defaulting to `/output`. The test renders into a temporary directory, verifies the PNG signature, dimensions, checksums and size limit, then decodes the pixels to check color variety.
