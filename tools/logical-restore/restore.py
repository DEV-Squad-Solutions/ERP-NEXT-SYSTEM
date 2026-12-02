#!/usr/bin/env python3
"""
Offline tool for MiniERP "logical" (app-level) backups. Needs Python 3.9+ and `pip install cryptography`.
It never touches a live server: it only reads the backup file you give it.

  decrypt  BACKUP.bak.enc KEYFILE OUT.ndjson.gz   decrypt with the backup key (base64 text file or the key itself)
  inspect  OUT.ndjson.gz                          list tables and row counts, check the end marker
  sqlite   OUT.ndjson.gz RESTORED.sqlite          load every table into a SQLite file for checking (isolated)
  tsql     OUT.ndjson.gz RESTORE.sql              write a T-SQL script (INSERTs) for an EMPTY database that
                                                  already has the schema (run the app once so migrations create it)

Dump format: gzip NDJSON, lines kind=header|table|row|end. Binary values are {"bin": base64}.
"""
import base64, gzip, hashlib, json, sqlite3, struct, sys


def read_key(path):
    raw = open(path, "r", encoding="utf-8").read().strip()
    key = base64.b64decode(raw)
    if len(key) != 32:
        sys.exit("The key must be 32 bytes (base64).")
    return key


def decrypt(enc_path, key_path, out_path):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    key = read_key(key_path)
    data = open(enc_path, "rb").read()
    if data[:4] != b"MEBK" or data[4] != 1:
        sys.exit("Not a MiniERP backup file.")
    nonce_base = data[9:13]
    hlen = struct.unpack("<i", data[13:17])[0]
    header = json.loads(data[17:17 + hlen])
    prefix = data[:17 + hlen]
    aad_base = hashlib.sha256(prefix).digest()
    expected_id = "k-" + hashlib.sha256(key).hexdigest()[:8]
    if header.get("KeyId") != expected_id:
        sys.exit(f"Wrong key: the file needs {header.get('KeyId')}, this key is {expected_id}.")
    aes = AESGCM(key)
    pos, index, out = 17 + hlen, 0, open(out_path, "wb")
    while pos < len(data):
        n = struct.unpack("<i", data[pos:pos + 4])[0]; pos += 4
        cipher = data[pos:pos + n] + data[pos + n:pos + n + 16]; pos += n + 16
        final = pos >= len(data)
        nonce = nonce_base + struct.pack("<Q", index)
        out.write(aes.decrypt(nonce, cipher, aad_base + bytes([1 if final else 0])))
        index += 1
    out.close()
    print("decrypted:", header.get("DatabaseName"), header.get("CreatedAtUtc"))


def records(path):
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)


def inspect(path):
    counts, order, cols, end, header = {}, [], {}, None, None
    cur = None
    for r in records(path):
        k = r["kind"]
        if k == "header": header = r
        elif k == "table":
            cur = r["schema"] + "." + r["name"]; counts[cur] = 0; order.append(cur); cols[cur] = r["columns"]
        elif k == "row": counts[cur] += 1
        elif k == "end": end = r
    if not header or not end:
        sys.exit("INCOMPLETE: header or end marker missing.")
    total = sum(counts.values())
    ok = end["rows"] == total and end["tables"] == len(order) == header["tableCount"]
    for t in order: print(f"{counts[t]:>9}  {t}")
    print(f"tables={len(order)} rows={total} end_marker_rows={end['rows']} -> {'OK' if ok else 'MISMATCH'}")
    if not ok: sys.exit(1)
    return counts, cols


def val(v):
    if isinstance(v, dict) and "bin" in v: return base64.b64decode(v["bin"])
    if isinstance(v, bool): return int(v)
    return v


def to_sqlite(path, out):
    con = sqlite3.connect(out)
    cur_t = None
    for r in records(path):
        if r["kind"] == "table":
            cur_t = r["name"]; cols = r["columns"]
            con.execute(f'DROP TABLE IF EXISTS "{cur_t}"')
            con.execute(f'CREATE TABLE "{cur_t}" (' + ", ".join(f'"{c}"' for c in cols) + ")")
            ins = f'INSERT INTO "{cur_t}" VALUES (' + ",".join("?" * len(cols)) + ")"
        elif r["kind"] == "row":
            con.execute(ins, [val(x) for x in r["v"]])
    con.commit(); con.close(); print("written", out)


def tsql_lit(v):
    if v is None: return "NULL"
    if isinstance(v, dict) and "bin" in v: return "0x" + base64.b64decode(v["bin"]).hex() if v["bin"] else "0x"
    if isinstance(v, bool): return "1" if v else "0"
    if isinstance(v, (int, float)): return repr(v)
    return "N'" + str(v).replace("'", "''") + "'"


def to_tsql(path, out):
    """T-SQL script. NOT tested against a real SQL Server (none available when written): run it on a scratch copy first."""
    w = open(out, "w", encoding="utf-8")
    w.write("-- Generated from a MiniERP logical backup. Run ONLY on an empty scratch database that already has the schema.\nSET NOCOUNT ON;\nBEGIN TRAN;\n")
    tables, cur, cols = [], None, ""

    def close():
        if cur:
            w.write(f"IF OBJECTPROPERTY(OBJECT_ID('{cur}'),'TableHasIdentity')=1 SET IDENTITY_INSERT {cur} OFF;\n")

    pending = []
    for r in records(path):
        if r["kind"] == "table":
            close()
            cur = f'[{r["schema"]}].[{r["name"]}]'; tables.append(cur); skip = {i for i, c in enumerate(r["columns"]) if c.lower() == "rowversion"}  # timestamp columns cannot be inserted
            keep = [i for i in range(len(r["columns"])) if i not in skip]
            cols = ", ".join(f"[{r['columns'][i]}]" for i in keep)
            pending.append(f"ALTER TABLE {cur} NOCHECK CONSTRAINT ALL;")
            w.write(f"-- {cur}\nIF OBJECTPROPERTY(OBJECT_ID('{cur}'),'TableHasIdentity')=1 SET IDENTITY_INSERT {cur} ON;\n")
        elif r["kind"] == "row":
            w.write(f"INSERT INTO {cur} ({cols}) VALUES (" + ", ".join(tsql_lit(r["v"][i]) for i in keep) + ");\n")
    close()
    for t in tables:
        w.write(f"ALTER TABLE {t} WITH CHECK CHECK CONSTRAINT ALL;\n")
    w.write("COMMIT;\n")
    w.close()
    print("written", out)


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) == 4 and a[0] == "decrypt": decrypt(a[1], a[2], a[3])
    elif len(a) == 2 and a[0] == "inspect": inspect(a[1])
    elif len(a) == 3 and a[0] == "sqlite": to_sqlite(a[1], a[2])
    elif len(a) == 3 and a[0] == "tsql": to_tsql(a[1], a[2])
    else: print(__doc__)
