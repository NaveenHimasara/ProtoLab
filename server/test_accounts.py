"""python server/test_accounts.py : starts a private copy of the server with fake Google keys and a fake mail server."""
import base64, json, os, re, socketserver, sqlite3, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
here = os.path.dirname(os.path.abspath(__file__))
tmp = tempfile.mkdtemp()
O, PORT, MAIL = "https://shop.test", 8471, 8472
ssl = lambda *a, data=None: subprocess.run(["openssl", *a], input=data, capture_output=True, check=True).stdout
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
for k in ("good", "bad"):
    ssl("genrsa", "-out", f"{tmp}/{k}.pem", "2048")
n = bytes.fromhex(ssl("rsa", "-in", f"{tmp}/good.pem", "-noout", "-modulus").decode().strip().split("=")[1])
open(f"{tmp}/keys.json", "w").write(json.dumps({"keys": [{"kid": "k1", "n": b64(n), "e": "AQAB"}]}))


def note(key="good", alg="RS256", **c):
    c = {"iss": "https://accounts.google.com", "aud": "client-1", "exp": time.time() + 600, "email_verified": True, "sub": "g1", "email": "Kamal@Gmail.com", "name": "Kamal P", **c}
    m = b64(json.dumps({"alg": alg, "kid": "k1"}).encode()) + "." + b64(json.dumps(c).encode())
    return m + "." + b64(ssl("dgst", "-sha256", "-sign", f"{tmp}/{key}.pem", data=m.encode()))


mails = []
class Mail(socketserver.StreamRequestHandler):
    def handle(self):
        say = lambda t: self.wfile.write(t + b"\r\n")
        say(b"220 hi"); body = None
        for line in self.rfile:
            if body is not None:
                if line == b".\r\n": mails.append(body); body = None; say(b"250 ok")
                else: body += line.decode()
            elif line.upper().startswith(b"DATA"): body = ""; say(b"354 go")
            elif line.upper().startswith(b"QUIT"): return say(b"221 bye")
            else: say(b"250 ok")
threading.Thread(target=socketserver.ThreadingTCPServer(("127.0.0.1", MAIL), Mail).serve_forever, daemon=True).start()

env = {**os.environ, "PORT": str(PORT), "DATA_DIR": f"{tmp}/data", "ORIGINS": O, "SHOP_URL": O + "/", "GOOGLE_CLIENT_ID": "client-1", "GOOGLE_KEYS": "file:///" + f"{tmp}/keys.json".replace("\\", "/").lstrip("/"), "SMTP_USER": "shop@test", "SHOP_DIR": f"{tmp}/public", "SMTP_HOST": "127.0.0.1", "SMTP_PORT": str(MAIL)}
# a database from before the address list: the upgrade must keep everything
os.makedirs(f"{tmp}/data"); old_db = sqlite3.connect(f"{tmp}/data/accounts.db")
old_db.executescript("""CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT, google TEXT UNIQUE, proven INTEGER NOT NULL DEFAULT 0, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL);
CREATE TABLE sessions(hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, ends INTEGER NOT NULL);
INSERT INTO users(id,email,name,phone,address,city,created) VALUES(1,'old@example.com','Old','0711111111','1 Old Rd','Matara',1700000000),(2,'bare@example.com','Bare','','','',1700000000);""")
import hashlib
for i in (1, 2): old_db.execute("INSERT INTO sessions VALUES(?,?,?)", (hashlib.sha256(b"tok%d" % i).hexdigest(), i, int(time.time()) + 9e6))
old_db.commit(); old_db.close()
srv = subprocess.Popen([sys.executable, "-I", f"{here}/accounts.py"], env=env)


def call(act, d=None, token="", ip="1.1.1.1", origin=O, raw=None, ctype="application/json"):
    r = urllib.request.Request(f"http://127.0.0.1:{PORT}/protolab/{act}", raw if raw is not None else json.dumps(d if d is not None else {}).encode(), {"Origin": origin, "Content-Type": ctype, "X-Forwarded-For": ip, "Authorization": "Bearer " + token})
    try:
        with urllib.request.urlopen(r, timeout=20) as a: return a.status, json.load(a), a.headers
    except urllib.error.HTTPError as e: return e.code, json.load(e), e.headers


fails = total = 0
def ok(name, good):
    global fails, total
    total += 1; fails += not good
    print("ok  " if good else "FAIL", name)


try:
    for _ in range(50):
        try: urllib.request.urlopen(f"http://127.0.0.1:{PORT}/config"); break
        except OSError: time.sleep(.1)
    P = "blue-lamp-77"
    s, a, h = call("signup", {"email": " Nimal@Example.com ", "password": P, "name": "Nimal"})
    T = a.get("token"); ok("create account", s == 200 and a["me"]["email"] == "nimal@example.com" and h["Access-Control-Allow-Origin"] == O)
    ok("same email refused", call("signup", {"email": "nimal@example.com", "password": P, "name": "x"})[0] == 409)
    ok("short, common and missing passwords refused", all(call("signup", {"email": "a@b.co", "password": p, "name": "x"}, ip="9")[0] == 400 for p in ("short", "password123", "aaaaaaaaaa", None, 12345678, "x" * 300)))
    ok("bad emails refused", all(call("signup", {"email": e, "password": P, "name": "x"}, ip="9")[0] == 400 for e in ("no", "a@b", "a b@c.lk", "a@b.co\nBcc: z@z.co", ["a@b.co"], "<x>@b.co")))
    s, b, _ = call("login", {"email": "NIMAL@example.com", "password": P}); T2 = b.get("token"); ok("sign in on a second device", s == 200 and T2 != T)
    w, x = call("login", {"email": "nimal@example.com", "password": "nope"}, ip="2"), call("login", {"email": "who@example.com", "password": "nope"}, ip="2")
    ok("wrong password and unknown email give the same answer", w[0] == x[0] == 401 and w[1] == x[1])
    ok("other website refused", call("login", {"email": "nimal@example.com", "password": P}, origin="https://evil.test")[0] == 403 and "Access-Control-Allow-Origin" not in call("sync", {}, T, origin="https://evil.test")[2])
    ok("no or wrong token refused", call("sync")[0] == 401 and call("sync", {}, "x" * 43)[0] == 401)
    # cart
    call("sync", {"items": {"uno": 2, "led": 10}, "favs": {"uno": True}, "asks": {"2 x LM317": True}}, T)
    s, c, _ = call("sync", {"items": {"led": 0, "pico": 1}}, T2)
    ok("cart shared by two devices", c["items"] == {"uno": 2, "pico": 1} and c["favs"] == ["uno"] and c["asks"] == ["2 x LM317"])
    ok("bad cart refused, nothing half saved", all(call("sync", {"items": i}, T)[0] == 400 for i in ({"uno": 5, "x y": 1}, {"uno": 5, "led": -1}, {"uno": 1.5}, {"uno": 5, "led": 99999}, {"uno": True}, [1])) and call("sync", {}, T)[1]["items"]["uno"] == 2)
    s, c, _ = call("signup", {"email": "b@example.com", "password": P, "name": "B"}, ip="3"); TB = c["token"]
    ok("another customer sees nothing of the first", call("sync", {}, TB)[1]["items"] == {})
    ok("details saved", call("details", {"name": "Nimal S", "phone": "+94 71 234 5678", "address": "12 'Main' <Rd>", "city": "Galle"}, T)[1]["me"]["address"] == "12 'Main' <Rd>" and call("details", {"name": "N", "phone": "call me"}, T)[0] == 400)
    ok("strange requests get a clean answer", call("login", raw=b"{{{")[0] == 400 and call("login", raw=b"[]")[0] == 400 and call("login", {"email": "a@b.co"}, ctype="text/plain")[0] == 400 and call("nothing")[0] == 404 and call("login", raw=b"x" * 70000)[0] == 413)
    # upgrade, addresses
    m, m2 = call("sync", {}, "tok1")[1]["me"], call("sync", {}, "tok2")[1]["me"]
    ok("customers from before keep their address", [(a["address"], a["city"], a["main"]) for a in m["addresses"]] == [("1 Old Rd", "Matara", 1)] and m["phone"] == "0711111111" and m["since"] == 1700000000 and m2["addresses"] == [])
    ok("a page from before still saves", call("details", {"name": "Old", "phone": "0711111111", "address": "2 Old Rd", "city": "Matara"}, "tok1")[1]["me"]["addresses"][0]["address"] == "2 Old Rd" and len(call("details", {"name": "Old 2", "phone": ""}, "tok1")[1]["me"]["addresses"]) == 1)
    a = call("address", {"address": "5 Lake St", "city": "Kandy", "postal": "20000"}, "tok1")[1]["me"]["addresses"]
    ok("second address", len(a) == 2 and a[1]["postal"] == "20000" and not a[1]["main"])
    b = call("address-main", {"id": a[1]["id"]}, "tok1")[1]["me"]; ok("main address changes", b["addresses"][0]["city"] == "Kandy" and b["city"] == "Kandy" and sum(x["main"] for x in b["addresses"]) == 1)
    ok("address edited", call("address", {"id": a[1]["id"], "address": "6 Lake St", "city": "Kandy", "postal": ""}, "tok1")[1]["me"]["address"] == "6 Lake St")
    ok("nobody touches another customer's address", all(call(x, {"id": a[1]["id"], "address": "mine now"}, TB)[0] == 404 for x in ("address", "address-main", "address-remove")) and call("sync", {}, "tok1")[1]["me"]["address"] == "6 Lake St")
    b = call("address-remove", {"id": a[1]["id"]}, "tok1")[1]["me"]["addresses"]; ok("removing the main one makes another main", len(b) == 1 and b[0]["main"] == 1)
    ok("bad addresses refused", all(call("address", x, "tok1")[0] in (400, 404) for x in ({"address": " "}, {"address": "x", "postal": "<b>"}, {"address": "x", "id": "1"}, {"address": "x", "id": True}, {"address": ["x"]})))
    ok("at most 10 addresses", [call("address", {"address": f"{i} St"}, "tok2")[0] for i in range(11)] == [200] * 10 + [400])
    # orders: what the ERP sells
    import gzip
    os.makedirs(f"{tmp}/public/pictures"); feed = f"{tmp}/public/shop.json.gz"; seen = [0]
    def erp(web=None, **stock):
        seen[0] += 1; open(feed, "wb").write(gzip.compress(json.dumps({"items": [{"id": "uno", "name": "Uno", "price": stock.get("price", 1950), "stock": stock.get("uno", 50)}, {"id": "led", "name": "LED", "price": 5.5, "stock": 100}], **({"settings": web} if web else {})}).encode(), mtime=0)); os.utime(feed, (1e9 + seen[0], 1e9 + seen[0]))
    R = {"no": "PL-261226-1234", "items": [{"id": "uno", "name": "Uno", "price": 1950, "q": 2}, {"id": "led", "name": "LED", "price": 5.5, "q": 3}], "asks": ["2 x LM317"], "fee": 450, "way": "courier", "name": "Old", "phone": "0711111111", "address": "1 <b> Rd"}
    ok("no products to check against: no order", call("order", R, "tok1")[0] == 503); erp()
    s, c, _ = call("order", R, "tok1"); ok("order kept, total worked out here", s == 200 and c["order"]["total"] == 4366.5 and c["order"]["status"] == "new" and c["order"]["no"] == R["no"])
    call("order", R, "tok1"); o = call("orders", {}, "tok1")[1]["orders"]; ok("sent twice is kept once", len(o) == 1 and o[0]["items"][1]["q"] == 3 and o[0]["address"] == "1 <b> Rd")
    s, c, _ = call("order", {**R, "way": "pickup", "address": "", "fee": 0}, TB); ok("a number in use by somebody else gets a new one", s == 200 and c["order"]["no"] != R["no"] and c["order"]["no"].startswith("PL-261226-") and call("orders", {}, "tok1")[1]["orders"] == o)
    d2 = sqlite3.connect(f"{tmp}/data/accounts.db"); d2.execute("UPDATE orders SET status='sent', steps=? WHERE no=?", (json.dumps({"paid": 5, "track": "DX <1>"}), R["no"])); d2.commit()
    x = call("orders", {}, "tok1")[1]["orders"][0]; ok("the customer sees the steps and the tracking number", o[0]["steps"] == {} and x["status"] == "sent" and x["steps"] == {"paid": 5, "track": "DX <1>"}); d2.execute("UPDATE orders SET status='new', steps='{}' WHERE no=?", (R["no"],)); d2.commit(); d2.close()
    ok("nobody sees another customer's orders", len(call("orders", {}, TB)[1]["orders"]) == 1 and call("orders", {}, "tok2")[1]["orders"] == [] and call("orders")[0] == 401 and call("order", R)[0] == 401)
    ok("bad orders refused", all(call("order", {**R, "no": "PL-261226-7777", **x}, "tok1")[0] == 400 for x in ({"items": [], "asks": []}, {"items": [{"id": "uno", "price": -1, "q": 1}]}, {"items": [{"id": "uno", "price": 1, "q": 0}]}, {"items": [{"id": "uno", "price": "1", "q": 1}]}, {"items": ["uno"]}, {"items": [{"id": 5, "price": 1, "q": 1}]}, {"asks": [5]}, {"no": "x"}, {"way": "drone"}, {"address": ""}, {"phone": ""}, {"fee": float("nan")}, {"items": {}})) and len(call("orders", {}, "tok1")[1]["orders"]) == 1)
    N = {**R, "no": "PL-261226-5555"}
    ok("a made-up price is refused", call("order", {**N, "items": [{"id": "uno", "name": "Uno", "price": 1, "q": 1}]}, "tok1")[0] == 409)
    erp(uno=1); s1, c1, _ = call("order", N, "tok1"); ok("not more than the stock, also in two lines", s1 == 409 and "Only 1 in stock" in c1["error"] and call("order", {**N, "items": [{"id": "uno", "name": "", "price": 1950, "q": 1}] * 2}, "tok1")[0] == 409)
    erp(uno=0); ok("out of stock is refused", "out of stock" in call("order", N, "tok1")[1]["error"]); erp(price=2000); ok("a new price is told to the customer", "2000.00" in call("order", N, "tok1")[1]["error"]); erp()
    ok("an item that left the shop is refused", call("order", {**N, "items": [{"id": "gone", "name": "Gone", "price": 1, "q": 1}]}, "tok1")[0] == 409)
    W = {"courier": 500, "freeDelivery": 5000}; erp(W); s, c, _ = call("order", N, "tok1"); ok("an old courier charge is refused", s == 409 and "500.00" in c["error"])
    s, c, _ = call("order", {**N, "no": "PL-261226-5551", "fee": 500}, "tok1"); s2, c2, _ = call("order", {**N, "no": "PL-261226-5552", "items": [{"id": "uno", "name": "Uno", "price": 1950, "q": 3}], "fee": 0}, "tok1")
    ok("the new charge is right, and free from the free delivery amount", s == s2 == 200 and c["order"]["total"] == 4416.5 and c2["order"]["total"] == 5850)
    ok("only a price request: the courier charge comes later", call("order", {**N, "no": "PL-261226-5553", "items": [], "fee": 0}, "tok1")[0] == 200 and call("order", {**N, "no": "PL-261226-5554", "way": "ride", "fee": 0}, "tok1")[0] == 200); erp()
    s, c, _ = call("guest-order", {**N, "name": "Guest", "way": "pickup", "address": ""}, ip="50"); ok("an order without an account is kept, no courier fee for pickup", s == 200 and c["order"]["no"] == N["no"] and c["order"]["total"] == 3916.5 and c["order"]["status"] == "new")
    ok("the guest's order sent twice is kept once", call("guest-order", {**N, "name": "Guest", "way": "pickup", "address": ""}, ip="50")[1]["order"]["no"] == N["no"])
    s, c, _ = call("guest-order", {**N, "name": "Thief"}, ip="51"); ok("nobody can write over or read it with its number", s == 200 and c["order"]["no"] != N["no"] and c["order"]["name"] == "Thief")
    ok("guests with a bad phone or too many orders are stopped", call("guest-order", {**N, "phone": "12"}, ip="52")[0] == 400 and [call("guest-order", {**N, "name": f"G{i}"}, ip="53")[0] for i in range(11)] == [200] * 10 + [429])
    # password change
    ok("password change needs the old one", call("password", {"old": "nope", "password": "green-door-12"}, T)[0] == 403)
    s, c, _ = call("password", {"old": P, "password": "green-door-12"}, T); T3 = c["token"]
    ok("password change signs the other devices out", s == 200 and call("sync", {}, T2)[0] == call("sync", {}, T)[0] == 401 and call("sync", {}, T3)[0] == 200)
    # reset
    ok("unknown email gets the same answer and no mail", call("forgot", {"email": "nobody@example.com"})[:2] == (200, {"ok": True}))
    call("forgot", {"email": "nimal@example.com"}); time.sleep(1)
    link = re.search(r"#reset/([\w-]+)", "".join(mails).replace("=\n", "")); ok("one reset mail", len(mails) == 1 and "nimal@example.com" in mails[0] and bool(link))
    k = link.group(1); s, c, _ = call("reset", {"token": k, "password": "red-chair-55"}); T4 = c.get("token")
    ok("reset works once", s == 200 and call("reset", {"token": k, "password": "red-chair-56"})[0] == 410 and call("sync", {}, T3)[0] == 401)
    ok("made-up reset link refused", call("reset", {"token": "abc", "password": P})[0] == 410)
    # google
    s, c, _ = call("google", {"credential": note()}); G = c.get("token"); ok("Google sign-in makes an account", s == 200 and c["me"]["email"] == "kamal@gmail.com" and not c["me"]["password"])
    ok("Google again is the same account", call("google", {"credential": note()})[0] == 200)
    good = note(); hd, bd, sg = good.split(".")
    forged = b64(json.dumps({**json.loads(base64.urlsafe_b64decode(bd + "==")), "sub": "g9", "email": "nimal@example.com"}).encode())
    ok("fake Google notes refused", all(call("google", {"credential": t}, ip="4")[0] == 401 for t in (note("bad"), note(aud="other"), note(iss="https://evil"), note(exp=time.time() - 100), note(email_verified=False), note(alg="none"), f"{hd}.{forged}.{sg}", f"{hd}.{bd}.", "a.b.c", "")))
    call("signup", {"email": "victim@gmail.com", "password": P, "name": "Thief"}, ip="5"); old = call("login", {"email": "victim@gmail.com", "password": P}, ip="5")[1]["token"]
    s, c, _ = call("google", {"credential": note(sub="g2", email="victim@gmail.com")})
    ok("account made with somebody else's email loses its password when the owner comes", s == 200 and call("sync", {}, old)[0] == 401 and call("login", {"email": "victim@gmail.com", "password": P}, ip="5")[0] == 401)
    s, c, _ = call("google", {"credential": note(sub="g3", email="nimal@example.com")})
    ok("proven email keeps its password when Google is added", s == 200 and c["me"]["password"] and c["me"]["google"] and call("login", {"email": "nimal@example.com", "password": "red-chair-55"}, ip="6")[0] == 200)
    ok("Google customer can add a password", call("password", {"password": "tall-tree-31"}, G)[0] == 200)
    # out and away
    call("logout", {}, T4); ok("signed out token is dead", call("sync", {}, T4)[0] == 401)
    ok("delete needs the password", call("delete", {"password": "no"}, TB)[0] == 403 and call("delete", {"password": P}, TB)[0] == 200 and call("login", {"email": "b@example.com", "password": P}, ip="7")[0] == 401)
    ok("guessing is stopped", [call("login", {"email": "kamal@gmail.com", "password": "guess%d" % i}, ip="8")[0] for i in range(10)] == [401] * 8 + [429] * 2)
    ok("a made-up address in front does not help", call("login", {"email": "kamal@gmail.com", "password": "g"}, ip="77.7.7.7, 8")[0] == 429)
    got = []; th = [threading.Thread(target=lambda i=i: got.append(call("signup", {"email": f"p{i}@example.com", "password": P, "name": "P"}, ip=f"10.0.0.{i}")[0])) for i in range(12)]
    t0 = time.time(); [t.start() for t in th]; [t.join() for t in th]; ok(f"12 customers at the same moment ({time.time() - t0:.1f} s)", got == [200] * 12)
    db = sqlite3.connect(f"{tmp}/data/accounts.db"); dump = "\n".join(db.iterdump()); db.close()
    ok("no password or token readable in the database", not any(x in dump for x in (P, "red-chair", T4, G, k)) and "b@example.com" not in dump)
    ok("a deleted account leaves no address or order", "Guest" in dump and "2 Old Rd" not in dump.split("CREATE TABLE")[-1])
    # the products of the shop
    os.remove(feed); pic = "ab" * 20 + ".webp"; open(f"{tmp}/public/pictures/{pic}", "wb").write(b"RIFFpic"); open(f"{tmp}/secret.webp", "wb").write(b"x")
    def get(path, **h):
        try: r = urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{PORT}/{path}", headers={"Origin": O, **h}), timeout=10); return r.status, r.read(), r.headers
        except urllib.error.HTTPError as e: return e.code, e.read(), e.headers
    # what customers search: counted, without a name
    open(f"{tmp}/public/shop.json.gz", "wb").write(gzip.compress(json.dumps({"categories": [], "items": [{"id": "sg90", "name": "SG90", "price": 1, "stock": 1}]}).encode(), mtime=7))
    look = lambda l, ip="9.9.9.1", **k: call("seen", {"list": l}, ip=ip, **k)[0]
    count = lambda: {(r[0], r[1], r[2]): r[3] for r in sqlite3.connect(f"{tmp}/data/accounts.db").execute("SELECT kind, text, item, n FROM demand")}
    ok("searches are counted", look([{"kind": "item", "item": "sg90", "text": ""}, {"kind": "none", "text": "  GC9A01   Round Display ", "item": ""}, {"kind": "none", "text": "gc9a01 round display"}]) == 200 and look([{"kind": "item", "item": "sg90"}, {"kind": "view", "item": "sg90"}, {"kind": "word", "text": "sensor"}], "9.9.9.2") == 200
       and count() == {("item", "", "sg90"): 2, ("view", "", "sg90"): 1, ("none", "gc9a01 round display", ""): 1, ("word", "sensor", ""): 1})
    was = count()
    ok("no emails, phone numbers, unknown items or nonsense", look([{"kind": "none", "text": t} for t in ("me@example.com", "call 077 123 4567", "+94-77-1234567", "x", "a\u0000b", 5, None)] + [{"kind": "item", "item": "nothing"}, {"kind": "item", "item": ["sg90"]}, {"kind": "bad", "text": "abc"}, 7, None]) == 200 and count() == was)
    ok("a wrong list or a page from elsewhere", look("abc") == 400 and look([{}] * 61) == 400 and look([], origin="https://evil.test") == 403)
    ok("long words are cut", look([{"kind": "none", "text": "ab " * 60}]) == 200 and max(len(k[1]) for k in count()) <= 60)
    ok("too many from one place", [look([], "9.9.9.3") for _ in range(61)][-1] == 429 and look([]) == 200)
    ok("the counts name nobody", [r[1] for r in sqlite3.connect(f"{tmp}/data/accounts.db").execute("PRAGMA table_info(demand)")] == ["day", "kind", "text", "item", "n"])
    os.remove(f"{tmp}/public/shop.json.gz")
    ok("no product file yet: a clean 404", get("shop")[0] == 404)
    open(f"{tmp}/public/shop.json.gz", "wb").write(gzip.compress(b'{"items":[1]}', mtime=0))
    s, b, h = get("shop"); s2, b2, h2 = get("protolab/shop", **{"Accept-Encoding": "gzip"})
    ok("products are open to everybody, packed or not", s == s2 == 200 and json.loads(b)["items"] == [1] and gzip.decompress(b2) == b and h2["Content-Encoding"] == "gzip" and h["Access-Control-Allow-Origin"] == O)
    ok("unchanged products are not sent again", get("shop", **{"Accept-Encoding": "gzip", "If-None-Match": h2["ETag"]})[:2] == (304, b""))
    ok("another website cannot read them in a browser", get("shop", Origin="https://evil.test")[2]["Access-Control-Allow-Origin"] is None)
    ok("pictures open, other files do not", get("picture/" + pic)[1] == b"RIFFpic" and all(get(p)[0] == 404 for p in ("picture/" + "cd" * 20 + ".webp", "picture/../../secret.webp", "picture/..%2f..%2fsecret.webp", "picture/shop.json.gz", "shop.json.gz")))
    ok("daily backup made", any(f.endswith(".db") for f in os.listdir(f"{tmp}/data/backups")))
finally:
    srv.kill()
print(f"{total - fails} of {total} passed"); sys.exit(bool(fails))
