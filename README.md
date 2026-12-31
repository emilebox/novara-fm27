# Novara FM27 career dashboard

A personal dashboard for a Football Manager 27 save. Unofficial: not connected with Novara FC, Sports Interactive or SEGA.

- `index.html` is the dashboard. It needs no build step or sign-in; GitHub Pages serves this folder as it is.
- `data/` holds one CSV file per dataset. A nightly job replaces the ones that changed.
- `widget.json` is a small summary for the home screen widget. `python3 tools/update.py` checks the data and rewrites it.
- Links open pages directly, such as `#match-2032-01-11` or `#season-2031-32`.
- Dates in the data are in-game dates.

To look at it locally: `python3 -m http.server`, then open `http://localhost:8000`.

Uses [D3](https://d3js.org) (ISC licence) and the Barlow and DM Sans fonts (SIL Open Font License).
