"""Run one private, in-process service for the activity and scheduled check-ins."""

import os
import queue
import socket
import threading
import time

_running = None


def stop():
    global _running
    if _running:
        server, thread = _running
        server.should_exit = True
        thread.join(10)
        if thread.is_alive():
            raise RuntimeError("Server busy")
        _running = None


def start(data, assets, token, moss, azure, region, timezone):
    global _running
    os.environ.update(
        LM_PACKAGED="1",
        LM_TOKEN=token,
        LM_DATA=data,
        LM_UI=assets,
        MOSS_API_KEY=moss,
        AZURE_SPEECH_KEY=azure,
        AZURE_SPEECH_REGION=region,
        TZ=timezone,
    )
    if hasattr(time, "tzset"):
        time.tzset()
    from linguamate import main

    result = queue.Queue()

    def serve():
        try:
            main(lambda url, server: result.put((url, server)), mobile=True)
        except Exception as exc:
            result.put(exc)

    thread = threading.Thread(target=serve, daemon=True)
    thread.start()
    url = result.get(timeout=25)
    if isinstance(url, Exception):
        raise url
    url, server = url
    _running = server, thread
    for _ in range(150):
        if not thread.is_alive():
            break
        try:
            with socket.create_connection(("127.0.0.1", int(url.rsplit(":", 1)[1])), timeout=0.3):
                return url
        except OSError:
            time.sleep(0.1)
    raise RuntimeError("Local service failed to start")
