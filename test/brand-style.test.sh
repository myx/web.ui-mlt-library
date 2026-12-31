#!/usr/bin/env bash
## brand-style.test.sh -- holds styles/brand-style.awk on what src/mlt261-styles/brand.js gives for the same colours. Exit 0 with every case passed, 1 with one failed.
LC_COLLATE=C ; export LC_COLLATE
cd "$( dirname "$0" )/.." || exit 2
failedCount=0
assertSame(){ ## what is asserted, got, want
	[ "$2" = "$3" ] && { echo "PASS $1" ; return 0 ; }
	echo "FAIL $1"$'\n'"  got:  $2"$'\n'"  want: $3"
	failedCount=$(( failedCount + 1 ))
}
assertSame "a style with no colour of a brand stays as it is" "$( awk -f styles/brand-style.awk <<< 'a { color: red; }' )" 'a { color: red; }'
assertSame "the rule stands behind the style" "$( BRAND_PANE="#ffee00" awk -f styles/brand-style.awk <<< 'a { color: red; }' )" $'a { color: red; }\n:root { --ui-pane: #ffee00; --ui-pane-ink: #000000; --ui-pane-stripe: #fff129; }'

## back, front, pane and ink of each brand, `-` for one left out. The greys and the blues go through both limits of brightness, step by step
brandRows="$( awk 'BEGIN {
	for (partLevel = 0; partLevel < 256; partLevel++) {
		greyCode = sprintf("#%02X%02x%02x", partLevel, partLevel, partLevel);
		blueCode = sprintf("#%02x%02x%02x", partLevel * 7 % 256, partLevel, 255 - partLevel);
		print greyCode, blueCode, blueCode, "-" ; print "-", greyCode, greyCode, blueCode ; print blueCode, "-", "-", greyCode ;
	}
	print "#767676", "#949494", "#777777", "#757575" ; print "#757675", "-", "#757675", "-" ; print "-", "-", "-", "#224466" ; print "-", "#ffee00", "-", "-" ;
}' )"
gotRules="$( while read -r brandBack brandFront brandPane brandInk ; do
	BRAND_BACK="${brandBack#-}" BRAND_FRONT="${brandFront#-}" BRAND_PANE="${brandPane#-}" BRAND_INK="${brandInk#-}" awk -f styles/brand-style.awk < /dev/null
done <<< "$brandRows" )"
wantedRules="$( BRAND_ROWS="$brandRows" osascript -l JavaScript test/brand-rules.js "$PWD/src/mlt261-styles/brand.js" )" || { echo "FAIL brand.js gives no rules" ; exit 1 ; }
assertSame "there are rules to compare" "$(( $( printf '%s\n' "$wantedRules" | wc -l ) > 700 ))" "1"
assertSame "each brand has the properties that the script would set" "$( diff <( printf '%s\n' "$gotRules" ) <( printf '%s\n' "$wantedRules" ) | head -6 )" ""
exit $(( failedCount > 0 ))
