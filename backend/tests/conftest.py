import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest


class ModelServer:
    """Server HTTP lokal pengganti penyedia model. Setiap permintaan memakai satu balasan dari daftar."""

    def __init__(self) -> None:
        self.requests: list[tuple[dict, dict]] = []
        self.replies: list = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                outer.requests.append((dict(self.headers), body))
                try:
                    outer.replies.pop(0)(self)
                except (BrokenPipeError, ConnectionResetError):
                    pass  # klien sudah berhenti menunggu

        self._http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self._http.server_port}/"
        threading.Thread(target=self._http.serve_forever, args=(0.01,), daemon=True).start()

    def close(self) -> None:
        self._http.shutdown()
        self._http.server_close()

    @staticmethod
    def raw(body: bytes, status: int = 200, length: int | None = None):
        def send(handler):
            handler.send_response(status)
            handler.send_header("Content-Length", str(len(body) if length is None else length))
            handler.end_headers()
            handler.wfile.write(body)
        return send

    @classmethod
    def answer(cls, content, finish: str = "stop", usage=(10, 5)):
        return cls.raw(json.dumps({
            "choices": [{"message": {"content": content}, "finish_reason": finish}],
            "usage": {"prompt_tokens": usage[0], "completion_tokens": usage[1]},
        }).encode())


@pytest.fixture
def model_server():
    server = ModelServer()
    yield server
    server.close()
