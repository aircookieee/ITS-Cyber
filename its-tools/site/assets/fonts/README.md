# Fonts

Both fonts are under the SIL Open Font License (the `-OFL.txt` files), cut
down with fontTools to the characters the site uses: Basic Latin, Latin-1
(Italian accents included), general punctuation, arrows and the minus sign.

- `cascadia-mono.woff2`: Cascadia Mono from microsoft/cascadia-code, all
  weights (variable), plus box drawing.
- `m-plus-rounded-1c-500.woff2`: M PLUS Rounded 1c Medium from google/fonts
  (`ofl/mplusrounded1c/MPLUSRounded1c-Medium.ttf`).

If a page starts using a character outside these ranges, rebuild from the
original files:

```sh
pip install fonttools brotli
U="U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+2010-2027,U+2030-203A,U+20AC,U+2190-2199,U+2212,U+27F5-27F7"
pyftsubset MPLUSRounded1c-Medium.ttf --unicodes="$U" --layout-features='*' --flavor=woff2 --output-file=m-plus-rounded-1c-500.woff2
pyftsubset CascadiaMono.ttf --unicodes="$U,U+2500-257F" --layout-features='*' --flavor=woff2 --output-file=cascadia-mono.woff2
```
