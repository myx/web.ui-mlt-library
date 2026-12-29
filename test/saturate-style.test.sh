#!/usr/bin/env bash
## saturate-style.test.sh -- holds styles/saturate-style.awk on small rules and on every built style. Exit 0 with every case passed, 1 with one failed.
LC_COLLATE=C ; export LC_COLLATE
cd "$( dirname "$0" )/.." || exit 2
failedCount=0
saturate(){ ## percent, style on stdin
	STYLE_SATURATION="$1" awk -f styles/saturate-style.awk
}
assertSame(){ ## what is asserted, got, want
	[ "$2" = "$3" ] && { echo "PASS $1" ; return 0 ; }
	echo "FAIL $1"$'\n'"  got:  $2"$'\n'"  want: $3"
	failedCount=$(( failedCount + 1 ))
}
## the wanted values were worked out apart from the program, by the formula of relative luminance
assertSame "nothing is left of a colour at 0, and its brightness stays" "$( saturate 0 <<< 'a { background-color: #f00; border-color: #00ff00; }' )" 'a { background-color: #7f7f7f; border-color: #dcdcdc; }'
assertSame "a part of a colour is left" "$( saturate 50 <<< 'a { background-color: #ff0000; }' )" 'a { background-color: #cc5c5c; }'
assertSame "a grey stays the grey it is, and an alpha stays" "$( saturate 17 <<< 'a { background-color: #777; border-color: #ff000080; }' | sed 's/#[0-9a-f]*80;/#colour80;/' )" 'a { background-color: #777777; border-color: #colour80; }'
keptRules='a { color: #f00; --tone-person-ink: #325; --ui-title: #34c; --ui-ok: #14663f; --ui-bad-back: #ffd9d6; --tone-danger: #fcc; } screen.error { --ui-back: #b22; } /* #f00; b: #f00 */'
assertSame "a text, a state, a danger and a comment stay as they are" "$( saturate 0 <<< "$keptRules" )" "$keptRules"
assertSame "a rule after a state, on its line, is not taken for one" "$( saturate 0 <<< 'screen.error { --ui-back: #b22; } a { --ui-back: #f00; }' )" 'screen.error { --ui-back: #b22; } a { --ui-back: #7f7f7f; }'
for styleFile in src/mlt261-styles/mlt-style-*.css ; do
	styleName="${styleFile##*/}"
	assertSame "$styleName changes in its colours alone" "$( saturate 17 < "$styleFile" | sed -E 's/#[0-9a-fA-F]+/#/g' )" "$( sed -E 's/#[0-9a-fA-F]+/#/g' "$styleFile" )"
	assertSame "$styleName has no colour left in its pane and its pick at 0" "$( saturate 0 < "$styleFile" | grep -oE -- '--ui-(pick|pane): light-dark\(#[0-9a-f]+' | sed 's/.*#//' | awk '{ greyCount += substr($0, 1, 2) == substr($0, 3, 2) && substr($0, 1, 2) == substr($0, 5, 2); } END { print ( NR > 0 ), NR - greyCount; }' )" "1 0"
done
exit $(( failedCount > 0 ))
