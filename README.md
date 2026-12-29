# amblelang Playground

Warning: at the moment this is full of slop!!

A static browser playground for the **published** `@amblelabs/lang` package. The interpreter is not copied into this project and is not reimplemented in JavaScript: Vite bundles the package installed from the Forgejo npm registry.

## Requirements

- Node.js 20.19 or newer
- npm
- Read access to `@amblelabs/amblelang` in the Forgejo package registry

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite (normally <http://localhost:5173/>).

## Build the static site

```sh
npm run build
```

The complete static website is written to `dist/`. Deploy that directory to any static host (Forgejo Pages, GitHub Pages, Nginx, object storage, etc.). No Node server or API is required at runtime.

To test the production build locally:

```sh
npm run preview
```

## Interpreter package and public API

`.npmrc` maps the `@amblelabs` scope to:

```text
https://code.amblelabs.dev/api/packages/amblelabs/npm/
```

`package.json` installs `@amblelabs/amblelang` from that registry. The adapter in `src/interpreter.js` imports the package as an ES module and expects a named `evaluate(source)` export (or `default.evaluate(source)`). This is the browser bridge API discussed when configuring the TeaVM ES module. The adapter checks for the export at runtime and reports the package's actual exports if it is missing.

The adapter accepts either a direct return value or an object containing `output`/`stdout` and `result`/`value` fields. It also captures browser console output in case the TeaVM runtime routes `System.out` there.

If the published package exposes a differently named bridge, change only `findEvaluator()` in `src/interpreter.js` to call that API. The rest of the playground is independent of the Java implementation.

### Private package access

If the package is private, configure npm authentication locally or in the build environment. Do not commit credentials. For example:

```sh
npm config set -- \
  //code.amblelabs.dev/api/packages/amblelabs/npm/:_authToken \
  "$PACKAGES_TOKEN"
```

For a public package, no token is needed to install it.

## Features

- Runs the published interpreter in the browser; execution does not contact a backend.
- Example programs for variables, conditionals, functions, loops, collections and the math library.
- `Ctrl+Enter` / `Cmd+Enter` to run; Tab inserts four spaces.
- Result and captured browser-console output panel.
- Saves the editor contents in `localStorage` and can create share links with the source in the URL fragment.
- Vite emits a static `dist/` site; `base: './'` supports deployment under a subpath.

## Notes

The playground's `evaluate(source)` contract must be present in the published TeaVM package. If that bridge has not been added to the package yet, the page still builds, but running code will display a diagnostic listing the exports available from the installed package.
