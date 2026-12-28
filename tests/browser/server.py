"""The game's files for the browser tests: python3 tests/browser/server.py <port>

Python's own server lets five connections wait and turns the next one away without a word. The browser then tries
again after one, three and seven seconds. A page asks for more than five files at once, so on a busy machine some
test always waited in vain for a file that nobody had been asked for.
"""
import http.server
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256


# Without an address, Python first looks for the name of the computer, and a Mac can wait long for that.
http.server.test(http.server.SimpleHTTPRequestHandler, Server, port=int(sys.argv[1]), bind="127.0.0.1")
