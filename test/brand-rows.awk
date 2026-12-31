## brand-rows.awk -- takes nothing, and gives the brands that brand-style.test.sh compares: back, front, pane and ink a line, `-` for one left out.
## The greys and the blues go through both limits of brightness step by step, and the last rows stand close to a limit.
BEGIN {
	for (partLevel = 0; partLevel < 256; partLevel++) {
		greyCode = sprintf("#%02X%02x%02x", partLevel, partLevel, partLevel);
		blueCode = sprintf("#%02x%02x%02x", partLevel * 7 % 256, partLevel, 255 - partLevel);
		print greyCode, blueCode, blueCode, "-";
		print "-", greyCode, greyCode, blueCode;
		print blueCode, "-", "-", greyCode;
	}
	print "#767676", "#949494", "#777777", "#757575";
	print "#757675", "-", "#757675", "-";
	print "-", "-", "-", "#224466";
	print "-", "#ffee00", "-", "-";
}
