#!/usr/bin/env python3
"""Fake docker for testing the ERP installer PowerShell scripts without real Docker.
State lives in $FAKE_DOCKER_STATE: containers/, images (file), volumes (file), down (flag file).
Container file content: status|image|ports(csv host:cont)|networks(csv)|env_lines(file name optional)
"""
import os, re, sys, random

STATE = os.environ.get("FAKE_DOCKER_STATE", "/tmp/erp-test/state")
CDIR = os.path.join(STATE, "containers")
os.makedirs(CDIR, exist_ok=True)

def read_lines(p):
    try:
        with open(p) as f: return [l.rstrip("\n") for l in f if l.strip()]
    except FileNotFoundError: return []

def images(): return read_lines(os.path.join(STATE, "images"))
def volumes(): return read_lines(os.path.join(STATE, "volumes"))

def get_container(name):
    p = os.path.join(CDIR, name)
    if not os.path.exists(p): return None
    parts = read_lines(p)[0].split("|")
    while len(parts) < 4: parts.append("")
    return {"name": name, "status": parts[0], "image": parts[1], "ports": parts[2], "networks": parts[3]}

def set_container(name, status=None, image=None, ports=None, networks=None):
    c = get_container(name) or {"name": name, "status": "created", "image": "", "ports": "", "networks": ""}
    if status is not None: c["status"] = status
    if image is not None: c["image"] = image
    if ports is not None: c["ports"] = ports
    if networks is not None: c["networks"] = networks
    with open(os.path.join(CDIR, name), "w") as f:
        f.write("|".join([c["status"], c["image"], c["ports"], c["networks"]]) + "\n")

def add_image(img):
    im = images()
    if img not in im:
        with open(os.path.join(STATE, "images"), "a") as f: f.write(img + "\n")

def all_containers():
    return [get_container(n) for n in sorted(os.listdir(CDIR))]

def env_port(key, default):
    envf = os.path.join(os.environ.get("FAKE_DEPLOY", "/tmp/erp-test/deploy"), ".env")
    for l in read_lines(envf):
        m = re.match(r"\s*%s\s*=\s*(\d+)" % key, l)
        if m: return m.group(1)
    return default

args = sys.argv[1:]
if os.path.exists(os.path.join(STATE, "down")):
    sys.exit(1)
if not args: sys.exit(1)
cmd = args[0]

def parse_filters(args):
    fs = {}
    i = 0
    while i < len(args):
        if args[i] == "--filter" and i + 1 < len(args):
            k, _, v = args[i+1].partition("=")
            fs.setdefault(k, []).append(v)
            i += 2
        else: i += 1
    return fs

def match_filters(c, fs):
    for k, vs in fs.items():
        if k == "name":
            if not any(re.search(v, c["name"]) for v in vs): return False
        elif k == "status":
            if c["status"] not in vs: return False
        elif k == "volume":
            return False  # no container uses volumes in this fake
        elif k == "network":
            nets = c["networks"].split(",") if c["networks"] else []
            if not any(v in nets for v in vs): return False
        elif k == "publish":
            hp = [p.split(":")[0] for p in c["ports"].split(",") if p]
            if not any(v in hp for v in vs): return False
    return True

if cmd == "version":
    if "--format" in args:
        print("24.0.7")
    else:
        print("Client: 24.0.7\nServer: 24.0.7")
    sys.exit(0)

if cmd == "ps":
    all_ = "-a" in args
    fs = parse_filters(args)
    fmt = ""
    if "--format" in args: fmt = args[args.index("--format")+1]
    quiet = "-q" in args
    out = []
    for c in all_containers():
        if not all_ and c["status"] != "running": continue
        if not match_filters(c, fs): continue
        if quiet: out.append(c["name"])
        elif fmt == "{{.Names}}": out.append(c["name"])
        elif fmt == "{{.Names}} ({{.Image}}, {{.Status}})": out.append("%s (%s, %s)" % (c["name"], c["image"], c["status"]))
        elif fmt == "{{.Names}}|{{.Ports}}":
            ps = ",".join("0.0.0.0:%s->%s/tcp" % tuple(p.split(":")) for p in c["ports"].split(",") if p)
            out.append("%s|%s" % (c["name"], ps))
        elif fmt == "{{.Names}}|{{.Image}}": out.append("%s|%s" % (c["name"], c["image"]))
        else: out.append(c["name"])
    print("\n".join(out))
    sys.exit(0)

if cmd == "volume" and len(args) > 1 and args[1] == "ls":
    fs = parse_filters(args)
    out = []
    for v in volumes():
        if "name" in fs and not any(re.search(x, v) for x in fs["name"]): continue
        out.append(v)
    print("\n".join(out))
    sys.exit(0)

if cmd == "image" and len(args) > 1 and args[1] == "inspect":
    target = args[-1]
    sys.exit(0 if target in images() else 1)

if cmd == "images":
    repo = args[1] if len(args) > 1 and not args[1].startswith("-") else None
    fmt = args[args.index("--format")+1] if "--format" in args else ""
    out = []
    for im in images():
        r, _, t = im.rpartition(":")
        if repo and r != repo: continue
        if fmt == "{{.Tag}}": out.append(t)
        elif fmt == "{{.Repository}}:{{.Tag}}   {{.CreatedSince}}": out.append("%s   2 days ago" % im)
        else: out.append(im)
    print("\n".join(out))
    sys.exit(0)

if cmd == "inspect":
    fmt = args[args.index("-f")+1] if "-f" in args else ""
    name = args[-1]
    c = get_container(name)
    if not c: sys.exit(1)
    if fmt == "{{.State.Running}}": print("true" if c["status"] == "running" else "false")
    elif fmt == "{{.Config.Image}}": print(c["image"])
    elif fmt == "{{.State.Status}}": print(c["status"])
    elif fmt == "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}}":
        print("%s|%s" % (c["status"], "healthy" if c["status"] == "running" else "n/a"))
    elif fmt.startswith("{{.State.Status}} / health:"):
        h = "healthy" if c["status"] == "running" else "n/a"
        print("%s / health: %s" % (c["status"], h))
    elif fmt == "{{.State.Health.Status}}":
        print("healthy" if c["status"] == "running" else "")
    elif fmt == "{{range .State.Health.Log}}{{.Output}}{{end}}": print("")
    elif fmt == "{{range .Config.Env}}{{println .}}{{end}}":
        if name == "erp-db": print("ACCEPT_EULA=Y\nMSSQL_SA_PASSWORD=FakeSa_pw123")
    elif fmt.startswith("{{index .Config.Labels"): print("<no value>")
    elif "NetworkSettings.Networks" in fmt:
        print(c["networks"] if c["networks"] else "bridge")
    else: print("")
    sys.exit(0)

if cmd == "port":
    name, cport = args[1], args[2]
    c = get_container(name)
    if not c: sys.exit(1)
    for p in c["ports"].split(","):
        if p and p.split(":")[1] == cport:
            print("0.0.0.0:%s" % p.split(":")[0]); sys.exit(0)
    sys.exit(0)

if cmd == "exec":
    i = 1
    envs = {}
    while i < len(args) and args[i].startswith("-"):
        if args[i] == "-e":
            kv = args[i+1]; k, _, v = kv.partition("="); envs[k] = v; i += 2
        elif args[i] in ("-u",):
            i += 2
        else: i += 1
    name = args[i]; rest = args[i+1:]
    c = get_container(name)
    if not c or c["status"] != "running": sys.exit(1)
    line = " ".join(rest)
    if "test -x /opt/mssql-tools18/bin/sqlcmd" in line:
        print("tools18"); sys.exit(0)
    if "mkdir" in line or line.strip().startswith("rm "): sys.exit(0)
    if "sqlcmd" in line:
        q = rest[-1] if rest else ""
        qlower = q.lower()
        if "login failed" in qlower: sys.exit(1)
        if "db_id('minierp')" in qlower:
            flag = os.path.join(STATE, "hasdb")
            print("YES" if os.path.exists(flag) else "NO"); sys.exit(0)
        if "backup database" in qlower:
            print("BACKUP DATABASE successfully processed."); sys.exit(0)
        if "filelistonly" in qlower:
            print("MiniErp  /var/opt/mssql/data/MiniErp.mdf  D  PRIMARY\nMiniErp_log  /var/opt/mssql/data/MiniErp_log.ldf  L"); sys.exit(0)
        if "aspnetusers" in qlower:
            print("0"); sys.exit(0)
        if "restore database" in qlower:
            open(os.path.join(STATE, "restored"), "w").write(q); sys.exit(0)
        if "restore verifyonly" in qlower:
            print("The backup set is valid."); sys.exit(0)
        if "restore database" in qlower or "restore " in qlower:
            sys.exit(0)
        if "select 1" in qlower: sys.exit(0)
        sys.exit(0)
    sys.exit(0)

if cmd == "cp":
    src, dst = args[1], args[2]
    if ":" in src:  # from container to local
        name, inner = src.split(":", 1)
        if inner.endswith(".bak"):
            with open(dst, "wb") as f: f.write(os.urandom(2 * 1024 * 1024))
    sys.exit(0)

if cmd == "load":
    fn = args[args.index("-i")+1]
    m = re.search(r"erp-images-(.+)\.tar$", os.path.basename(fn))
    if not m: sys.exit(1)
    add_image("erp-api:%s" % m.group(1)); add_image("erp-frontend:%s" % m.group(1))
    add_image("mcr.microsoft.com/mssql/server:2022-latest")
    print("Loaded image: erp-api:%s" % m.group(1))
    sys.exit(0)

if cmd == "save":
    out = args[args.index("-o")+1]
    with open(out, "wb") as f: f.write(os.urandom(1024))
    sys.exit(0)

if cmd == "build":
    t = args[args.index("-t")+1]
    add_image(t); sys.exit(0)

if cmd == "start":
    for n in args[1:]:
        if not n.startswith("-") and get_container(n): set_container(n, status="running")
    sys.exit(0)

if cmd == "stop":
    for n in args[1:]:
        if not n.startswith("-") and get_container(n): set_container(n, status="exited")
    sys.exit(0)

if cmd == "logs":
    name = args[-1]
    print("fake-log: %s started" % name)
    sys.exit(0)

if cmd == "compose":
    if "up" in args and "-d" in args:
        proj = args[args.index("-p")+1] if "-p" in args else "erp"
        fmap = {"erp": ("erp-db", "erp-api", "erp-frontend"), "erp-dryrun": ("erp-dryrun-db", "erp-dryrun-api", None)}
        names = fmap.get(proj, ("erp-db", "erp-api", "erp-frontend"))
        svc_args = [a for a in args[args.index("-d")+1:] if not a.startswith("-") and a not in ("up",)]
        targets = []
        if not svc_args or "db" in svc_args: targets.append(names[0])
        if not svc_args or "api" in svc_args: targets.append(names[1])
        if (not svc_args or "frontend" in svc_args) and names[2]: targets.append(names[2])
        ver = os.environ.get("ERP_VERSION", "2.0")
        api_port = env_port("ERP_API_PORT", "8080"); web_port = env_port("ERP_WEB_PORT", "80")
        for n in targets:
            if n and "api" in n:
                img = "erp-api:%s" % ver if not n.startswith("erp-dryrun") else "erp-api:%s" % ver
                set_container(n, status="running", image=img, ports="%s:8080" % (os.environ.get("DRYRUN_API_PORT", api_port) if n.startswith("erp-dryrun") else api_port), networks="erp_default")
            elif n and "frontend" in n:
                set_container(n, status="running", image="erp-frontend:%s" % ver, ports="%s:80" % web_port, networks="erp_default")
            elif n:
                set_container(n, status="running", image="mcr.microsoft.com/mssql/server:2022-latest", ports="", networks="erp_default")
        print("Started")
        sys.exit(0)
    if "down" in args:
        proj = args[args.index("-p")+1] if "-p" in args else ""
        for n in list(os.listdir(CDIR)):
            if proj and n.startswith(proj): os.remove(os.path.join(CDIR, n))
        print("Removed"); sys.exit(0)
    sys.exit(0)

print("fake docker: unhandled %s" % " ".join(args), file=sys.stderr)
sys.exit(1)
