# Artistry Site Plan

Measured, branded site plans for **Artistry Pavers LLC**. Open a property survey (PDF or photo), set the scale on a known line, draw the new work (driveways, patios, pool decks, walkways), and export a clean PDF at the survey's original size.

Live app: https://artistry-suite.github.io/artistry-site-plan/

Part of the Artistry Suite (Templates, Estimates, Site Plan). Works on phone and desktop, installs to the home screen, and works offline after the first visit.

## What it does
- **Setup:** pick a client from the shared client list (or type one in), choose the action, job type, existing and new material. The callout sentence writes itself and can be edited.
- **Survey:** import a PDF (choose the page) or an image.
- **Scale:** tap both ends of a known line and type its length (`100`, `100'`, `100' 6"`), or use a printed scale like 1" = 20'. A check step lets you measure a second line to confirm. Drawing tools stay locked until the scale is set.
- **Draw:** lines, shapes, curved sides (3-point arcs), cutouts, snapping, angle lock (Shift or the toggle), drag points, tap a diamond to add a point.
- **Labels:** side lengths (ft-in or decimal), totals of chosen sides (Total tool), setbacks, callouts with leaders, a north arrow, a summary box (areas with cutouts removed, true arc lengths) and the Artistry Pavers badge. Everything can be dragged. **v1.1:** callout boxes have side grips (and a slider) to set their width so the text wraps like a paragraph, plus text size, text color and box style (the last look is reused for new callouts); a setback's length label can be dragged anywhere and a thin leader line ties it back to the middle of the setback arrows (Reset puts it back). **v1.2:** a setback stays pinned to the exact point you tap and its far end swings freely (drag the orange end later to re-aim; the length is the straight line), the setback label can be rotated and styled like a callout, and the tools sit in three cards: Drawing, Options and Stamps.
- **Save & export:** saves editable plans to folders on this device (IndexedDB). Exports a flattened PDF named `Artistry Pavers Site Plan - {Client} - {Street}.pdf` (or a JPG).

Measurements are approximate. This is not a survey.

## Files
- `index.html`, `style.css`, `app.js`: screens, setup, folders, settings, client list.
- `editor.js`: the plan editor (canvas, tools, gestures, undo/redo).
- `scene.js`: builds every label and shape once, used by both the screen and the PDF so they match.
- `geom.js`: geometry (areas, arcs, snapping math, ft-in formatting).
- `exporter.js`: PDF/JPG export with pdf-lib, file names.
- `store.js`: on-device storage.
- `vendor/`: pdf-lib, fontkit, pdf.js (no CDNs at runtime). `assets/fonts/`: Liberation Sans (SIL OFL, see LICENSE.txt).
- `sw.js`: offline cache. Bump `CACHE` on every release.

The client list connection (Apps Script URL and key) is shared with the other Artistry apps on the same device and is never stored in this repository.
