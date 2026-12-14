# FreeCVMaker

A free, private CV builder that runs entirely in your browser. Edit your CV in a form on the left and see a live A4 preview on the right. Export a clean PDF with selectable text and no watermark.

No accounts, no server, no build step: just static HTML, CSS and JavaScript.

## Features

- **Landing page** with a short tour of the features; **Get started** opens My CVs.
- **My CVs page.** Keep up to 10 CVs, for example one per application. Each card shows a live thumbnail of the first page. You can rename, duplicate, download a backup copy of, or delete a CV, start a new one from a blank template, or import an existing CV as a new one.
- **Structured editor.** Personal details plus any number of sections: research interests, education, projects, internships, skills, extracurriculars, certifications, or your own custom sections.
- **Fields that fit each section.** Each section has a type (Education, Work experience, Projects, Activities, Skills, Languages, Certifications, Awards, Publications, References or Custom) that decides which fields its entries have. For example, a language has a level instead of dates, and a certificate has a single date.
- **Calendar date pickers** with a "Present" checkbox for things that are still ongoing. Dates appear on the CV as "Nov 2021".
- **One box per bullet point.** Click "Add bullet point" for another, press Enter to start a new one, and drag to reorder. Pasting several lines makes one bullet per line. You can use `**bold**`, `*italic*` and `[links](https://…)` in text.
- **Drag to reorder** both sections and entries with the ⠿ handle. Keyboard users can focus a handle and press ↑ / ↓.
- **Click to edit:** click any part of the preview (your name, a heading, a date, a single bullet) and the editor opens that section, scrolls to the matching field and selects it.
- **Live A4 preview** with real page breaks. Headings never end up alone at the bottom of a page, and an entry's title stays with its first bullet.
- **Two layouts:**
  - *Two-column*: section titles and dates in a left column, content on the right.
  - *Academic*: a plain single column with ruled section headings and dates on the right.
- **Style controls:** font (Times New Roman plus 12 Google Fonts), subtitle style (bold, regular, italic, or the layout's default), font size, line spacing, accent colour and page margins.
- **Hide a section** from the CV without deleting it (eye icon).
- **One-line entries**: skills and languages always show as "**Title:** subtitle" on one line; certifications, awards and custom sections can too.
- **PDF export** through the browser's print dialog on computers, or as a ready-made file on phones and tablets. The text stays real text, so it is selectable and searchable and ATS-friendly, with no watermark or page headers.
- **Autosave** of every CV to your browser's `localStorage`, plus **undo/redo** (buttons, or Ctrl+Z / Ctrl+Y outside text fields).
- **Import an existing CV** from a PDF or Word document (.docx). The text is read in your browser and sorted into sections, entries, dates and bullet points as a best guess, which you then check. The file is never uploaded; the PDF reader ([pdf.js](https://mozilla.github.io/pdf.js/)) is loaded from a CDN the first time you import a PDF. Older `.doc` files and scanned PDFs (images of text) can't be read.
- **Backup copies**: download a CV as a file (JSON) and import it again later, on another device or browser. Backups restore exactly.
- Works on phones and tablets too, with Edit and Preview tabs.

## Getting started

The app uses ES modules, so browsers won't run it from a `file://` URL. Serve the folder with the included development server:

```bash
python serve.py
```

Then open <http://localhost:8080>. `serve.py` is the same as `python -m http.server`, except that it tells the browser not to cache files, so edits to the code show up on a normal reload. With a plain static server, the browser may keep using old CSS or JavaScript until you hard-reload (Ctrl+Shift+R).

## Exporting a PDF

On a phone or tablet, tap the download button, then **Save PDF** or **Share**. The app makes the file itself, because many phone browsers can't print to PDF. If nothing is saved, the site is probably open inside another app (such as WhatsApp or Instagram); open it in Chrome or Safari instead.

On a computer:

1. Click **Download PDF**.
2. In the print dialog, set **Destination** to **Save as PDF**. Don't use **Microsoft Print to PDF**: it converts the text into drawn shapes, so the PDF has no selectable text (application tracking systems can't read it) and thin strokes like hyphens and dashes come out looking bold.
3. Use **A4** paper and turn off **Headers and footers**. The pages have zero margins, so there is no room for headers anyway.

Chrome and Edge give the most accurate output. The suggested file name is "*Your Name* CV.pdf".

## Deploying to GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**, choose **Deploy from a branch**, and select `main` / `(root)`.
3. Your builder will be live at `https://<username>.github.io/<repository>/`.

Every visitor's data stays in their own browser. Nothing is uploaded.

## Using your own content

The CV shown on first load is a sample for a fictional person, Jane Doe, from [`js/defaultCv.js`](js/defaultCv.js). To make the app start with different content:

- edit that file directly, or
- build your CV in the app, use **File → Download backup copy**, and paste the result into `defaultCv.js`.

The first time the app opens, that CV becomes "My CV" on the My CVs page. In the editor, **File → Reset to default CV** reloads that content into the open CV, and **File → Start a blank CV** clears it to an empty template. **New CV** on the My CVs page always starts blank.

> **Privacy note:** if you put your own CV in `defaultCv.js` and the repository is public, your email address and phone number are public too.

## Data format

Each CV is stored, and exported, as plain JSON:

```json
{
  "version": 1,
  "personal": { "name": "", "headline": "", "email": "", "phone": "", "location": "", "country": "", "linkedin": "", "website": "" },
  "sections": [
    { "id": "…", "title": "Research Interests", "kind": "text", "type": "text", "hidden": false, "compact": false, "content": "…", "entries": [] },
    {
      "id": "…", "title": "Projects", "kind": "entries", "type": "projects", "hidden": false, "compact": false, "content": "",
      "entries": [
        { "id": "…", "title": "…", "subtitle": "…", "start": "2026-05", "end": "present", "bullets": ["…", "…"] }
      ]
    }
  ],
  "style": { "layout": "two-column", "font": "Lato", "fontSize": 10, "lineHeight": 1.3, "margin": 14, "accent": "#1e3a5f" }
}
```

Dates are `YYYY-MM`, `present`, or free text (kept as typed). Imported files are validated: missing fields are filled in, unknown fields are dropped, out-of-range style values are clamped, older files get a section type guessed from the section title, and dates such as "Nov 2021" are converted to `2021-11`.

## Project structure

```
index.html            App shell: top bar, editor pane, preview pane, style toolbar
serve.py              Local development server with caching turned off
css/
  app.css             Editor and app UI styles
  cv.css              CV page styles, both layouts, and print rules
  landing.css         Landing page styles and animations
js/
  main.js             Entry point: routing (#/ and #/cv/<id>), wiring and file actions
  library.js          The saved CVs (up to 10) in localStorage
  dashboard.js        The My CVs page
  store.js            The open CV's state and undo/redo history
  model.js            Data shape, defaults, section presets, import validation
  sectionTypes.js     Section types and the fields each one shows
  dates.js            Date storage, parsing and formatting
  defaultCv.js        Sample CV (Jane Doe) loaded on first visit
  editor.js           Form rendering and editing interactions
  dnd.js              Pointer- and keyboard-based reordering
  preview.js          CV → blocks → measured, paginated A4 pages
  styleControls.js    Layout, font, size, spacing, margin and accent controls
  fonts.js            Font catalogue and on-demand Google Fonts loading
  io.js               Backup copies (JSON), PDF printing and the phone download sheet
  pdf.js              Makes the PDF file on phones and tablets (pdf-lib, loaded from a CDN)
  landing.js          Landing page scroll animations
  importers.js        Reading PDF, Word (.docx) and backup files
  cvParser.js         Sorting imported text into sections and entries
  icons.js            Inline SVG icons
  utils.js            Shared helpers (escaping, mini-markup, downloads)
```

### How pagination works

The preview breaks the CV into small blocks: the header, each section heading, each entry heading and each bullet. It renders them once in a hidden, full-width A4 page to measure their heights, then fills fixed-size 210 × 297 mm pages greedily. Blocks marked "keep with next" (headings, and entry titles that have bullets) move to the next page together with what follows them. The print stylesheet prints those same page elements edge to edge, so the PDF matches the preview.

## Browser support

Recent Chrome, Edge, Firefox and Safari. The preview uses CSS `zoom` and `color-mix()`, which need Firefox 126+ or Safari 16.2+.

## Contributing

Improvements are always welcome! If you spot a bug or have an idea, please [open an issue](../../issues). If you'd like to fix something yourself, fork the repository, make your change and open a pull request. For bigger changes, it helps to open an issue first so we can talk it through.

## License

[MIT](LICENSE): you're free to use, copy and change this project, including commercially, as long as you keep the copyright notice.
