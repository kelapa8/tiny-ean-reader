# tiny-ean-reader
Reads EAN-13 and UPC-A barcodes from camera pixels. Plain JavaScript, no dependencies, one file, about 2.7 kB with gzip. Runs in browsers and in Node.js.

Why: `BarcodeDetector` is missing in several browsers, and the usual libraries are large when all you need is the code on a product, a book or a record.

```js
import { decodeImage } from './ean.js';
const code = decodeImage(context.getImageData(0, 0, width, height));                  // '4006381333931' or null
const best = decodeImage(context.getImageData(0, 0, width, height), { lines: 80 });   // slower, for a single photo
```
UPC-A comes back as EAN-13 with a leading zero. `decodeRow(brightness)` reads one row of brightness values, `check(code)` tests length and check digit, `draw(code)` gives the 95 modules of a code as a string of 0 and 1.

## Try it
`python3 -m http.server`, then open http://localhost:8000. Camera or photo; nothing is uploaded. On a phone the browser wants HTTPS for the camera.

## How well it reads
26 photos of real packages from Wikimedia Commons, 1280 pixels wide, in which the reader built into macOS finds a code (that answer is taken as the truth):

| | right | wrong | not read | time per photo, Mac |
|---|---|---|---|---|
| default, 32 lines per direction | 19 | 0 | 7 | about 0.02 s |
| `lines: 80` | 22 | 0 | 4 | about 0.03 s |

The photos are listed in `bench/photos.csv` with their licences; they are not part of this repository. To repeat it, download each one 1280 pixels wide, save it as BMP under the name in the first column (macOS: `sips --resampleWidth 1280 -s format bmp IN --out 00.bmp`) and run `node bench/run.mjs FOLDER 32`. A picture without any code takes longer, about 0.1 s and 0.2 s, because every line is tried.

The scan directions were chosen while looking at these same photos, so expect less on others. Not yet tested with a live camera on many phones.

## Limits
EAN-13 and UPC-A only: no EAN-8, UPC-E, QR or Code 128. A bar should be about 3 pixels wide, so the code should fill a quarter of a 1280 pixel picture. Strong blur, creases and glare defeat it. For hard cases use ZXing or ZBar.

## How it works
Lines are laid across the picture in ten directions. On each, edges are placed between pixels, where brightness crosses the middle between the darkest and brightest nearby. Bar widths are compared with the digit patterns, and the check digit has to fit. A code counts only when two lines agree and at least half of the second one's pixels are not in the first. A wrong code is still possible, so compare it with what you expect where it matters.

## Tests
`node --test`

Written with AI assistance. Issues with a photo that fails are welcome. MIT licence.
