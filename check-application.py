#!/usr/bin/env python3
## check-application.py [--leave-out <script>]... <folder or script>... -- prints each element that the scripts of an application make by hand while MLT has a control for it, as `<script>:<line> <element>: <control>`.
## A line that needs an element of its own says why, in a comment: `// mlt-own: <reason>`. Folders named as those of MLT, and pages, are not read.
## `--leave-out` takes the name that a script is shown by, for one of another maker or one that runs with no library.
## Exit 0 with none found, 1 with one, 2 where there was no script to read or none of a name that is left out.

import argparse
import glob
import os
import re
import sys

projectFolder = os.path.dirname(os.path.abspath(__file__))
controlByElement = {
    "a": "linkNode",
    "button": "buttonNode",
    "details": "SectionList, or a block that folds",
    "dialog": "ScreenModal",
    "iframe": "frameNode",
    "img": "pictureNode",
    "input": "a field of a form, or FindBox",
    "net-line": "Plane.showLine",
    "select": "a field of a form",
    "table": "the block `table`, or RecordTable",
    "textarea": "a field of a form",
    "time": "valueNode",
    "video": "the block `video`",
}
madeElement = re.compile(r"\b(?:el|createElement)\(\s*[\"'`]([a-z][a-z0-9-]*)[\"'`]|<([a-z][a-z0-9-]*)(?=[\s/>][^&|;(){}]*>)")


def read_text(filePath):
    with open(filePath, encoding="utf-8") as readFile:
        return readFile.read()


## an element that a guide names is there for an application to write
guideText = "".join(map(read_text, glob.glob(os.path.join(projectFolder, "docs/*.md")) + [os.path.join(projectFolder, "README.md")]))
guideElements = set(re.findall(r"[`<]([a-z][a-z0-9]*-[a-z0-9-]+)", guideText))
for scriptPath in glob.glob(os.path.join(projectFolder, "src/**/*.js"), recursive=True):
    for calledName, _ in madeElement.findall(read_text(scriptPath)):
        if "-" in calledName and calledName not in guideElements:
            controlByElement.setdefault(calledName, "MLT draws this itself")

argumentReader = argparse.ArgumentParser(usage="check-application.py [--leave-out <script>]... <folder or script>...")
argumentReader.add_argument("--leave-out", action="append", default=[])
argumentReader.add_argument("givenPaths", nargs="*")
givenArguments = argumentReader.parse_args()
libraryFolders = set(os.listdir(os.path.join(projectFolder, "src")))
## each script with the name it is shown by
scriptRows = []
for givenPath in givenArguments.givenPaths:
    if os.path.isfile(givenPath):
        scriptRows.append((os.path.basename(givenPath), givenPath))
    for folderPath, folderNames, fileNames in os.walk(givenPath):
        folderNames[:] = [folderName for folderName in folderNames if folderName not in libraryFolders and not folderName.startswith(".")]
        scriptRows += [(os.path.relpath(os.path.join(folderPath, fileName), givenPath), os.path.join(folderPath, fileName)) for fileName in fileNames if fileName.endswith(".js")]
unknownNames = set(givenArguments.leave_out) - {shownName for shownName, _ in scriptRows}
if scriptRows and unknownNames:
    print("check-application.py: no script %s to leave out" % ", ".join(sorted(unknownNames)), file=sys.stderr)
    sys.exit(2)
scriptRows = [scriptRow for scriptRow in scriptRows if scriptRow[0] not in givenArguments.leave_out]
if not scriptRows:
    print("check-application.py: no script to read, give the folder of an application", file=sys.stderr)
    sys.exit(2)
foundLines = []
for shownName, scriptPath in sorted(scriptRows):
    scriptText = read_text(scriptPath)
    scriptLines = scriptText.split("\n")
    lineNumber, countedEnd = 1, 0
    for elementMatch in madeElement.finditer(scriptText):
        lineNumber += scriptText.count("\n", countedEnd, elementMatch.start())
        countedEnd = elementMatch.start()
        elementName = elementMatch[1] or elementMatch[2]
        if elementName in controlByElement and not re.search(r"\bmlt-own:\s*\w", scriptLines[lineNumber - 1]):
            foundLines.append("  %s:%d %s: %s" % (shownName, lineNumber, elementName, controlByElement[elementName]))
print("%s %d element%s made by hand, %d script%s" % ("FAIL" if foundLines else "PASS", len(foundLines), "" if len(foundLines) == 1 else "s", len(scriptRows), "" if len(scriptRows) == 1 else "s"))
print("\n".join(foundLines), end="\n" if foundLines else "")
sys.exit(1 if foundLines else 0)
