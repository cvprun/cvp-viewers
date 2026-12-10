# cvp-viewers

[한국어](README.ko.md)

Read-only file viewers for React, published as [`@cvprun/viewers`](https://www.npmjs.com/package/@cvprun/viewers),
and a server-less demo app built on them. Drop files, folders or a zip on the demo to preview them in your browser.
Files never leave your device.

## Formats

| Viewer       | Files                                                                            |
| ------------ | -------------------------------------------------------------------------------- |
| Image        | png, jpg, gif, webp, svg, bmp, avif, ico                                         |
| Video, audio | mp4, webm, ogv, mov, m4v; mp3, wav, ogg, oga, m4a, flac, aac, weba               |
| Text, code   | 79 extensions, highlighted with CodeMirror; large files load 2 MB at a time      |
| JSON, CSV    | json, geojson, jsonl as a tree; csv, tsv as a table                              |
| Parquet      | Schema and rows, reading only the row groups on screen                           |
| PDF          | pdf.js with its worker                                                           |
| Font         | ttf, otf, woff, woff2                                                            |
| 3D           | Point clouds (ply, pcd); models (glb, gltf, obj, stl, fbx, dae, 3mf, step, iges) |
| Hex          | Files without an extension and binary data (bin, dat, exe, wasm, …)              |
| Archive      | zip, cbz, tar, tgz: browse the inside like a folder, reading only the index      |

Viewers are picked by extension, declared type and (optionally) the first bytes of the file. The viewer menu switches
between candidates and can make one the default for that kind of file. Hosts can add their own viewers.

## Demo app

```sh
./npm ci
./dev            # http://localhost:48944
```

- **Files**: drop files, folders or a zip anywhere in the window, or use **Add files** / **Add folder**. Folders and
  zips open like folders; click a file to view it and use the arrow keys to move to the next one.
- **Samples**: with nothing loaded, pick a bundled sample: a format tour (one file per format), eight generated sets
  that cover every extension and feature in the table above by kind (images, video and audio, text and code, data
  and documents, 3D, fonts, archives, large files), a UCI Parquet table with a CVP manifest, the glTF Avocado and the
  Righteous font.
- **Memory only**: everything lives in the tab. Reloading it clears the files and the default viewer choices.
- **Extension viewer**: `.cvp.json` manifests open in a summary viewer the demo adds through `extraViewers`
  ([`demo/viewers/`](demo/viewers/)).

## Library

```sh
npm i @cvprun/viewers react react-dom i18next react-i18next sonner
```

```tsx
import {useState} from 'react';

import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {Toaster} from 'sonner';

import {
  ViewerShell,
  createBlobSource,
  viewersI18n,
  type FileSource,
} from '@cvprun/viewers';
import '@cvprun/viewers/style.css';

// 1. Register the viewer strings (namespace `cvpViewers`, ko and en).
void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {[viewersI18n.ns]: viewersI18n.resources.en},
    ko: {[viewersI18n.ns]: viewersI18n.resources.ko},
  },
});

// 2. Wrap your files as sources once, and open one in the shell.
export function Preview({files}: {files: File[]}) {
  const [items] = useState<FileSource[]>(() =>
    files.map((file, i) => createBlobSource(file, {id: `file:${i}`, name: file.name}))
  );
  const [index, setIndex] = useState<number | null>(null);
  return (
    <>
      {items.map((item, i) => (
        <button key={item.id} onClick={() => setIndex(i)}>
          {item.name}
        </button>
      ))}
      <ViewerShell
        open={index !== null}
        onOpenChange={open => !open && setIndex(null)}
        source={index === null ? null : items[index]}
        items={items}
        index={index ?? 0}
        onIndexChange={setIndex}
      />
      <Toaster />
    </>
  );
}
```

- **Without React**: `@cvprun/viewers/core` has the file sources, archive reading, Parquet reading and the viewer
  registry with no React or DOM, for workers, CLIs and servers.
- **Your own viewers**: pass `extraViewers` with a match rule and a lazily loaded pane component.
- **Your own sources**: implement `FileSource` (`read`, `readAll`, `url`) to show files from a server.

See [docs/guides/api.md](docs/guides/api.md) for every prop, the extension point, strings and CSS, and
[docs/guides/file-source.md](docs/guides/file-source.md) for sources and archives (both in Korean).

**CSS**, two ways:

- Without Tailwind: import the compiled `@cvprun/viewers/style.css`.
- With Tailwind v4: import `@cvprun/viewers/theme.css` from your own CSS and add
  `@source "../node_modules/@cvprun/viewers/dist-lib";`.

Dark mode follows `<html class="dark">`. The PDF and STEP/IGES viewers load a worker and WebAssembly as assets of
your bundler (Vite); your Content Security Policy needs `worker-src 'self'`, `'wasm-unsafe-eval'` and, for STEP/IGES,
`'unsafe-eval'`. See [docs/guides/publishing.md](docs/guides/publishing.md).

## Repository layout

| Path           | What                                                                                                                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`         | The npm library. Built to `dist-lib/` by `npm run build:lib`                                                                                                                             |
| `demo/`        | The demo app. Built to `dist/` by `npm run build`                                                                                                                                        |
| `e2e-tests/`   | Playwright tests against the built demo app (`files/` holds the test files)                                                                                                              |
| `docs/guides/` | [API](docs/guides/api.md) · [File sources](docs/guides/file-source.md) · [Demo app](docs/guides/demo-app.md) · [Publishing](docs/guides/publishing.md) · [Origin](docs/guides/origin.md) |

## Scripts

| Script                  | What it does                                                         |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Demo dev server (port 48944)                                         |
| `npm run build`         | Type check and build the demo (`dist/`)                              |
| `npm run build:lib`     | Build the library (`dist-lib/`: ESM, type declarations, CSS)         |
| `npm run preview`       | Serve `dist/` with `wrangler pages dev` (same headers as production) |
| `npm test`              | Unit tests (Vitest)                                                  |
| `npm run e2e`           | End-to-end tests on `dist/` (Playwright, Chromium)                   |
| `npm run pack:check`    | Build the library and check the npm package, in a browser too        |
| `npm run storybook:dev` | Storybook for the library parts (port 6034)                          |
| `./check-all.sh`        | All of the above, in CI order                                        |

The `./node`, `./npm` and `./npx` wrappers install the pinned Node.js version (`.node-version`) inside the repository
on first use.

## Deploying the demo app

The demo app is a static site. On Cloudflare Pages, connect this repository with the `React (Vite)` preset:

| Setting                | Value           |
| ---------------------- | --------------- |
| Build command          | `npm run build` |
| Build output directory | `dist`          |
| Node.js version        | `.node-version` |

Response headers (Content Security Policy and others) come from `public/_headers`. `public/404.html` turns off the
single-page fallback, so a missing path answers 404 instead of the app. Pages builds from the repository, so every
file under `public/` must be committed (a test fails on git-ignored ones).

## Publishing

Push a version tag (`0.1.0`, no `v`) that matches `version` in `package.json`; `.github/workflows/publish.yml` checks everything and
publishes to npm with Trusted Publishing. See [docs/guides/publishing.md](docs/guides/publishing.md).

## License

[MIT](LICENSE). Dependencies keep their own licenses. `occt-import-js`, the STEP/IGES reader loaded only when such a
file is opened, is LGPL-2.1; it is an unmodified npm dependency and is not bundled into this package. The sample
files in `public/samples/` keep the license of their source; see [public/samples/LICENSES.md](public/samples/LICENSES.md).
