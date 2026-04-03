# CurrencyPro — Project Overview

## What It Is
A Flask web app for converting currencies, viewing exchange rates, and tracking conversion history. No external API — rates are hardcoded in `app.py`.

---

## Stack
| Layer      | Tech                                      |
|------------|-------------------------------------------|
| Backend    | Python / Flask                            |
| Database   | SQLite via Flask-SQLAlchemy               |
| Frontend   | Jinja2 templates, vanilla JS, custom CSS  |
| Fonts/Icons| Google Fonts (Syne, Plus Jakarta Sans), Font Awesome 6 |

---

## Project Structure

```
app.py                        # Flask app: routes, DB model, exchange rates
requirements.txt              # Flask, Flask-SQLAlchemy, python-dotenv
instance/currency_history.db  # SQLite database (auto-created)

templates/
  base.html       # Shared layout: navbar, footer, toast container
  index.html      # Converter page (extends base)
  history.html    # Conversion history page (extends base)
  rates.html      # Exchange rates page (extends base)

static/
  css/style.css   # All styles: light/dark theme, responsive layout
  js/main.js      # Shared utils: theme toggle, mobile nav, toasts, debounce
  js/converter.js # Converter form logic, quick conversions, currency cards
  js/history.js   # History table: search, delete, stats animation
  js/rates.js     # Rates grid: edit, search, reset, export/import
```

---

## Pages & Routes

| URL        | Route function | Template        | Description                        |
|------------|---------------|-----------------|-------------------------------------|
| `/`        | `index()`     | `index.html`    | Main converter with quick pairs     |
| `/history` | `history()`   | `history.html`  | Table of past conversions           |
| `/rates`   | `rates()`     | `rates.html`    | View/edit all exchange rates        |

---

## API Endpoints

| Method | Endpoint                  | Description                              |
|--------|---------------------------|------------------------------------------|
| POST   | `/api/convert`            | Convert amount, save to DB, return result|
| GET    | `/api/history`            | Return last 50 conversions as JSON       |
| DELETE | `/api/history/<id>`       | Delete a single conversion record        |
| GET    | `/api/rates`              | Return all rates as JSON                 |
| GET    | `/api/currencies`         | Return currency metadata (name/flag/symbol)|

---

## Database

Single table: `ConversionHistory`

| Column            | Type    |
|-------------------|---------|
| id                | Integer (PK) |
| from_currency     | String(3)    |
| to_currency       | String(3)    |
| amount            | Float        |
| converted_amount  | Float        |
| exchange_rate     | Float        |
| timestamp         | DateTime     |

---

## Exchange Rates
32 currencies hardcoded in `DEFAULT_EXCHANGE_RATES` (all relative to USD = 1.0).  
Conversion formula: `converted = amount * (to_rate / from_rate)`

---

## Frontend Features
- Dark/light theme toggle (persisted in `localStorage`)
- Debounced auto-convert while typing
- Swap currencies button
- Save conversion to `localStorage` / Share via Web Share API
- Quick conversion pairs grid (8 popular pairs)
- Popular currency cards (click to set as target)
- Toast notifications (success / error / warning / info)
- Custom confirm dialog
- History: search, delete single/all, animated stats counters
- Rates: inline edit, search, reset to default, export/import JSON

---

## How to Run

```bash
pip install -r requirements.txt
python app.py
# → http://127.0.0.1:5000
```

The DB is created automatically on first run via `db.create_all()`.

---

## Known Limitations
- Rates are static (no live API integration)
- No authentication
- Pagination on history page is rendered but not fully implemented (always shows page 1)
- Rate edits on the Rates page are saved to `localStorage` only — they don't affect actual conversions (which always use the hardcoded rates in `app.py`)
