# cvp-viewers

[한국어](README.ko.md)

Read-only file viewers for React, [`@cvprun/viewers`](https://www.npmjs.com/package/@cvprun/viewers), and a
server-less demo app built with them. Drop files, folders or a zip on the demo to preview them in your browser.
Files never leave your device.

> Work in progress. Supported formats and usage will follow once the library is in place.

## Demo app

```sh
./npm ci
./dev            # http://localhost:48944
```

## Scripts

| Script                  | What it does                                                         |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Demo dev server (port 48944)                                         |
| `npm run build`         | Type check and build the demo (`dist/`)                              |
| `npm run build:lib`     | Build the library (`dist-lib/`: ESM, type declarations, CSS)         |
| `npm run preview`       | Serve `dist/` with `wrangler pages dev` (same headers as production) |
| `npm test`              | Unit tests (Vitest)                                                  |
| `npm run e2e`           | End-to-end tests on `dist/` (Playwright, Chromium)                   |
| `npm run pack:check`    | Build the library and check the npm package                          |
| `npm run storybook:dev` | Storybook for the library parts (port 6034)                          |
| `./check-all.sh`        | All of the above, in CI order                                        |

The `./node`, `./npm` and `./npx` wrappers install the pinned Node.js version (`.node-version`) inside the repository
on first use.

## License

[MIT](LICENSE).
