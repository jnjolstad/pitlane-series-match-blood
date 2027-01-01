# Third-party notices

Series Match itself is MIT licensed (see `LICENSE`). It builds on the components below.

## blood-web (build-time dependency)

The static demo pages are generated with blood-web (`anomalyco/blood-web`), pinned to commit
`26f3f38ece596039213d45986e4810ca047f321c` in `package.lock`. No blood-web source or runtime
JavaScript is copied into this repository or shipped in the built site: the demo pages are
static HTML with this project's own small JavaScript adapter.

> MIT License
> 
> Copyright (c) 2026 Anomaly
> 
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
> 
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
> 
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Blood compiler runtime (compiled into the native CLI and the WebAssembly module)

Programs built with the Blood compiler include parts of the Blood runtime and standard library.

> MIT License
> 
> Copyright (c) 2026 Anomaly
> 
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
> 
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
> 
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

The Blood distribution also lists notices for its own third-party components in its
`THIRD-PARTY-NOTICES.md` and `UNICODE-LICENSE.txt` (Blood 0.0.29 release archive).

## Unicode data

`pkg/series_match/nfkd_table.blood` is a generated table of Unicode NFKD decompositions,
produced with Node.js (Unicode 17.0 data). Unicode data is covered by the Unicode License V3:

> ## Unicode License V3
> 
> Unicode character data and property tables used by `std/unicode.blood`, `std/unicode_tests.blood`,
> `std/url/idna/data.blood`, and `pkg/regex/` are Copyright © 1991-2026 Unicode, Inc.
> Licensed under the Unicode License V3; the full text is in [UNICODE-LICENSE.txt](UNICODE-LICENSE.txt)
> (copied into each packaged tool release archive).
> This notice also covers the normalization tables in `std/text/norm_data.blood`.
> 

## Wrangler (development dependency)

Wrangler is used only for local development and is installed from npm; it is not distributed
with this project. See its own license in `node_modules/wrangler`.
