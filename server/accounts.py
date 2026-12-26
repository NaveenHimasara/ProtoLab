"""ProtoLab customer accounts: sign-in, saved details and addresses, shared cart, favourites and order history.
It also hands out the products of the shop (GET shop, picture/...): files that the staff office (ERP) writes for customers.

Only the Python standard library and one SQLite file. It listens on 127.0.0.1;
Tailscale Funnel gives it its public https address. Settings come from environment
variables (see protolab.env.example).
"""
import base64, gzip, hashlib, hmac, json, os, re, secrets, smtplib, sqlite3, sys, threading, time, urllib.request
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ENV = os.environ.get
PORT = int(ENV("PORT", "8101"))
DATA = ENV("DATA_DIR", "data")
SHOP = ENV("SHOP_DIR", "")      # the public folder of the staff office. Empty: no live products.
SHOP_URL = ENV("SHOP_URL", "https://naveenhimasara.github.io/ProtoLab/")
ORIGINS = set(ENV("ORIGINS", "https://naveenhimasara.github.io").split(","))
GOOGLE_ID = ENV("GOOGLE_CLIENT_ID", "")
SMTP_USER, SMTP_PASS = ENV("SMTP_USER", ""), ENV("SMTP_PASS", "").replace(" ", "")
SMTP_HOST, SMTP_PORT = ENV("SMTP_HOST", "smtp.gmail.com"), int(ENV("SMTP_PORT", "465"))
DAY = 86400
SESSION, RESET = 60 * DAY, 30 * 60

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT, google TEXT UNIQUE,
  proven INTEGER NOT NULL DEFAULT 0, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, ends INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS resets(hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, ends INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cart(user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, item TEXT NOT NULL, qty INTEGER NOT NULL, PRIMARY KEY(user, item));
CREATE TABLE IF NOT EXISTS asks(user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, text TEXT NOT NULL, PRIMARY KEY(user, text));
CREATE TABLE IF NOT EXISTS favs(user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, item TEXT NOT NULL, PRIMARY KEY(user, item));
CREATE TABLE IF NOT EXISTS addresses(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
  address TEXT NOT NULL, city TEXT NOT NULL DEFAULT '', postal TEXT NOT NULL DEFAULT '', main INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS addresses_user ON addresses(user);
CREATE TABLE IF NOT EXISTS orders(no TEXT PRIMARY KEY, user INTEGER REFERENCES users ON DELETE CASCADE,
  created INTEGER NOT NULL, total REAL NOT NULL, status TEXT NOT NULL, body TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user, created);
"""


def upgrade(db):
    """Version 1: every customer can have several addresses. The one address of before becomes the main one."""
    if db.execute("PRAGMA user_version").fetchone()[0] < 1:
        db.execute("BEGIN IMMEDIATE")
        try:
            db.execute("ALTER TABLE users ADD COLUMN updated INTEGER NOT NULL DEFAULT 0")
            db.execute("INSERT INTO addresses(user,address,city,main) SELECT id,address,city,1 FROM users WHERE address<>'' OR city<>''")
            db.execute("PRAGMA user_version=1")
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
    # Version 2: an order can come from somebody without an account (user is empty)
    if db.execute("PRAGMA user_version").fetchone()[0] < 2:
        db.execute("BEGIN IMMEDIATE")
        try:
            db.execute("CREATE TABLE orders2(no TEXT PRIMARY KEY, user INTEGER REFERENCES users ON DELETE CASCADE, created INTEGER NOT NULL, total REAL NOT NULL, status TEXT NOT NULL, body TEXT NOT NULL)")
            db.execute("INSERT INTO orders2 SELECT no,user,created,total,status,body FROM orders ORDER BY rowid")
            db.execute("DROP TABLE orders")
            db.execute("ALTER TABLE orders2 RENAME TO orders")
            db.execute("CREATE INDEX orders_user ON orders(user, created)")
            db.execute("PRAGMA user_version=2")
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
    # Version 3: when each step of an order was done, and the tracking number. The staff office writes it (JSON).
    if db.execute("PRAGMA user_version").fetchone()[0] < 3:
        db.execute("BEGIN IMMEDIATE")
        try:
            db.execute("ALTER TABLE orders ADD COLUMN steps TEXT NOT NULL DEFAULT '{}'")
            db.execute("PRAGMA user_version=3")
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
    # Version 4: what customers search and open, counted per day. Never who it was.
    if db.execute("PRAGMA user_version").fetchone()[0] < 4:
        db.execute("BEGIN IMMEDIATE")
        try:
            db.execute("CREATE TABLE demand(day TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, item TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day, kind, text, item)) WITHOUT ROWID")
            db.execute("PRAGMA user_version=4")
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise


class Problem(Exception):
    def __init__(self, text, status=400):
        super().__init__(text)
        self.status = status


def connect():
    db = sqlite3.connect(os.path.join(DATA, "accounts.db"), timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


# ---------- passwords and tokens ----------
hashing = threading.BoundedSemaphore(2)      # each hash needs 32 MB


def scrypt(password, salt):
    with hashing:
        return hashlib.scrypt(password.encode(), salt=salt, n=2 ** 15, r=8, p=1, maxmem=80 * 2 ** 20)


def hash_password(password):
    salt = secrets.token_bytes(16)
    return salt.hex() + ":" + scrypt(password, salt).hex()


NOBODY = hash_password(secrets.token_hex(8))  # so an unknown email takes as long as a wrong password


def check_password(password, stored):
    salt, want = (stored or NOBODY).split(":")
    return hmac.compare_digest(scrypt(password, bytes.fromhex(salt)).hex(), want) and bool(stored)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


# ---------- limits against guessing ----------
hits, hits_lock = {}, threading.Lock()


def limit(key, most, seconds):
    now = time.time()
    with hits_lock:
        if len(hits) > 20000:
            for k in [k for k, v in hits.items() if v[-1] < now - 3600]:
                del hits[k]
        times = [t for t in hits.get(key, []) if t > now - seconds]
        if len(times) >= most:
            raise Problem("Too many tries. Please wait a few minutes and try again.", 429)
        hits[key] = times + [now]


# ---------- Google ----------
keys, keys_until = {}, 0


def google_keys(kid):
    global keys, keys_until
    if time.time() > keys_until or (kid not in keys and time.time() > keys_until - 3300):
        with urllib.request.urlopen(ENV("GOOGLE_KEYS", "https://www.googleapis.com/oauth2/v3/certs"), timeout=8) as r:
            keys = {k["kid"]: k for k in json.load(r)["keys"]}
        keys_until = time.time() + 3600
    return keys.get(kid)


def unb64(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def google_person(token):
    """Checks the signed note from Google (RS256) and returns what it says."""
    try:
        head, body, sig = token.split(".")
        h, claims = json.loads(unb64(head)), json.loads(unb64(body))
        key = google_keys(h["kid"])
        n, e = (int.from_bytes(unb64(key[x]), "big") for x in "ne")
        size = (n.bit_length() + 7) // 8
        raw = unb64(sig)
        info = bytes.fromhex("3031300d060960864801650304020105000420") + hashlib.sha256(f"{head}.{body}".encode()).digest()
        good = b"\x00\x01" + b"\xff" * (size - len(info) - 3) + b"\x00" + info
        now = time.time()
        ok = (h["alg"] == "RS256" and len(raw) == size and hmac.compare_digest(pow(int.from_bytes(raw, "big"), e, n).to_bytes(size, "big"), good)
              and claims["iss"] in ("accounts.google.com", "https://accounts.google.com") and claims["aud"] == GOOGLE_ID
              and claims["exp"] > now - 30 and claims.get("email_verified") in (True, "true"))
    except OSError:
        raise Problem("Google did not answer. Please try again.", 503)
    except Exception:
        ok = False
    if not ok:
        raise Problem("Google sign-in did not work. Please try again.", 401)
    return claims


# ---------- email ----------
def send_reset(to, link):
    m = EmailMessage()
    m["Subject"], m["From"], m["To"] = "Set a new ProtoLab password", f"ProtoLab <{SMTP_USER}>", to
    m.set_content(f"Open this link to set a new password for your ProtoLab account:\n\n{link}\n\n"
                  "The link works once, for 30 minutes. If you did not ask for it, ignore this email.\n")
    try:
        if SMTP_PORT == 465:
            s = smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=20)
        else:
            s = smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20)
        with s:
            if SMTP_PASS:
                s.login(SMTP_USER, SMTP_PASS)
            s.send_message(m)
    except Exception as e:
        print("reset email failed:", type(e).__name__, flush=True)


# ---------- checking what the browser sends ----------
def text(d, key, most):
    v = d.get(key, "")
    if not isinstance(v, str):
        raise Problem("Something is wrong with the form.")
    return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", v).strip()[:most]


def email_of(d):
    e = text(d, "email", 255).lower()
    if len(e) > 254 or not re.fullmatch(r"[^\s@<>\",;:()\[\]\\]+@[^\s@<>\",;:()\[\]\\]+\.[a-z0-9-]{2,}", e):
        raise Problem("Please check the email address.")
    return e


def new_password(d):
    p = d.get("password")
    if not isinstance(p, str) or len(p) < 8:
        raise Problem("Use a password with at least 8 characters.")
    if len(p) > 200:
        raise Problem("This password is too long.")
    if len(set(p)) < 3 or p.lower() in {"password", "password1", "password123", "12345678", "123456789", "1234567890", "qwertyui", "qwerty123", "abcd1234", "protolab", "iloveyou", "11223344"}:
        raise Problem("This password is too easy to guess. Please choose another one.")
    return p


def old_password(d):
    p = d.get("password")
    return p[:200] if isinstance(p, str) else ""


ITEM = re.compile(r"[a-z0-9_-]{1,40}")


# ---------- the actions ----------
def profile(db, uid):
    u = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    rows = [dict(r) for r in db.execute("SELECT id, address, city, postal, main FROM addresses WHERE user=? ORDER BY main DESC, id", (uid,))]
    first = rows[0] if rows else {"address": "", "city": ""}
    return {"email": u["email"], "name": u["name"], "phone": u["phone"], "address": first["address"], "city": first["city"], "addresses": rows,
            "since": u["created"], "updated": u["updated"], "google": bool(u["google"]), "password": bool(u["pass"])}


def start_session(db, user):
    token, now = secrets.token_urlsafe(32), int(time.time())
    db.execute("INSERT INTO sessions VALUES(?,?,?)", (digest(token), user, now + SESSION))
    db.execute("DELETE FROM sessions WHERE ends<? OR (user=? AND hash NOT IN (SELECT hash FROM sessions WHERE user=? ORDER BY ends DESC, rowid DESC LIMIT 10))", (now, user, user))
    return {"token": token, "me": profile(db, user)}


def signup(db, d, ip, _):
    email, password, name = email_of(d), new_password(d), text(d, "name", 80)
    if not name:
        raise Problem("Please enter your name.")
    limit("up" + ip, 10, 3600)
    if db.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
        raise Problem("There is already an account with this email. Please sign in.", 409)
    try:
        cur = db.execute("INSERT INTO users(email,pass,name,created) VALUES(?,?,?,?)", (email, hash_password(password), name, int(time.time())))
    except sqlite3.IntegrityError:
        raise Problem("There is already an account with this email. Please sign in.", 409)
    return start_session(db, cur.lastrowid)


def login(db, d, ip, _):
    email = email_of(d)
    limit(f"in{ip}|{email}", 8, 900)
    limit("in" + email, 40, 900)
    limit("in" + ip, 60, 900)
    u = db.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    if not check_password(old_password(d), u and u["pass"]):
        raise Problem("The email or the password is not right.", 401)
    return start_session(db, u["id"])


def google(db, d, ip, _):
    if not GOOGLE_ID:
        raise Problem("Google sign-in is not ready yet.", 503)
    limit("go" + ip, 40, 900)
    c = google_person(text(d, "credential", 5000))
    email = c["email"].lower()
    u = db.execute("SELECT * FROM users WHERE google=?", (c["sub"],)).fetchone()
    if u:
        return start_session(db, u["id"])
    u = db.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    if u:
        if u["google"]:
            raise Problem("This email belongs to another Google account.", 409)
        if not u["proven"]:   # somebody typed this email but never showed it is theirs: that password must not stay
            db.execute("DELETE FROM sessions WHERE user=?", (u["id"],))
            db.execute("DELETE FROM addresses WHERE user=?", (u["id"],))
            db.execute("UPDATE users SET pass=NULL, phone='' WHERE id=?", (u["id"],))
        db.execute("UPDATE users SET google=?, proven=1 WHERE id=?", (c["sub"], u["id"]))
        return start_session(db, u["id"])
    cur = db.execute("INSERT INTO users(email,google,proven,name,created) VALUES(?,?,1,?,?)", (email, c["sub"], str(c.get("name", ""))[:80], int(time.time())))
    return start_session(db, cur.lastrowid)


def forgot(db, d, ip, _):
    if not SMTP_USER:
        raise Problem("Password emails are not ready yet. Please contact the shop.", 503)
    email = email_of(d)
    limit("fo" + ip, 10, 3600)
    limit("fo" + email, 3, 3600)
    u = db.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone()
    if u:
        token, now = secrets.token_urlsafe(32), int(time.time())
        db.execute("DELETE FROM resets WHERE user=? OR ends<?", (u["id"], now))
        db.execute("INSERT INTO resets VALUES(?,?,?)", (digest(token), u["id"], now + RESET))
        threading.Thread(target=send_reset, args=(email, f"{SHOP_URL}#reset/{token}"), daemon=True).start()
    return {"ok": True}      # the same answer when there is no such account


def reset(db, d, ip, _):
    limit("re" + ip, 20, 3600)
    password = new_password(d)
    r = db.execute("SELECT user FROM resets WHERE hash=? AND ends>?", (digest(text(d, "token", 100)), time.time())).fetchone()
    if not r:
        raise Problem("This link is too old or was used already. Please ask for a new one.", 410)
    hashed = hash_password(password)
    if not db.execute("DELETE FROM resets WHERE user=?", (r["user"],)).rowcount:
        raise Problem("This link was used already.", 410)
    db.execute("DELETE FROM sessions WHERE user=?", (r["user"],))
    db.execute("UPDATE users SET pass=?, proven=1 WHERE id=?", (hashed, r["user"]))
    return start_session(db, r["user"])


def sync(db, d, ip, u):
    """The browser sends only what changed since last time. The answer is the whole saved state."""
    uid, items, favs, asks = u["id"], d.get("items", {}), d.get("favs", {}), d.get("asks", {})
    if not all(isinstance(x, dict) and len(x) <= 400 for x in (items, favs, asks)):
        raise Problem("Something is wrong with the cart.")
    db.execute("BEGIN IMMEDIATE")
    try:
        for k, q in items.items():
            if not ITEM.fullmatch(k) or type(q) is not int or not 0 <= q <= 9999:
                raise Problem("Something is wrong with the cart.")
            if q:
                db.execute("INSERT INTO cart VALUES(?,?,?) ON CONFLICT DO UPDATE SET qty=excluded.qty", (uid, k, q))
            else:
                db.execute("DELETE FROM cart WHERE user=? AND item=?", (uid, k))
        for k, on in favs.items():
            if not ITEM.fullmatch(k):
                raise Problem("Something is wrong with the favourites.")
            db.execute("INSERT OR IGNORE INTO favs VALUES(?,?)" if on else "DELETE FROM favs WHERE user=? AND item=?", (uid, k))
        for k, on in asks.items():
            db.execute("INSERT OR IGNORE INTO asks VALUES(?,?)" if on else "DELETE FROM asks WHERE user=? AND text=?", (uid, k[:120]))
        for table in ("cart", "favs", "asks"):
            if db.execute(f"SELECT COUNT(*) FROM {table} WHERE user=?", (uid,)).fetchone()[0] > 400:
                raise Problem("The list is full.")
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise
    rows = lambda q: db.execute(q + " WHERE user=? ORDER BY rowid", (uid,)).fetchall()
    return {"items": {r["item"]: r["qty"] for r in rows("SELECT item, qty FROM cart")}, "favs": [r["item"] for r in rows("SELECT item FROM favs")],
            "asks": [r["text"] for r in rows("SELECT text FROM asks")], "me": profile(db, uid)}


def save_details(db, d, ip, u):
    name, phone = text(d, "name", 80), text(d, "phone", 30)
    if not name:
        raise Problem("Please enter your name.")
    if phone and not (re.fullmatch(r"[\d\s()+-]+", phone) and 7 <= len(re.sub(r"\D", "", phone)) <= 15):
        raise Problem("Please check the phone number.")
    db.execute("UPDATE users SET name=?, phone=?, updated=? WHERE id=?", (name, phone, int(time.time()), u["id"]))
    if text(d, "address", 300):     # a page from before the address list, still open somewhere
        put_address(db, u["id"], {**d, "id": (db.execute("SELECT id FROM addresses WHERE user=? AND main=1", (u["id"],)).fetchone() or [None])[0]})
    return {"me": profile(db, u["id"])}


def put_address(db, uid, d):
    address, city, postal, key = text(d, "address", 300), text(d, "city", 80), text(d, "postal", 12), d.get("id")
    if not address:
        raise Problem("Please write the address.")
    if postal and not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 -]{2,11}", postal):
        raise Problem("Please check the postal code.")
    if key is None:
        n = db.execute("SELECT COUNT(*) FROM addresses WHERE user=?", (uid,)).fetchone()[0]
        if n >= 10:
            raise Problem("You can keep 10 addresses. Please remove one first.")
        db.execute("INSERT INTO addresses(user,address,city,postal,main) VALUES(?,?,?,?,?)", (uid, address, city, postal, int(n == 0)))
    elif type(key) is not int or not db.execute("UPDATE addresses SET address=?, city=?, postal=? WHERE id=? AND user=?", (address, city, postal, key, uid)).rowcount:
        raise Problem("This address is not there any more.", 404)
    db.execute("UPDATE users SET updated=? WHERE id=?", (int(time.time()), uid))


def save_address(db, d, ip, u):
    put_address(db, u["id"], d)
    return {"me": profile(db, u["id"])}


def address_of(db, d, uid):
    if type(d.get("id")) is not int or not db.execute("SELECT 1 FROM addresses WHERE id=? AND user=?", (d["id"], uid)).fetchone():
        raise Problem("This address is not there any more.", 404)
    return d["id"]


def main_address(db, d, ip, u):
    db.execute("UPDATE addresses SET main=(id=?) WHERE user=?", (address_of(db, d, u["id"]), u["id"]))
    return {"me": profile(db, u["id"])}


def remove_address(db, d, ip, u):
    db.execute("DELETE FROM addresses WHERE id=?", (address_of(db, d, u["id"]),))
    db.execute("UPDATE addresses SET main=1 WHERE id=(SELECT id FROM addresses WHERE user=? ORDER BY main DESC, id LIMIT 1)", (u["id"],))
    return {"me": profile(db, u["id"])}


WAYS = {"courier", "ride", "pickup"}


def money(v):
    if type(v) not in (int, float) or not 0 <= v <= 1e7:
        raise Problem("Something is wrong with the order.")
    return round(v, 2)


products, products_at = {}, 0


settings = {}      # the web settings of the ERP, from the same file


def on_sale():
    """What the ERP sells now: id -> item. None when no ERP is connected."""
    global products, products_at, settings
    if not SHOP:
        return None
    try:
        path = os.path.join(SHOP, "shop.json.gz")
        at = os.stat(path).st_mtime_ns
        if at != products_at:
            with gzip.open(path) as f:
                d = json.load(f)
            products, settings = {i["id"]: i for i in d["items"]}, d.get("settings") or {}
            products_at = at
    except (OSError, ValueError, KeyError) as e:
        print("products:", type(e).__name__, file=sys.stderr, flush=True)
        raise Problem("We cannot check the stock right now. Please try again in a minute.", 503)
    return products


def guest_order(db, d, ip, u):
    limit(f"go{ip}", 10, 3600)
    limit("go", 200, 86400)
    return place_order(db, d, ip, None)


def place_order(db, d, ip, u):
    """Keeps the order for the shop (the ERP reads it here) and for the customer's history. Prices, names and stock are the ones of the ERP."""
    items, asks, no = d.get("items"), d.get("asks", []), text(d, "no", 20)
    if not (isinstance(items, list) and isinstance(asks, list) and 0 < len(items) + len(asks) <= 400 and re.fullmatch(r"PL-\d{6}-\d{4}", no) and d.get("way") in WAYS):
        raise Problem("Something is wrong with the order.")
    if u:
        limit(f"or{u['id']}", 30, 3600)
    clean, shop, wanted = [], on_sale(), {}
    for i in items:
        if not isinstance(i, dict) or not isinstance(i.get("id"), str) or not ITEM.fullmatch(i["id"]) or type(i.get("q")) is not int or not 1 <= i["q"] <= 9999:
            raise Problem("Something is wrong with the order.")
        name, price = text(i, "name", 120), money(i.get("price"))
        if shop is not None:       # 409: the page reads the products again and shows the order with the new numbers
            now, wanted[i["id"]] = shop.get(i["id"]), wanted.get(i["id"], 0) + i["q"]
            if not now:
                raise Problem(f"{name or 'One item'} is not in the shop any more.", 409)
            if wanted[i["id"]] > now["stock"]:
                raise Problem(f"Only {now['stock']} in stock now: {now['name']}." if now["stock"] else f"{now['name']} is out of stock now.", 409)
            if abs(price - now["price"]) > .004:
                raise Problem(f"The price of {now['name']} is Rs {now['price']:.2f} now. Please check your order again.", 409)
            name, price = now["name"], now["price"]
        clean.append({"id": i["id"], "name": name, "price": price, "q": i["q"]})
    if not all(isinstance(a, str) for a in asks):
        raise Problem("Something is wrong with the order.")
    fee, name, phone, address = money(d.get("fee", 0)) if d["way"] == "courier" else 0, text(d, "name", 80), text(d, "phone", 30), text(d, "address", 420)
    if shop is not None and settings and d["way"] == "courier":
        goods = sum(i["price"] * i["q"] for i in clean)
        right = settings["courier"] if clean and goods < settings["freeDelivery"] else 0
        if abs(fee - right) > .004:
            raise Problem(f"The courier charge is Rs {right:.2f} now. Please check your order again.", 409)
    if not name or not phone or (d["way"] != "pickup" and not address):
        raise Problem("Please add your name, phone number and address.")
    total = round(sum(i["price"] * i["q"] for i in clean) + fee, 2)
    body = json.dumps({"items": clean, "asks": [a[:120] for a in asks], "fee": fee, "way": d["way"], "pay": "bank", "name": name, "phone": phone, "address": address})
    if len(re.sub(r"\D", "", phone)) < 9:
        raise Problem("Please check the phone number.")
    who = u["id"] if u else None
    if u and db.execute("SELECT COUNT(*) FROM orders WHERE user=?", (who,)).fetchone()[0] >= 1000:
        raise Problem("Your order history is full. Please contact the shop.")
    for _ in range(20):
        # the same order sent twice (a slow line) is kept once. A number that is in use for anything else is never written over.
        db.execute("INSERT INTO orders(no,user,created,total,status,body) VALUES(?,?,?,?,'new',?) ON CONFLICT(no) DO NOTHING", (no, who, int(time.time()), total, body))
        row = db.execute("SELECT * FROM orders WHERE no=? AND user IS ? AND body=?", (no, who, body)).fetchone()
        if row:
            return {"order": order_of(row)}
        no = no[:10] + str(1000 + secrets.randbelow(9000))
    raise Problem("Please try again.", 503)


def order_of(r):
    return {"no": r["no"], "date": r["created"], "total": r["total"], "status": r["status"], "steps": json.loads(r["steps"]), **json.loads(r["body"])}


def list_orders(db, d, ip, u):
    return {"orders": [order_of(r) for r in db.execute("SELECT * FROM orders WHERE user=? ORDER BY created DESC, rowid DESC LIMIT 100", (u["id"],))]}


def seen(db, d, ip, _):
    """item: a product that was searched, view: a product page that was opened, word: a search with many answers, none: a search we have nothing for."""
    limit("se" + ip, 60, 3600)
    limit("se", 5000, 86400)
    rows, shop, day = d.get("list"), on_sale() or {}, time.strftime("%Y-%m-%d")
    if not isinstance(rows, list) or len(rows) > 60:
        raise Problem("Something is wrong with the list.")
    keep = set()
    for r in rows:
        kind, item, words = (r.get("kind"), r.get("item"), r.get("text")) if isinstance(r, dict) else (None, None, None)
        if kind in ("item", "view") and isinstance(item, str) and item in shop:
            keep.add((kind, "", item))
        elif kind in ("word", "none") and isinstance(words, str):
            words = " ".join(words.lower().split())[:60]
            # an email or a phone number is not something we sell
            if len(words) > 1 and words.isprintable() and "@" not in words and not re.search(r"(?:\d[\s()+-]*){7}", words):
                keep.add((kind, words, ""))
    db.execute("BEGIN IMMEDIATE")
    try:
        full = db.execute("SELECT COUNT(*) FROM demand WHERE day=?", (day,)).fetchone()[0] >= 2000
        for k in keep:
            if not db.execute("UPDATE demand SET n=n+1 WHERE day=? AND kind=? AND text=? AND item=?", (day, *k)).rowcount and not full:
                db.execute("INSERT INTO demand VALUES(?,?,?,?,1)", (day, *k))
        db.execute("DELETE FROM demand WHERE day<?", (time.strftime("%Y-%m-%d", time.localtime(time.time() - 400 * 86400)),))
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise
    return {"ok": True}


def change_password(db, d, ip, u):
    limit(f"pw{u['id']}", 8, 900)
    if u["pass"] and not check_password(str(d.get("old", ""))[:200], u["pass"]):
        raise Problem("The password you use now is not right.", 403)
    db.execute("UPDATE users SET pass=? WHERE id=?", (hash_password(new_password(d)), u["id"]))
    db.execute("DELETE FROM sessions WHERE user=?", (u["id"],))     # every other device must sign in again
    return start_session(db, u["id"])


def logout(db, d, ip, u):
    db.execute("DELETE FROM sessions WHERE hash=?", (u["session"],))
    return {"ok": True}


def delete_account(db, d, ip, u):
    limit(f"pw{u['id']}", 8, 900)
    if u["pass"] and not check_password(old_password(d), u["pass"]):
        raise Problem("The password is not right.", 403)
    db.execute("DELETE FROM users WHERE id=?", (u["id"],))
    return {"ok": True}


OPEN = {"signup": signup, "login": login, "google": google, "forgot": forgot, "reset": reset, "guest-order": guest_order, "seen": seen}
SIGNED_IN = {"sync": sync, "details": save_details, "address": save_address, "address-main": main_address, "address-remove": remove_address,
             "order": place_order, "orders": list_orders, "password": change_password, "logout": logout, "delete": delete_account}


class Handler(BaseHTTPRequestHandler):
    timeout = 15
    server_version, sys_version = "ProtoLab", ""

    def answer(self, status, data=None):
        body = b"" if data is None else json.dumps(data).encode()
        self.send_response(status)
        if self.headers.get("Origin") in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST")
            self.send_header("Access-Control-Max-Age", "3600")
        self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def name(self):
        return self.path.split("?")[0].rstrip("/").rsplit("/", 1)[-1]

    def do_OPTIONS(self):
        self.answer(204)

    def do_GET(self):
        if self.name() == "config":
            return self.answer(200, {"google": GOOGLE_ID, "reset": bool(SMTP_USER)})
        picture = re.search(r"/picture/([0-9a-f]{40})\.(webp|jpg|png)$", self.path)
        try:
            if self.name() == "shop" and SHOP:
                with open(os.path.join(SHOP, "shop.json.gz"), "rb") as f:
                    body = f.read()
                if "gzip" not in self.headers.get("Accept-Encoding", ""):
                    return self.file(gzip.decompress(body), "application/json", "no-cache")
                return self.file(body, "application/json", "no-cache", "gzip")
            if picture and SHOP:
                with open(os.path.join(SHOP, "pictures", picture[1] + "." + picture[2]), "rb") as f:
                    return self.file(f.read(), "image/" + picture[2].replace("jpg", "jpeg"), "public, max-age=31536000, immutable")
        except OSError:
            pass
        self.answer(404, {"error": "Not found"})

    def file(self, body, kind, keep, packed=""):
        """A public file. "no-cache" means: ask each time, and get a short 304 when nothing changed."""
        tag = '"' + hashlib.sha256(body).hexdigest()[:20] + '"'
        same = self.headers.get("If-None-Match") == tag
        self.send_response(304 if same else 200)
        if self.headers.get("Origin") in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
        for k, v in (("Vary", "Origin, Accept-Encoding"), ("ETag", tag), ("Cache-Control", keep), ("X-Content-Type-Options", "nosniff"), ("Content-Type", kind), ("Content-Encoding", packed)):
            if v:
                self.send_header(k, v)
        if not same:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if not same:
            self.wfile.write(body)

    def do_POST(self):
        db = None
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 <= size <= 65536:
                self.close_connection = True
                raise Problem("Too much data.", 413)
            raw = self.rfile.read(size)
            if self.headers.get("Origin") not in ORIGINS:
                raise Problem("This address is not allowed.", 403)
            if self.headers.get_content_type() != "application/json":
                raise Problem("Something is wrong with the form.")
            try:
                d = json.loads(raw or b"{}")
            except ValueError:
                d = None
            if not isinstance(d, dict):
                raise Problem("Something is wrong with the form.")
            # the last address is the one Tailscale added; anything before it could be made up
            ip = (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[-1].strip()
            act, db, user = self.name(), connect(), None
            if act in SIGNED_IN:
                token, now = (self.headers.get("Authorization") or "").removeprefix("Bearer "), int(time.time())
                user = db.execute("SELECT users.*, sessions.hash AS session, sessions.ends AS ends FROM sessions JOIN users ON users.id=sessions.user WHERE sessions.hash=? AND ends>?", (digest(token), now)).fetchone()
                if not user:
                    raise Problem("Please sign in again.", 401)
                if user["ends"] < now + SESSION - DAY:
                    db.execute("UPDATE sessions SET ends=? WHERE hash=?", (now + SESSION, user["session"]))
            run = OPEN.get(act) or SIGNED_IN.get(act)
            if not run:
                raise Problem("Not found", 404)
            self.answer(200, run(db, d, ip, user))
        except Problem as p:
            self.answer(p.status, {"error": str(p)})
        except (ConnectionError, TimeoutError):
            self.close_connection = True
        except Exception as e:
            print("error:", self.name(), type(e).__name__, e, file=sys.stderr, flush=True)
            self.answer(500, {"error": "Something went wrong. Please try again."})
        finally:
            if db:
                db.close()

    def log_message(self, *a):   # no visitor log: addresses are personal data
        pass


def backups():
    folder = os.path.join(DATA, "backups")
    os.makedirs(folder, exist_ok=True)
    while True:
        try:
            name = os.path.join(folder, time.strftime("accounts-%Y-%m-%d.db"))
            if not os.path.exists(name):
                src, dst = connect(), sqlite3.connect(name)
                src.backup(dst)
                src.close(), dst.close()
                for old in sorted(f for f in os.listdir(folder) if f.startswith("accounts-"))[:-14]:
                    os.remove(os.path.join(folder, old))
        except Exception as e:
            print("backup failed:", e, file=sys.stderr, flush=True)
        time.sleep(3600)


if __name__ == "__main__":
    os.umask(0o077)
    os.makedirs(DATA, exist_ok=True)
    db = connect()
    db.execute("PRAGMA journal_mode=WAL")
    db.executescript(SCHEMA)
    upgrade(db)
    db.close()
    threading.Thread(target=backups, daemon=True).start()
    ThreadingHTTPServer.daemon_threads = True
    print("ProtoLab accounts on port", PORT, flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
