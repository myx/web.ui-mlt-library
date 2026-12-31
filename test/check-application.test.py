#!/usr/bin/env python3
## check-application.test.py -- runs check-application.py on small applications that it writes.
## Run by run-tests.py. The first line is PASS or FAIL, then comes a line a case. `CHECK_APPLICATION=<file>` runs the cases on another copy of the program.

import os
import shutil
import subprocess
import sys

testFolder = os.path.dirname(os.path.abspath(__file__))
checkFile = os.environ.get("CHECK_APPLICATION", os.path.join(os.path.dirname(testFolder), "check-application.py"))
## `*.tmp` is in no repository
workFolder = os.path.join(testFolder, "check-application.tmp")
reportLines = []


def check_equal(actualValue, expectedValue, checkedMatter):
    if actualValue != expectedValue:
        raise AssertionError("%s: expected %r, got %r" % (checkedMatter, expectedValue, actualValue))


## the status, the lines and the errors of a run over an application of these files
def check_files(fileTexts, *givenOptions):
    shutil.rmtree(workFolder, ignore_errors=True)
    os.makedirs(workFolder)
    for fileName, fileText in fileTexts.items():
        os.makedirs(os.path.dirname(os.path.join(workFolder, fileName)), exist_ok=True)
        with open(os.path.join(workFolder, fileName), "w", encoding="utf-8") as writtenFile:
            writtenFile.write(fileText)
    checkRun = subprocess.run([sys.executable, "-B", checkFile, *givenOptions, workFolder], capture_output=True, text=True)
    return checkRun.returncode, checkRun.stdout.splitlines(), checkRun.stderr


def an_element_with_a_control_is_named_with_it():
    for scriptText, expectedLine in (
        ('const nameNode = 1;\nel("button", { type: "button" });\n', "shop.js:2 button: buttonNode"),
        ("document.createElement('a');\n", "shop.js:1 a: linkNode"),
        ("el(`img`);\n", "shop.js:1 img: pictureNode"),
        ('el( "iframe" );\n', "shop.js:1 iframe: frameNode"),
        ("html`<p><select></select></p>`;\n", "shop.js:1 select: a field of a form"),
        ('el("net-line");\n', "shop.js:1 net-line: Plane.showLine"),
    ):
        exitStatus, shownLines, _ = check_files({"shop.js": scriptText})
        check_equal((exitStatus, shownLines), (1, ["FAIL 1 element made by hand, 1 script", "  " + expectedLine]), scriptText)


def an_element_that_the_library_draws_is_named():
    exitStatus, shownLines, _ = check_files({"shop.js": 'el("menu-title", null, "Shop");\n'})
    check_equal((exitStatus, shownLines[1:]), (1, ["  shop.js:1 menu-title: MLT draws this itself"]), "a part of a menu")


def each_of_a_line_is_named_in_every_script():
    exitStatus, shownLines, _ = check_files({"shop.js": 'el("button", null, el("img")); el("button");\n', "parts/cart.js": 'el("input");\n'})
    check_equal((exitStatus, shownLines), (1, ["FAIL 4 elements made by hand, 2 scripts", "  parts/cart.js:1 input: a field of a form, or FindBox", "  shop.js:1 button: buttonNode", "  shop.js:1 img: pictureNode", "  shop.js:1 button: buttonNode"]), "two scripts")


def an_element_over_several_lines_is_named_by_its_first():
    exitStatus, shownLines, _ = check_files({"shop.js": 'const rowNode = 1;\nel(\n\t"button",\n\t{ type: "button" });\nhtml`<select\n\tname="size"></select>`;\n'})
    check_equal((exitStatus, shownLines[1:]), (1, ["  shop.js:2 button: buttonNode", "  shop.js:5 select: a field of a form"]), "a call and a tag")


def what_an_application_may_write_passes():
    exitStatus, shownLines, _ = check_files({
        "shop.js": 'el("p", null, el("b"), el("shop-shelf"), el("view-commands", null, buttonNode("add", "add")), el("index-list"));\nconst model = panel("button");\nif (countA <a && b> 1) { }\nconst isLess = countA <a ? () => 1 : 2;\n',
        "index.html": '<button class="button-close" data-i="close" mlt-click></button>\n',
    })
    check_equal((exitStatus, shownLines), (0, ["PASS 0 elements made by hand, 1 script"]), "texts, own elements, elements of the guides, a page")


def a_line_with_its_reason_passes():
    check_equal(check_files({"shop.js": 'el("input", { type: "range" }); // mlt-own: a kind of field\n'})[0], 0, "with a reason")
    check_equal(check_files({"shop.js": 'el("input", { type: "range" }); // mlt-own:\n'})[0], 1, "with none")


def the_libraries_beside_the_scripts_are_not_read():
    exitStatus, shownLines, _ = check_files({"shop.js": 'el("p");\n', "mlt261/menu.js": 'el("button");\n', "mlt261-forms/form.js": 'el("input");\n'})
    check_equal((exitStatus, shownLines), (0, ["PASS 0 elements made by hand, 1 script"]), "a copy of MLT")


def a_script_that_is_left_out_is_not_read():
    fileTexts = {"shop.js": 'el("p");\n', "cart.js": 'el("input");\n', "maker/sign-in.js": 'el("iframe");\n', "maker/cart.js": 'el("a");\n'}
    exitStatus, shownLines, _ = check_files(fileTexts, "--leave-out", "maker/sign-in.js", "--leave-out", "cart.js")
    check_equal((exitStatus, shownLines), (1, ["FAIL 1 element made by hand, 2 scripts", "  maker/cart.js:1 a: linkNode"]), "two of four, by the names they are shown by")
    exitStatus, _, errorText = check_files(fileTexts, "--leave-out", "sign-in.js")
    check_equal((exitStatus, "sign-in.js" in errorText, "Traceback" in errorText), (2, True, False), "a name that no script has")


def a_check_that_reads_nothing_fails():
    exitStatus, _, errorText = check_files({"index.html": "<p></p>\n"})
    check_equal((exitStatus, "no script" in errorText), (2, True), "a folder with no script")
    checkRun = subprocess.run([sys.executable, "-B", checkFile], capture_output=True, text=True)
    check_equal((checkRun.returncode, "Traceback" in checkRun.stderr), (2, False), "no folder given")


try:
    for testCase in (an_element_with_a_control_is_named_with_it, an_element_that_the_library_draws_is_named, each_of_a_line_is_named_in_every_script, an_element_over_several_lines_is_named_by_its_first, what_an_application_may_write_passes, a_line_with_its_reason_passes, the_libraries_beside_the_scripts_are_not_read, a_script_that_is_left_out_is_not_read, a_check_that_reads_nothing_fails):
        try:
            testCase()
            reportLines.append("PASS " + testCase.__name__.replace("_", " "))
        except Exception as caseError:
            reportLines.append("FAIL %s: %s" % (testCase.__name__.replace("_", " "), " ".join(str(caseError).split())))
finally:
    shutil.rmtree(workFolder, ignore_errors=True)
print("\n".join(["FAIL" if any(reportLine.startswith("FAIL") for reportLine in reportLines) else "PASS", *reportLines]))
