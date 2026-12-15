# Phase 3 gate — Manual checklist (T3.9)

Use this file together with the automated round-trip suite (`pnpm gate:3` or `./scripts/gate-3.sh`). Pedro records manual outcomes in **Results** below.

**Automated scope (no web build):** every `fixtures/**/*.html` under vaults (backlinks, problems, malicious), showcase, and claude, plus a one-shot import of `fixtures/markdown` (gate 1). Pipeline per note: `normalize` → visual save → `normalize` (code save) → second `normalize` (idempotent bytes). Failures include corpus, path, stage, and a semantic diff.

---

## English — What to verify

### Before you start

- [ ] Node **≥ 22.18**, `pnpm install`, `pnpm build:web`.
- [ ] Run `./scripts/gate-3.sh` (or `pnpm gate:3`). **Expected:** all automated fixture round-trips pass.
- [ ] Start a demo vault, e.g. `pnpm demo` or copy `fixtures/showcase` + `gaveta serve` with a token URL (`?token=` on first load).

### Visual editor (T3.3, T3.4)

- [ ] Open a **doc** note, edit title/body, save. **Expected:** changes persist; reload shows the same content.
- [ ] Open a **todo** note, toggle tasks and edit text, save.
- [ ] Open **slides**, edit slide headings/body, save.

### Code mode (T3.5, T3.14–T3.17)

- [ ] Switch to code mode on a doc note, edit HTML, save (`Mod+S`). **Expected:** valid HTML is accepted; invalid markup shows an error without corrupting the file.
- [ ] Emmet / HTML completion still works for allowed tags.
- [ ] **Diagnostics (T3.16):** `W_*` warnings show in the gutter; hover and F8 / Shift+F8 navigate problems; status bar shows counts.

### Command palette & Format document (T3.18)

- [ ] Open the command palette (`Ctrl+K` / `Cmd+K`); run **Format document** on a messy note. **Expected:** canonical Gaveta HTML without unsafe content.

### Wikilink autocomplete (T3.6)

- [ ] In visual mode, type `[[` and pick an existing note from suggestions. **Expected:** inserted link uses `data-g-to` (resolved) or pending ghost as designed.
- [ ] Repeat in code mode on an anchor or plain `[[query` text.

### External change & merge view (T3.7)

- [ ] Edit a note in the app; change the same file on disk; **Expected:** banner + merge view; merge or reload resolves without silent data loss.

### Open in VS Code (T3.19)

- [ ] From code mode, **Open in VS Code** opens `vscode://file/…` for the note path (no vault path leaked in the shell).

### PDF export (slides) (T4.5)

- [ ] Open a **slides** note in the render view; **Export PDF** triggers print layout (no network fetch).

### CRUD from the app (T3.8, T3.11, T3.12)

- [ ] **Rename / move / delete** a note from the note menu; backlink dialog appears when needed.
- [ ] **New note** (`Ctrl+Alt+N` / `Meta+Alt+N`): choose type, folder, tags, title; save. From a ghost/pending link, title is prefilled.
- [ ] **Folders:** create, rename, or delete a folder from the explorer; links rewrite as in the CLI.
- [ ] **Tags & aliases:** edit from the note metadata panel; save persists to the file.

### Import & export Markdown (T3.10)

- [ ] **Import:** drag a `.md` file or folder (or use Import); preview matches dry-run; confirm imports into the vault.
- [ ] **Export:** export a note or folder to Markdown; downloaded archive matches CLI export for the same scope.

### Theme & shell (T3.20, T3.21, T3.22)

- [ ] **Theme:** switch light / dark / system in the top bar; render iframe follows the same preference (`gaveta:theme`).
- [ ] **Explorer status:** filter notes by lifecycle status chip (draft / published / archived).
- [ ] **Section deep link:** open a note with a `#section-id` hash; render scrolls to the section; **Copy Gaveta link** includes the section when applicable.

### App / CLI parity (T3.13)

- [ ] Create/rename/move/delete a note via CLI and confirm the web app reflects it (live reload or refresh).
- [ ] Perform the same operations in the web UI and confirm `gaveta notes` / index stay consistent.

### Locales (en / es)

- [ ] Switch UI to **English**; spot-check shell, editor, and errors.
- [ ] Switch to **Spanish**; repeat. **Expected:** matching keys, stable error codes (`E_*` / `W_*` untranslated).

### Results (Pedro)

| Area | Pass? | Notes |
| --- | --- | --- |
| Visual editor | | |
| Code mode / diagnostics | | |
| Palette / Format | | |
| Wikilink autocomplete | | |
| External change / merge | | |
| Open in VS Code | | |
| PDF export | | |
| CRUD / new note / folders / meta | | |
| Import / export Markdown | | |
| Theme / explorer / section links | | |
| App / CLI parity | | |
| en / es | | |

---

## Español — Qué comprobar

### Antes de empezar

- [ ] Node **≥ 22.18**, `pnpm install`, `pnpm build:web`.
- [ ] Ejecutar `./scripts/gate-3.sh` (o `pnpm gate:3`). **Resultado esperado:** pasan todas las idas y vueltas automáticas sobre `fixtures/` y el corpus gate-1.
- [ ] Arrancar un vault de prueba, p. ej. `pnpm demo` o copiar `fixtures/showcase` + `gaveta serve` con URL y `?token=` en la primera carga.

### Editor visual (T3.3, T3.4)

- [ ] Abrir una nota **doc**, editar título/cuerpo, guardar. **Resultado esperado:** persiste al recargar.
- [ ] Abrir una nota **todo**, marcar tareas y editar texto, guardar.
- [ ] Abrir **slides**, editar diapositivas, guardar.

### Modo código (T3.5, T3.14–T3.17)

- [ ] Pasar a modo código, editar HTML, guardar (`Mod+S`). **Resultado esperado:** HTML válido se guarda; inválido muestra error sin romper el archivo.
- [ ] Emmet / autocompletado HTML en elementos permitidos.
- [ ] **Diagnósticos (T3.16):** avisos `W_*` en el margen; hover y F8 / Mayús+F8; barra de estado con recuentos.

### Paleta y Formatear documento (T3.18)

- [ ] Abrir la paleta (`Ctrl+K` / `Cmd+K`); **Formatear documento** en una nota desordenada. **Resultado esperado:** HTML canónico sin contenido inseguro.

### Autocompletado de wikienlaces (T3.6)

- [ ] En modo visual, escribir `[[` y elegir una nota. **Resultado esperado:** enlace con `data-g-to` o fantasma pendiente según corresponda.
- [ ] Repetir en modo código.

### Cambio externo y vista de fusión (T3.7)

- [ ] Editar en la app; cambiar el mismo archivo en disco. **Resultado esperado:** aviso + vista de fusión; fusionar o recargar sin pérdida silenciosa.

### Abrir en VS Code (T3.19)

- [ ] Desde modo código, **Abrir en VS Code** abre `vscode://file/…` sin exponer rutas del vault en la shell.

### Exportar PDF (presentaciones) (T4.5)

- [ ] Nota **slides** en vista render; **Exportar PDF** usa impresión del navegador (sin red).

### CRUD en la app (T3.8, T3.11, T3.12)

- [ ] **Renombrar / mover / borrar** desde el menú de nota; diálogo de backlinks cuando toque.
- [ ] **Nueva nota** (`Ctrl+Alt+N` / `Meta+Alt+N`): tipo, carpeta, tags, título. Desde fantasma/enlace pendiente, título precargado.
- [ ] **Carpetas:** crear, renombrar o borrar en el explorador; reescritura de enlaces como en la CLI.
- [ ] **Tags y alias:** panel de metadatos; guardar persiste en el archivo.

### Importar y exportar Markdown (T3.10)

- [ ] **Importar:** arrastrar `.md` o carpeta (o menú Importar); vista previa tipo dry-run; confirmar.
- [ ] **Exportar:** nota o carpeta a Markdown; archivo coherente con `gaveta export` en el mismo ámbito.

### Tema y shell (T3.20, T3.21, T3.22)

- [ ] **Tema:** claro / oscuro / sistema en la barra superior; el iframe de render sigue `gaveta:theme`.
- [ ] **Estado en explorador:** filtrar por chip de ciclo de vida (borrador / publicado / archivado).
- [ ] **Enlace a sección:** URL con `#id-seccion`; scroll en render; **Copiar enlace Gaveta** con sección si aplica.

### Paridad app / CLI (T3.13)

- [ ] Crear/renombrar/mover/borrar por CLI y comprobar la web.
- [ ] Mismas operaciones en la web y comprobar CLI / índice.

### Idiomas (en / es)

- [ ] Interfaz en **inglés**; revisar shell, editor y errores.
- [ ] Interfaz en **español**; mismas comprobaciones. **Resultado esperado:** códigos `E_*` / `W_*` sin traducir.

### Resultados (Pedro)

| Área | ¿OK? | Notas |
| --- | --- | --- |
| Editor visual | | |
| Modo código / diagnósticos | | |
| Paleta / Formatear | | |
| Autocompletado wikienlaces | | |
| Cambio externo / fusión | | |
| Abrir en VS Code | | |
| Exportar PDF | | |
| CRUD / nueva nota / carpetas / meta | | |
| Importar / exportar Markdown | | |
| Tema / explorador / enlaces a sección | | |
| Paridad app / CLI | | |
| en / es | | |