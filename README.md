# Meldrift Code

> **Beta: version 1.0.0**
>
> Meldrift Code is in beta. The features described here work, but you may still run into rough edges, and details may change before the stable release. Please report problems or unexpected cards and relations on [GitHub Issues](https://github.com/Kim-kyuho/Meldrift-code/issues).

Meldrift Code is a Visual Studio Code extension that opens a source file as a canvas.

The functions, state and types in the file become cards, and lines between the cards show how they call, read, write and use each other. The file's imports and the files that import it appear as link cards, so you can follow the code from one file to the next.

You still write code in the normal VS Code editor. The canvas opens beside it and stays in sync with it:

- Click a card and the editor jumps to that code.
- Move the cursor in the editor and the canvas selects the matching card.

Meldrift Code brings the canvas idea of Meldrift, a Markdown board app, to source code. In Meldrift, one Markdown file becomes one board. Here, one source file becomes one canvas.

![The Meldrift Code canvas for a React component, next to the VS Code editor](docs/images/meldrift-code-canvas.png)

*The canvas for `BoardMarkdownEditor.tsx` (left) next to the normal VS Code editor (right). The selected `handleInsertSection` card is highlighted in the editor, and the lines show what it uses: the `canEdit` and `onAddSection` props and the `activeBlock` state.*

## Contents

- [Features](#features)
- [Supported languages](#supported-languages)
- [Getting started](#getting-started)
- [The canvas](#the-canvas)
- [Working with the source editor](#working-with-the-source-editor)
- [Moving between files](#moving-between-files)
- [Canvas controls](#canvas-controls)
- [Language details](#language-details)
- [Where your data is stored](#where-your-data-is-stored)
- [Known limitations](#known-limitations)
- [Development](#development)
- [License](#license)

## Features

- **One file, one canvas.** Functions, methods, React state, props, `useEffect` calls, constants and types become cards. Classes, React components and custom hooks become frames that hold their cards.
- **Relations drawn from the code.** Lines show calls, reads, writes, type uses, imports, exports and `useEffect` triggers. They are worked out from the syntax tree, so they update as you type and do not wait for a language server.
- **Import, Internal and Export regions.**
  - Import (left): what the file brings in.
  - Internal (center): what the file defines.
  - Export (right): what it exposes and which files use it.
- **Two-way sync with the editor.** Selecting a card highlights its code in the editor, and moving the editor cursor selects the card.
- **Navigation across files.** Open the file behind an import, or a file that imports this one, as its own canvas. The matching card is selected for you.
- **Everything else stays VS Code.** Editing, saving, undo, search, Go to Definition, Find References, rename, IntelliSense, formatters and other extensions all work as usual in the editor.
- **Card positions are remembered.** Move cards wherever you like. Their positions are saved per file in VS Code's workspace storage, and your source files are never changed by the canvas.

## Supported languages

| Language | File extensions | Parser | Status |
| --- | --- | --- | --- |
| TypeScript, JavaScript (including React) | `.ts` `.tsx` `.mts` `.cts` `.js` `.jsx` `.mjs` `.cjs` | TypeScript compiler API (syntax only, no type checking) | Beta |
| Java | `.java` | [tree-sitter](https://tree-sitter.github.io/) (WebAssembly) | Preview |
| C# | `.cs` | tree-sitter (WebAssembly) | Preview |
| Python | `.py` | tree-sitter (WebAssembly) | Preview |

All parsers run inside the extension. No language server, compiler or runtime for the target language needs to be installed.

The whole extension is in beta. Languages marked **Preview** were added later and are less tested than TypeScript and JavaScript.

The Java, C# and Python adapters were tested on real code: the JDK `java.base` module, the Python 3.13 standard library, and the C# projects MediatR and eShop. They are new, so please report anything that looks wrong.

## Getting started

### Requirements

- Visual Studio Code 1.100 or later

### Install

Meldrift Code is not on the Visual Studio Marketplace yet. Build a VSIX package from the source and install it.

#### 1. Build the VSIX package

You need [Git](https://git-scm.com/) and [Node.js](https://nodejs.org/) with npm.

```sh
git clone https://github.com/Kim-kyuho/Meldrift-code.git
cd Meldrift-code
npm install
npm run build
npx @vscode/vsce package --no-dependencies
```

This creates `meldrift-code-1.0.0.vsix` in the project folder.

#### 2. Install the package

Choose one of these:

- **From VS Code:** open the Extensions view (`Cmd+Shift+X` on macOS, `Ctrl+Shift+X` on Windows and Linux). Click the `…` menu at the top of the view, choose **Install from VSIX…**, and select `meldrift-code-1.0.0.vsix`.
- **From a terminal:**

  ```sh
  code --install-extension meldrift-code-1.0.0.vsix
  ```

  On macOS, if the `code` command is not found, run **Shell Command: Install 'code' command in PATH** from the Command Palette first.

Reload VS Code if it asks you to. **Meldrift Code** then appears in the Extensions view.

#### Update or uninstall

- **To update:** pull the latest source, build a new VSIX, and install it the same way. It replaces the installed version.
- **To uninstall:** find **Meldrift Code** in the Extensions view and choose **Uninstall**, or run:

  ```sh
  code --uninstall-extension meldrift.meldrift-code
  ```

  Saved card positions stay in VS Code's workspace storage and are not used by anything else.

### Open a canvas

Meldrift Code never replaces the normal text editor. Open a canvas in any of these ways:

- Right-click a supported file in the Explorer and choose **Open With… > Meldrift Code**.
- Run **Meldrift Code: Open Canvas** from the Command Palette while a supported file is active.
- Click the **Open Canvas** button in the editor title bar of a supported file.

The canvas opens in its own tab. The same file opens in the normal text editor in the editor group beside it. Adjust the two side by side with VS Code's normal editor group splitting.

## The canvas

### Regions

| Region | Color | Holds |
| --- | --- | --- |
| Import | Gray | One card per import statement (or `using` / `import` in other languages) |
| Internal | Sky blue | Everything defined in this file: frames and their cards, top-level functions, constants and types |
| Export | Green | One card per exported name, plus one card per file that imports this file |

Region size is calculated from the cards inside it. Drag a region's header to move all of its cards at once. Each header shows the region name and the number of cards.

### Cards

Each card shows a kind badge (such as `function`, `useState`, `method`, `prop`, `const`, `type` or `import`) and a name. A name is never cut in the middle, and a card grows wider to fit a long name.

Long comma-separated lists are shortened at a comma and end with `…`. For example, `{ boardList, … }`. This applies to:

- names destructured from a custom hook
- a `useEffect` dependency list
- the parameter types of an overloaded Java or C# method

Rest the mouse on the card to see the whole list in a tooltip below it, broken into lines at the commas.

Rest the mouse on a card for a moment to see a tooltip with more detail. Depending on the card, it shows:

- for an import card: the module it comes from, the imported names, or "Source not found"
- for an importer card: the names that file uses
- for an export card: the exported name, or "Definition not found"
- for a `useEffect` card: dependencies that have no card
- for a shortened list: every item, wrapped at the commas

| Card | Color | What it represents |
| --- | --- | --- |
| Frame | Border with a title | A class, or a top-level function that contains other cards, such as a React component or custom hook |
| Function | White | A function, method, constructor, getter or setter, function-valued variable, or `useCallback` / `memo` / `forwardRef` wrapper |
| useEffect | Orange | A `useEffect` or `useLayoutEffect` call. The label lists its dependencies, `mount` for `[]`, or `every render` when there is no array |
| State | Sky blue | Hook results (`useState`, `useReducer`, `useRef`, `useMemo`, `useContext`, custom hooks), class fields, top-level `let`, `createContext` |
| Props | Purple | A parameter of a component, hook or other frame. A destructured parameter becomes one card per name |
| Return | Pink | A frame's `return` statement. It lists what is returned: root JSX tags, component tags, functions called while rendering, and returned names |
| Constant | Gray | Any other top-level `const` |
| Entity | Yellow | `type`, `interface`, `enum` and zod schemas |
| Import | White, dashed, ↗ | One imported module |
| Export | Light green | One exported name, pointing at the card that defines it |
| Importer | White, dashed, ↗ | Another file in the workspace that imports this file |

Other details:

- A card that is exported gets an extra green `export` badge.
- A small dot in the top-right corner means the card's code has unsaved changes.
- Cards are never created or deleted on the canvas. Write a function in the editor and its card appears; delete the function and the card goes away. A new card is placed in free space near the card that comes before it in the source, and existing cards stay where they are.

### Relations

| Relation | Meaning |
| --- | --- |
| `call` | A card calls a function card, or passes it on (for example `onClick={handleSave}`) |
| `read` / `write` | A card reads a state, prop or constant card, or writes it through a setter, `dispatch` or an assignment |
| `type` | A card uses an entity in a type position |
| `import` | A card uses a name brought in by an import card, or an importer uses one of this file's exports |
| `trigger` | A name in a `useEffect` dependency array points at the card it refers to. When that value changes, the effect runs |
| `export` | An export card points at the card it exports |

Lines are drawn from the card that uses something to the card being used. Across the regions, this means you can read the flow as importer → export → internal code → import.

By default, only the selected card's relations are drawn. Large files can have hundreds of relations, so drawing them all at once is optional. Use the **All relations** toggle in the toolbar to show every relation. The legend at the bottom left of the canvas shows the line style for each kind of relation.

Relations are found from the syntax alone:

- A name hidden by a local variable or parameter of the same name is not linked.
- A call through an object whose type is unknown, such as `service.save()`, is not linked. Leaving out a relation is preferred to drawing a wrong one.

## Working with the source editor

| On the canvas | What happens |
| --- | --- |
| Click a card | The editor scrolls to the card's code, highlights its lines (also marked in the overview ruler) and places the cursor before its name. Keyboard focus stays on the canvas |
| Double-click a card, or press `Enter` | Same as a click, then keyboard focus moves to the editor |
| Click an export card | The editor goes to the definition it exports |
| Click an empty part of the canvas | The selection and the highlight are cleared |

| In the editor | What happens |
| --- | --- |
| Move the cursor (keyboard, mouse, Go to Definition, …) | After a short delay, the canvas selects the innermost card around the cursor and scrolls to it if it is off screen |
| Type | The canvas updates about 150 ms after you stop |
| Save | Unsaved-change dots disappear |

If you close the editor beside the canvas, clicking a card opens it again.

## Moving between files

| Action | Import card | Importer card |
| --- | --- | --- |
| Click | Highlights the import statement and the cards that use the imported names | Highlights the export cards that file uses. The tooltip lists the names it imports |
| Double-click, `Enter`, or the ↗ button | Opens the imported file as a canvas and selects the card for the imported name | Opens the importing file as a canvas and selects its import card for this file |
| `Alt` + open | Opens the file in the normal text editor instead | Opens the file in the normal text editor instead |

- Files always open in a new tab. If that file's canvas is already open, Meldrift Code switches to it and selects the card.
- Some import cards point at more than one file: a Java wildcard import, a C# `using`, or a C# `partial` class. Opening one of these shows a Quick Pick so you can choose the file.
- Imports that resolve outside the workspace cannot be opened as a canvas. This covers npm packages, the JDK, Maven, Gradle and NuGet dependencies, the Python standard library and `site-packages`.
- Imports that cannot be resolved at all are shown as cards that cannot be opened.

### The import index

To find the files that import the current file, Meldrift Code builds an index of the workspace in the background, one per language. This starts when the first canvas for that language opens.

- While the index is being built, the toolbar shows **Indexing imports**.
- After that, only changed files are read again. When a file is created or deleted, the other files in the same folder are read again too.
- These folders are skipped: `node_modules`, `dist`, `out`, `build`, `coverage`, `.next`, `.git` and `.vscode-test`, plus the per-language folders listed under [Language details](#language-details).
- Up to 20,000 files are indexed per language.

## Canvas controls

| Action | How |
| --- | --- |
| Scroll the canvas | Mouse wheel or trackpad scroll |
| Zoom | Pinch on a trackpad, `Ctrl` + mouse wheel, or the zoom buttons. Zoom ranges from 25% to 200% |
| Move a card | Drag it |
| Move a frame | Drag its title. The cards inside move with it |
| Move a region | Drag its header. All of its cards move with it |
| Show every relation | The **All relations** toggle in the toolbar |
| Put every card back in the default layout | The **Rearrange** button in the toolbar. VS Code asks you to confirm first |

Frames and regions have no saved size. They always wrap the cards inside them, so dragging a card outside a frame makes the frame larger.

**Rearrange** places every card as if the canvas were opened for the first time. It replaces the positions you set by hand in that canvas, including saved positions of cards that no longer exist, and it cannot be undone. Use it when cards overlap or the layout gets messy. The zoom level stays the same, and the canvas scrolls to the selected card, or to the top-left card if nothing is selected.

## Language details

The canvas, the sync with the editor and the saved layout are the same for every language. Each language only decides which code becomes which card and how imports are found.

### TypeScript and JavaScript

- **Frames:** classes always become frames. A top-level function becomes a frame when it contains at least one function, `useEffect` or state card; this covers React components and custom hooks. Otherwise it is a function card.
- **Inside frames:** cards are nested one level deep (frame → card). Callbacks and local functions inside a card belong to that card. Derived `const` values inside a component that are not hook results do not get cards.
- **Overloads:** TypeScript overload signatures are grouped with their implementation.
- **Exports:** every form of export gets a card. `export default memo(Card)` points at `Card`.
- **Import resolution:** uses TypeScript's own module resolution with the nearest `tsconfig.json` or `jsconfig.json`, so path aliases work. Symlinked workspace packages (for example in a monorepo) resolve to their real source files. Editing a `tsconfig` or `jsconfig` file triggers a fresh resolution.

### Java (preview)

| Card | Java |
| --- | --- |
| Frame | A class that is not an entity. A nested class becomes its own frame (`Outer.Inner`) |
| Function | Methods (`method`, `static`, `abstract`) and constructors (`constructor`) |
| State | Fields (`field`, `static field`, `final field`) |
| Constant | `static final` fields |
| Entity | `interface`, `enum`, `record`, `@interface`, classes with only fields, and classes marked `@Entity`, `@Embeddable`, `@MappedSuperclass`, `@Data` or `@Value` |
| Import | One card per `import` statement. Types from the same package, which need no import, get a `same package` card each |
| Export | One card per top-level type (`public` or `package`) |

- **Overloads:** a method's parameter types are part of its identity, so overloaded methods keep separate cards. A card shows the parameter types only when several methods share a name. A call is linked to every method with that name.
- **Import resolution:** a package path maps to a folder path (`com.foo.Bar` → `…/com/foo/Bar.java`). This follows the Maven and Gradle convention that the package matches the folder. When the same path exists in several source roots, the one nearest the current file wins.
- **Skipped folders:** `target` and `.gradle`.

### C# (preview)

| Card | C# |
| --- | --- |
| Frame | A `class` or `struct` that is not an entity |
| Function | Methods, constructors, destructors, operators, indexers, and properties with a body (`property`) |
| State | Fields, auto-properties (`{ get; set; }`) and event fields |
| Constant | `const` and `static readonly` fields |
| Entity | `interface`, `enum`, `record`, `delegate`, classes or structs with only fields and auto-properties, and classes marked `[Table]` |
| Import | One card per `using` directive (plain, alias, `static` or `global`). Types from the same or a parent namespace get a `same namespace` card each |
| Export | One card per top-level type (`public` or `internal`) |

- **Import resolution:** namespaces do not have to match folders in C#. So the index first collects every top-level type declaration in the workspace (`MyApp.Core.User` → file), then resolves each `using` to the files that declare the types this file actually uses.
- **Partial classes:** a `partial` class spread over several files resolves to all of them.
- **Skipped folders:** `bin` and `obj`.

### Python (preview)

| Card | Python |
| --- | --- |
| Frame | A class that is not an entity. Functions do not become frames |
| Function | Top-level `def` and `async def` (`function`), and methods (`method`, `staticmethod`, `classmethod`, `property`, and `constructor` for `__init__`) |
| State | `self.x` assigned in `__init__`, class attributes, and module variables changed through `global` |
| Constant | Other module-level variables |
| Entity | Classes decorated with `@dataclass` or attrs; classes based on `Enum`, `TypedDict`, `NamedTuple`, `BaseModel` or `Protocol`; type aliases (`type X = …`, `X: TypeAlias = …`) and `TypeVar` |
| Import | One card per imported module. `import a, b` gives two cards; `from x import a, b` gives one card for `x` |
| Export | The names in `__all__` if it exists, otherwise every public top-level name |

- **Conditional definitions:** imports and definitions inside module-level `if` and `try` blocks count as top-level, so a `try: from fast import parse` / `except ImportError: def parse(…)` fallback is shown.
- **Overloads:** `@overload` stubs are grouped with their implementation.
- **Relative imports** (`.utils`, `..core`) are resolved from the file's folder.
- **Absolute imports** (`app.core.db`) are looked up first from the root of the file's top-level package, as `app/core/db.py` and then `app/core/db/__init__.py`. If that fails, they are matched against workspace files ending in that path.
- **`from x import a`:** also checks whether `a` is a submodule (`x/a.py`).
- **Dynamic code:** because Python is dynamic, a call through an object of unknown type is not linked. Names created at run time cannot be traced to a card: `globals()` updates, names received through `from x import *`, and module-level `__getattr__`.
- **Skipped folders:** `.venv`, `venv`, `.tox`, `__pycache__` and `site-packages`.

## Where your data is stored

- **Source files** are never modified by the canvas. All code changes happen in the VS Code editor.
- **Card positions and the canvas viewport** are saved in VS Code's workspace storage (`workspaceState`), keyed by the file's path relative to the workspace. Nothing is written to your repository, and layouts are not shared with your team.
- **Positions of cards that no longer exist** are kept, up to 300 per file. If you switch branches and come back, cards return to where you left them.
- **Network:** Meldrift Code makes no network requests. Parsing, indexing and rendering all happen locally.

## Known limitations

- **Missing features:** rectangle selection to move several cards at once, collapsing frames, and collapsing regions.
- **External packages:** `Alt` + open goes to the resolved file, not to the definition of the imported name inside it.
- **Syntax only:** relations come from syntax, not from type information. Calls through objects of unknown type are not linked, and in C# an expression like `Status = Status.Active` cannot tell a type from a property of the same name.
- **C#:** `global using` directives in other files and SDK implicit usings (`ImplicitUsings`) are not followed yet. Types reached only through them do not get import cards or relations.
- **Java:** source files that do not follow the package-equals-folder convention, and second top-level types in one file, are not found by import resolution.
- **Long single names:** a single name is never shortened, so a card with a very long name and no commas can be wide.
- **Card sizes can change between versions:** saved layouts are not rearranged automatically, so after an update neighboring cards may overlap. Use **Rearrange** to fix the layout.
- **Not tested inside VS Code yet:** the Java, C# and Python support has been tested on sample and real-world code outside VS Code, but not yet in daily use inside VS Code.

## Development

### Setup

```sh
npm install
npm run build
```

Open the folder in VS Code and press `F5` to start the **Run Meldrift Code** launch configuration. It builds the extension and opens an Extension Development Host window.

### Scripts

| Script | What it does |
| --- | --- |
| `npm run build` | Bundles the extension host and the webview with esbuild, copies the tree-sitter WebAssembly files to `dist/grammars/`, and builds the Tailwind CSS |
| `npm run watch` | Rebuilds the JavaScript and CSS on every change |
| `npm run typecheck` | Type-checks the extension and the webview |
| `npm test` | Runs the unit tests with Vitest |

### Packaging

```sh
npm run build
npx @vscode/vsce package --no-dependencies
```

Everything the extension needs is bundled into `dist/`, including the four WebAssembly files (the tree-sitter runtime and the Java, C# and Python grammars). `node_modules` does not need to be packaged. The C# grammar alone is about 7 MB, so the VSIX is larger than a typical extension.

### Project structure

```text
src/
├─ extension/                  Extension host (Node)
│  ├─ extension.ts             Activation, command and custom editor registration
│  ├─ CodeCanvasEditorProvider.ts   Open canvases, navigation between files
│  ├─ CodeCanvasSession.ts     One document ↔ one webview: parsing, messages, selection
│  ├─ editor/SourceEditor.ts   The editor beside the canvas: reveal, highlight, cursor tracking
│  ├─ languages/               One adapter per language
│  │  ├─ language-adapter.ts   The LanguageAdapter interface and adapter lookup
│  │  ├─ typescript/           TypeScript and JavaScript
│  │  ├─ tree-sitter/          Shared tree-sitter runtime, syntax helpers and relation engine
│  │  ├─ java/  csharp/  python/
│  ├─ links/ImportIndex.ts     Workspace import index (and C# type declaration index)
│  └─ layout/LayoutStore.ts    Saved card positions
├─ shared/                     Code shared by the host and the webview
│  ├─ code-objects.ts          Card and relation types, key rules
│  ├─ canvas-layout.ts         Card sizes, regions, first layout, placement of new cards
│  └─ protocol.ts              Messages between the host and the webview
└─ webview/                    The canvas UI (React 19, Tailwind CSS 4)
tests/                         Vitest unit tests and small example projects
docs/                          Design document (Korean)
```

Each language adapter has the same parts: `-source.ts` (parsing), `-objects.ts` (cards), `-relations.ts` (relations inside the file), `-imports.ts` (import resolution), `-exports.ts` and `-adapter.ts`. To support another language, add one adapter. The canvas, the editor sync and the layout storage do not depend on the language.

The full design, including the reasoning behind each rule and the measurements behind it, is in [docs/meldrift-code-basic-design.md](docs/meldrift-code-basic-design.md) (in Korean).

## License

Meldrift Code is released under the [MIT License](LICENSE).
