#!/bin/sh
# Cloudflare Pages build command (output directory: dist). Copies everything the site serves into dist/ and leaves the
# working files out (i18n/ sources, scripts/, tests/, functions/ — Pages builds Functions from functions/ at the root).
set -e
rm -rf dist
mkdir dist
tar --exclude=./dist --exclude=./.git --exclude=./.github --exclude=./node_modules --exclude='*/node_modules' \
    --exclude=./functions --exclude=./i18n --exclude=./scripts --exclude=./tests --exclude=./grok-handoff \
    -cf - . | tar -xf - -C dist
# This domain carries no Raptive ads: take their head tag and the health tag out of every page in the build.
find dist -name '*.html' -exec sed -i -e 's#<!-- Raptive Head Tag Manual -->.*<!-- End of Raptive Head Tag -->##' -e '/<meta name="health-directed-treatment"[^>]*>/d' {} +
echo "pages-dist: Raptive tag removed, $(grep -rl 'adthrive' dist --include='*.html' | wc -l) pages still mention adthrive"
# The home page leads with the readings (scripts/home.js).
node scripts/home.js dist
# The About page describes the readings site (scripts/about.js).
node scripts/about.js dist
# The site's name is 12 Step Reflections, and its menu carries no meeting items (scripts/brand.js).
node scripts/brand.js dist
# Every page here names 12stepreflections.com; the meeting finder stays at recoverystarts.com (scripts/own-domain.js).
node scripts/own-domain.js dist
echo "pages-dist: $(find dist -type f | wc -l) files in dist/"
