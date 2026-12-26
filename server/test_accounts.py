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

env = {**os.environ, "PORT": str(PORT), "DATA_DIR": f"{tmp}/data", "ORIGINS": O, "SHOP_URL": O + "/", "GOOGLE_CLIENT_ID": "client-1", "GOOGLE_KEYS": "file:///" + f"{tmp}/keys.json".replace("\\", "/").lstrip("/"), "SMTP_USER": "shop@test", "SMTP_HOST": "127.0.0.1", "SMTP_PORT": str(MAIL)}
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
    ok("daily backup made", any(f.endswith(".db") for f in os.listdir(f"{tmp}/data/backups")))
finally:
    srv.kill()
print(f"{total - fails} of {total} passed"); sys.exit(bool(fails))
