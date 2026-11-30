# Run:  python server.py   then open http://127.0.0.1:5000
import http.server, socketserver, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
PORT = 5000
class H(http.server.SimpleHTTPRequestHandler):
    pass
with socketserver.TCPServer(("127.0.0.1", PORT), H) as s:
    print(f"Running at http://127.0.0.1:{PORT}  (Ctrl+C to stop)")
    s.serve_forever()
