"""Tiny HTTP stub for the self-test: answers /health/*, the setup status and a fake web page. NOT the real ERP."""
import http.server, json, sys
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        ct = "application/json"
        if self.path.startswith("/health/"): body = b"Healthy"
        elif self.path.startswith("/api/v1/setup/status"): body = json.dumps({"requiresSetup": False, "tokenRequired": False}).encode()
        else: body = b"<!doctype html><html><body>fake web</body></html>"; ct = "text/html"
        self.send_response(200); self.send_header("Content-Type", ct); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
