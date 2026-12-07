#!/bin/sh
# Re-stamp local JS/CSS references in index.html so browsers always fetch the latest files after a deploy.
V=$(date +%Y%m%d%H%M%S)
sed -i -E "s#((src|href)=\"[A-Za-z0-9_-]+\.(js|css))(\?v=[0-9]+)?\"#\1?v=$V\"#g" index.html
grep -o '[A-Za-z0-9_-]*\.\(js\|css\)?v=[0-9]*' index.html | head -20
