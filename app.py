"""
CurrencyPro - Flask Currency Converter
Real-time rates via exchangerate-api.com
"""

import os
import time
import requests
from datetime import datetime

from flask import Flask, render_template, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.exc import SQLAlchemyError

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# ==================== APP SETUP ====================

app = Flask(__name__)

basedir = os.path.abspath(os.path.dirname(__file__))
app.config["SQLALCHEMY_DATABASE_URI"] = (
    f"sqlite:///{os.path.join(basedir, 'instance', 'currency_history.db')}"
)
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-secret-change-in-production")

db = SQLAlchemy(app)

# ==================== DATABASE MODEL ====================

class ConversionHistory(db.Model):
    """Store currency conversion history."""

    id = db.Column(db.Integer, primary_key=True)
    from_currency = db.Column(db.String(3), nullable=False)
    to_currency = db.Column(db.String(3), nullable=False)
    amount = db.Column(db.Float, nullable=False)
    converted_amount = db.Column(db.Float, nullable=False)
    exchange_rate = db.Column(db.Float, nullable=False)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

    def __init__(self, from_currency, to_currency, amount, converted_amount, exchange_rate):
        self.from_currency = from_currency
        self.to_currency = to_currency
        self.amount = amount
        self.converted_amount = converted_amount
        self.exchange_rate = exchange_rate

    def to_dict(self):
        return {
            "id": self.id,
            "from_currency": self.from_currency,
            "to_currency": self.to_currency,
            "amount": self.amount,
            "converted_amount": self.converted_amount,
            "exchange_rate": self.exchange_rate,
            "timestamp": self.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
        }

# ==================== EXCHANGE RATES ====================

RATE_CACHE_TTL = 600  # 10 minutes

_rate_cache: dict = {"rates": {}, "fetched_at": 0.0, "source": "fallback", "last_updated": ""}

CURRENCY_META = {
    "USD": {"name": "United States Dollar", "symbol": "$",   "flag": "🇺🇸", "cc": "us"},
    "EUR": {"name": "Euro",                  "symbol": "€",   "flag": "🇪🇺", "cc": "eu"},
    "GBP": {"name": "British Pound",         "symbol": "£",   "flag": "🇬🇧", "cc": "gb"},
    "JPY": {"name": "Japanese Yen",          "symbol": "¥",   "flag": "🇯🇵", "cc": "jp"},
    "INR": {"name": "Indian Rupee",          "symbol": "₹",   "flag": "🇮🇳", "cc": "in"},
    "AUD": {"name": "Australian Dollar",     "symbol": "A$",  "flag": "🇦🇺", "cc": "au"},
    "CAD": {"name": "Canadian Dollar",       "symbol": "C$",  "flag": "🇨🇦", "cc": "ca"},
    "CHF": {"name": "Swiss Franc",           "symbol": "Fr",  "flag": "🇨🇭", "cc": "ch"},
    "CNY": {"name": "Chinese Yuan",          "symbol": "¥",   "flag": "🇨🇳", "cc": "cn"},
    "HKD": {"name": "Hong Kong Dollar",      "symbol": "HK$", "flag": "🇭🇰", "cc": "hk"},
    "SGD": {"name": "Singapore Dollar",      "symbol": "S$",  "flag": "🇸🇬", "cc": "sg"},
    "SEK": {"name": "Swedish Krona",         "symbol": "kr",  "flag": "🇸🇪", "cc": "se"},
    "NOK": {"name": "Norwegian Krone",       "symbol": "kr",  "flag": "🇳🇴", "cc": "no"},
    "DKK": {"name": "Danish Krone",          "symbol": "kr",  "flag": "🇩🇰", "cc": "dk"},
    "NZD": {"name": "New Zealand Dollar",    "symbol": "NZ$", "flag": "🇳🇿", "cc": "nz"},
    "MXN": {"name": "Mexican Peso",          "symbol": "$",   "flag": "🇲🇽", "cc": "mx"},
    "BRL": {"name": "Brazilian Real",        "symbol": "R$",  "flag": "🇧🇷", "cc": "br"},
    "ZAR": {"name": "South African Rand",    "symbol": "R",   "flag": "🇿🇦", "cc": "za"},
    "AED": {"name": "UAE Dirham",            "symbol": "د.إ", "flag": "🇪", "cc": "ae"},
    "SAR": {"name": "Saudi Riyal",           "symbol": "﷼",   "flag": "🇸🇦", "cc": "sa"},
    "THB": {"name": "Thai Baht",             "symbol": "฿",   "flag": "🇹🇭", "cc": "th"},
    "MYR": {"name": "Malaysian Ringgit",     "symbol": "RM",  "flag": "🇲🇾", "cc": "my"},
    "IDR": {"name": "Indonesian Rupiah",     "symbol": "Rp",  "flag": "🇮🇩", "cc": "id"},
    "PHP": {"name": "Philippine Peso",       "symbol": "₱",   "flag": "🇵🇭", "cc": "ph"},
    "KRW": {"name": "South Korean Won",      "symbol": "₩",   "flag": "🇰🇷", "cc": "kr"},
    "TRY": {"name": "Turkish Lira",          "symbol": "₺",   "flag": "🇹🇷", "cc": "tr"},
    "PLN": {"name": "Polish Zloty",          "symbol": "zł",  "flag": "🇵🇱", "cc": "pl"},
    "CZK": {"name": "Czech Koruna",          "symbol": "Kč",  "flag": "🇨🇿", "cc": "cz"},
    "HUF": {"name": "Hungarian Forint",      "symbol": "Ft",  "flag": "🇭🇺", "cc": "hu"},
    "ILS": {"name": "Israeli Shekel",        "symbol": "₪",   "flag": "🇮🇱", "cc": "il"},
    "PKR": {"name": "Pakistani Rupee",       "symbol": "₨",   "flag": "🇵🇰", "cc": "pk"},
    "BDT": {"name": "Bangladeshi Taka",      "symbol": "৳",   "flag": "🇧🇩", "cc": "bd"},
}

FALLBACK_RATES = {
    "USD": 1.0,   "EUR": 0.92,  "GBP": 0.79,  "JPY": 149.50, "INR": 83.12,
    "AUD": 1.53,  "CAD": 1.36,  "CHF": 0.88,  "CNY": 7.24,   "HKD": 7.82,
    "SGD": 1.34,  "SEK": 10.42, "NOK": 10.55, "DKK": 6.88,   "NZD": 1.63,
    "MXN": 17.15, "BRL": 4.97,  "ZAR": 18.63, "AED": 3.67,   "SAR": 3.75,
    "THB": 35.10, "MYR": 4.72,  "IDR": 15600, "PHP": 56.45,  "KRW": 1325.0,
    "TRY": 30.80, "PLN": 4.02,  "CZK": 22.75, "HUF": 355.0,  "ILS": 3.70,
    "PKR": 278.5, "BDT": 110.0,
}


def fetch_live_rates() -> dict:
    """Fetch USD-based rates from exchangerate-api.com using the API key."""
    api_key = os.environ.get("EXCHANGE_RATE_API_KEY")
    if not api_key:
        raise ValueError("EXCHANGE_RATE_API_KEY not set")
    url = f"https://v6.exchangerate-api.com/v6/{api_key}/latest/USD"
    resp = requests.get(url, timeout=5)
    resp.raise_for_status()
    data = resp.json()
    if data.get("result") != "success":
        raise ValueError(f"API error: {data.get('error-type', 'unknown')}")
    return data["conversion_rates"], data.get("time_last_update_utc", "")


def get_live_rates() -> dict:
    """Return cached rates, refreshing if stale. Falls back to hardcoded rates."""
    now = time.time()
    if now - _rate_cache["fetched_at"] < RATE_CACHE_TTL and _rate_cache["rates"]:
        return _rate_cache["rates"]

    try:
        rates, updated_at = fetch_live_rates()
        _rate_cache["rates"] = rates
        _rate_cache["fetched_at"] = now
        _rate_cache["source"] = "live"
        _rate_cache["last_updated"] = updated_at
        print(f"✅ Live rates fetched. Updated: {updated_at}")
        return rates
    except Exception as exc:
        print(f"⚠️  Could not fetch live rates ({exc}). Using fallback.")
        if not _rate_cache["rates"]:
            _rate_cache["rates"] = FALLBACK_RATES.copy()
            _rate_cache["source"] = "fallback"
        return _rate_cache["rates"]


def build_currency_data() -> dict:
    """Merge live rates into CURRENCY_META for template rendering."""
    rates = get_live_rates()
    return {
        code: {**meta, "rate": rates.get(code, FALLBACK_RATES.get(code, 1.0))}
        for code, meta in CURRENCY_META.items()
    }


# ==================== ROUTES ====================

@app.route("/")
def index():
    return render_template("index.html", currencies=build_currency_data())

@app.route("/history")
def history():
    conversions = ConversionHistory.query.order_by(ConversionHistory.timestamp.desc()).all()
    return render_template("history.html", conversions=conversions, currencies=build_currency_data())

@app.route("/rates")
def rates():
    return render_template(
        "rates.html",
        currencies=build_currency_data(),
        rate_source=_rate_cache["source"],
        last_updated=_rate_cache["last_updated"],
    )

# ==================== API ENDPOINTS ====================

@app.route("/api/convert", methods=["POST"])
def convert_currency():
    """Convert amount using live rates and save to history."""
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No data provided"}), 400

        from_currency = data.get("from_currency", "").upper()
        to_currency = data.get("to_currency", "").upper()

        try:
            amount = float(data.get("amount", 0))
        except (ValueError, TypeError):
            return jsonify({"error": "Invalid amount"}), 400

        if not from_currency or not to_currency:
            return jsonify({"error": "Invalid currency codes"}), 400
        if amount <= 0:
            return jsonify({"error": "Amount must be greater than zero"}), 400
        if from_currency not in CURRENCY_META:
            return jsonify({"error": f"Currency '{from_currency}' not supported"}), 400
        if to_currency not in CURRENCY_META:
            return jsonify({"error": f"Currency '{to_currency}' not supported"}), 400

        live_rates = get_live_rates()
        from_rate = live_rates.get(from_currency, FALLBACK_RATES[from_currency])
        to_rate   = live_rates.get(to_currency,   FALLBACK_RATES[to_currency])
        exchange_rate    = to_rate / from_rate
        converted_amount = amount * exchange_rate

        conversion = ConversionHistory(
            from_currency=from_currency,
            to_currency=to_currency,
            amount=amount,
            converted_amount=round(converted_amount, 2),
            exchange_rate=round(exchange_rate, 2),
        )
        db.session.add(conversion)
        db.session.commit()

        return jsonify({
            "success": True,
            "from_currency": from_currency,
            "to_currency": to_currency,
            "amount": amount,
            "converted_amount": round(converted_amount, 2),
            "exchange_rate": round(exchange_rate, 2),
            "from_symbol": CURRENCY_META[from_currency]["symbol"],
            "to_symbol":   CURRENCY_META[to_currency]["symbol"],
            "from_flag":   CURRENCY_META[from_currency]["flag"],
            "to_flag":     CURRENCY_META[to_currency]["flag"],
            "rate_source": _rate_cache["source"],
        })

    except SQLAlchemyError:
        db.session.rollback()
        return jsonify({"error": "Database error occurred"}), 500

@app.route("/api/history", methods=["GET"])
def get_history():
    try:
        conversions = (
            ConversionHistory.query
            .order_by(ConversionHistory.timestamp.desc())
            .limit(50).all()
        )
        return jsonify({"success": True, "history": [c.to_dict() for c in conversions]})
    except SQLAlchemyError:
        return jsonify({"error": "Database error occurred"}), 500

@app.route("/api/history/<int:history_id>", methods=["DELETE"])
def delete_history_item(history_id):
    try:
        item = db.session.get(ConversionHistory, history_id)
        if item is None:
            return jsonify({"error": "Record not found"}), 404
        db.session.delete(item)
        db.session.commit()
        return jsonify({"success": True, "message": "Deleted successfully"})
    except SQLAlchemyError:
        db.session.rollback()
        return jsonify({"error": "Database error occurred"}), 500

@app.route("/api/chart/<from_currency>/<to_currency>", methods=["GET"])
def chart_data(from_currency, to_currency):
    """Return exchange rate history for a currency pair from stored conversions."""
    from_currency = from_currency.upper()
    to_currency   = to_currency.upper()

    records = (
        ConversionHistory.query
        .filter_by(from_currency=from_currency, to_currency=to_currency)
        .order_by(ConversionHistory.timestamp.asc())
        .limit(60)
        .all()
    )

    # If not enough direct records, try reverse and invert
    if len(records) < 2:
        records = (
            ConversionHistory.query
            .filter_by(from_currency=to_currency, to_currency=from_currency)
            .order_by(ConversionHistory.timestamp.asc())
            .limit(60)
            .all()
        )
        points = [
            {"t": r.timestamp.strftime("%Y-%m-%d %H:%M"), "rate": round(1 / r.exchange_rate, 4)}
            for r in records if r.exchange_rate
        ]
    else:
        points = [
            {"t": r.timestamp.strftime("%Y-%m-%d %H:%M"), "rate": r.exchange_rate}
            for r in records
        ]

    # Always append current live rate as the latest point
    live = get_live_rates()
    fr = live.get(from_currency, FALLBACK_RATES.get(from_currency, 1.0))
    tr = live.get(to_currency,   FALLBACK_RATES.get(to_currency, 1.0))
    current_rate = round(tr / fr, 4)
    now_str = datetime.utcnow().strftime("%Y-%m-%d %H:%M")
    if not points or points[-1]["rate"] != current_rate:
        points.append({"t": now_str, "rate": current_rate})

    return jsonify({
        "success": True,
        "from": from_currency,
        "to": to_currency,
        "points": points,
        "current_rate": current_rate,
    })


@app.route("/api/alerts/<from_currency>/<to_currency>", methods=["GET"])
def smart_alerts(from_currency, to_currency):
    """Analyse rate movement and return smart alert messages."""
    from_currency = from_currency.upper()
    to_currency   = to_currency.upper()

    live = get_live_rates()
    fr = live.get(from_currency, FALLBACK_RATES.get(from_currency, 1.0))
    tr = live.get(to_currency,   FALLBACK_RATES.get(to_currency, 1.0))
    current_rate = tr / fr

    # Pull last 30 stored rates for this pair (both directions)
    records = (
        ConversionHistory.query
        .filter_by(from_currency=from_currency, to_currency=to_currency)
        .order_by(ConversionHistory.timestamp.desc())
        .limit(30).all()
    )
    rates_hist = [r.exchange_rate for r in records if r.exchange_rate]

    # Try reverse direction if not enough data
    if len(rates_hist) < 3:
        rev = (
            ConversionHistory.query
            .filter_by(from_currency=to_currency, to_currency=from_currency)
            .order_by(ConversionHistory.timestamp.desc())
            .limit(30).all()
        )
        rates_hist = [round(1 / r.exchange_rate, 6) for r in rev if r.exchange_rate]

    alerts = []

    if len(rates_hist) >= 2:
        avg   = sum(rates_hist) / len(rates_hist)
        high  = max(rates_hist)
        low   = min(rates_hist)
        prev  = rates_hist[0]          # most recent stored rate
        pct   = ((current_rate - prev) / prev) * 100 if prev else 0
        rng   = high - low

        from_name = CURRENCY_META.get(from_currency, {}).get("name", from_currency)
        to_name   = CURRENCY_META.get(to_currency,   {}).get("name", to_currency)

        # --- Trend detection (last N points) ---
        if len(rates_hist) >= 5:
            recent = rates_hist[:5]   # newest first
            rising  = all(recent[i] <= recent[i+1] for i in range(len(recent)-1))
            falling = all(recent[i] >= recent[i+1] for i in range(len(recent)-1))
        else:
            rising = falling = False

        # 1. Significant drop  (> 0.5%)
        if pct <= -0.5:
            alerts.append({
                "type": "drop",
                "icon": "📉",
                "level": "warning",
                "title": f"{from_currency} dropped {abs(pct):.2f}%",
                "message": f"The {from_currency}/{to_currency} rate fell from {prev:.2f} to {current_rate:.2f}. "
                           f"If you're converting {to_name} → {from_name}, now could be a good time.",
            })

        # 2. Significant rise  (> 0.5%)
        elif pct >= 0.5:
            alerts.append({
                "type": "rise",
                "icon": "📈",
                "level": "success",
                "title": f"{from_currency} rising {pct:.2f}%",
                "message": f"The {from_currency}/{to_currency} rate climbed from {prev:.2f} to {current_rate:.2f}. "
                           f"Good time to convert {from_name} → {to_name}.",
            })

        # 3. Sustained uptrend
        if rising and not (pct >= 0.5):
            alerts.append({
                "type": "trend_up",
                "icon": "🔺",
                "level": "info",
                "title": f"{from_currency} uptrend detected",
                "message": f"{from_currency} has been consistently rising against {to_currency} "
                           f"over your last {len(rates_hist[:5])} conversions.",
            })

        # 4. Sustained downtrend
        if falling and not (pct <= -0.5):
            alerts.append({
                "type": "trend_down",
                "icon": "🔻",
                "level": "warning",
                "title": f"{from_currency} downtrend detected",
                "message": f"{from_currency} has been consistently falling against {to_currency}. "
                           f"Consider waiting or converting in smaller amounts.",
            })

        # 5. Near all-time high in history
        if rng > 0 and (current_rate - low) / rng >= 0.90:
            alerts.append({
                "type": "high",
                "icon": "🏆",
                "level": "success",
                "title": f"{from_currency} near historical high",
                "message": f"Current rate {current_rate:.2f} is near the highest recorded rate "
                           f"({high:.2f}) in your history. Great time to convert {from_name}.",
            })

        # 6. Near all-time low in history
        elif rng > 0 and (current_rate - low) / rng <= 0.10:
            alerts.append({
                "type": "low",
                "icon": "⚠️",
                "level": "danger",
                "title": f"{from_currency} near historical low",
                "message": f"Current rate {current_rate:.2f} is near the lowest recorded rate "
                           f"({low:.2f}) in your history. You may want to wait.",
            })

        # 7. Stable market
        if not alerts and abs(pct) < 0.1:
            alerts.append({
                "type": "stable",
                "icon": "✅",
                "level": "info",
                "title": "Rate is stable",
                "message": f"{from_currency}/{to_currency} has been steady around {current_rate:.2f}. "
                           f"No significant movement detected.",
            })

    else:
        # Not enough history — just show current rate info
        alerts.append({
            "type": "info",
            "icon": "🔔",
            "level": "info",
            "title": "Live rate loaded",
            "message": f"Current rate: 1 {from_currency} = {current_rate:.2f} {to_currency}. "
                       f"Convert more to unlock trend analysis.",
        })

    return jsonify({
        "success": True,
        "from": from_currency,
        "to": to_currency,
        "current_rate": round(current_rate, 2),
        "alerts": alerts,
    })


@app.route("/api/rates", methods=["GET"])
def api_rates():
    """Return live rates with metadata."""
    rates = get_live_rates()
    return jsonify({
        "success": True,
        "source": _rate_cache["source"],
        "last_updated": _rate_cache["last_updated"],
        "rates": {
            code: {**CURRENCY_META[code], "rate": rates.get(code, FALLBACK_RATES.get(code, 1.0))}
            for code in CURRENCY_META
        },
    })

@app.route("/api/currencies", methods=["GET"])
def get_currencies():
    return jsonify({
        "success": True,
        "currencies": {
            code: {"name": m["name"], "flag": m["flag"], "symbol": m["symbol"]}
            for code, m in CURRENCY_META.items()
        },
    })


# ==================== ERROR HANDLERS ====================

@app.errorhandler(404)
def not_found(_):
    return jsonify({"error": "Not found"}), 404

@app.errorhandler(500)
def internal_error(_):
    db.session.rollback()
    return jsonify({"error": "Internal server error"}), 500

# ==================== STARTUP ====================

def init_db():
    with app.app_context():
        db.create_all()
        print("✅ Database initialized successfully!")

if __name__ == "__main__":
    init_db()
    import socket
    local_ip = socket.gethostbyname(socket.gethostname())
    print(f"🚀 CurrencyPro running at http://{local_ip}:5001")
    app.run(debug=True, host="0.0.0.0", port=5001)



