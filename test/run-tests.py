#!/usr/bin/env python3
## run-tests.py [<page>...] -- runs the test pages of this folder in the WebKit of macOS, with nothing to install, and prints one line a page and every failed test.
## With no page it runs them all. A page may carry a query: `forms.html?library=../src/copy`. Exit 0 with every test passed, 1 with one failed, 2 where a page did not finish.

import functools
import glob
import http.server
import os
import subprocess
import sys
import threading

testFolder = os.path.dirname(os.path.abspath(__file__))


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *messageParts):
        pass


class PageServer(http.server.ThreadingHTTPServer):
    ## a page opens many files at once, and the 5 waiting connections of the default refuse some of them
    request_queue_size = 128


pageServer = PageServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=os.path.dirname(testFolder)))
threading.Thread(target=pageServer.serve_forever, daemon=True).start()
exitStatus = 0
for pageName in sys.argv[1:] or sorted(os.path.basename(pagePath) for pagePath in glob.glob(os.path.join(testFolder, "*.html"))):
    pageRun = subprocess.run(["osascript", "-l", "JavaScript", os.path.join(testFolder, "run-page.js"), "http://127.0.0.1:%d/test/%s" % (pageServer.server_port, pageName)], capture_output=True, text=True)
    pageResult, *reportLines = pageRun.stdout.splitlines() or ["UNFINISHED"]
    failedLines = [reportLine for reportLine in reportLines if reportLine.startswith("FAIL")]
    ## a page that passed no test has proven nothing
    if pageResult == "PASS" and not reportLines:
        pageResult = "UNFINISHED"
    print("%s %s: %d passed, %d failed" % (pageResult, pageName, len(reportLines) - len(failedLines), len(failedLines)), flush=True)
    for reportLine in failedLines + pageRun.stderr.splitlines():
        print("  " + reportLine)
    exitStatus = max(exitStatus, {"PASS": 0, "FAIL": 1}.get(pageResult, 2))
sys.exit(exitStatus)
