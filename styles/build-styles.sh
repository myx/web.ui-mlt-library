#!/usr/bin/env bash
## build-styles.sh -- joins the parts of each style in `styles.list` (a name, then its folders in `source`) into one file, `src/mlt261-styles/mlt-style-<name>.css`.
set -e
cd "$( dirname "$0" )"
while read -r styleName partFolders ; do
	(
		styleFile="../src/mlt261-styles/mlt-style-$styleName.css"
		builtFile="$( mktemp "$styleFile.XXXXXX" )"
		trap 'rm -f -- "$builtFile"' EXIT
		cat source/header.css > "$builtFile"
		for partFolder in $partFolders ; do
			cat "source/$partFolder"/*.css >> "$builtFile"
		done
		chmod 644 "$builtFile"
		mv -f -- "$builtFile" "$styleFile"
	)
done < styles.list
