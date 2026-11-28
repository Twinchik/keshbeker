#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p mobile/artifacts
npm run mobile:sync:ios

xcodebuild -project mobile/ios/App/App.xcodeproj -scheme App -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$PWD/mobile/artifacts/ios-build" \
  CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=- build \
  2>&1 | tee mobile/artifacts/ios-build.log

app=mobile/artifacts/ios-build/Build/Products/Release-iphonesimulator/App.app
test -s "$app/public/index.html"
test -s "$app/public/css/style.css"
codesign --verify "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" mobile/artifacts/keshbeker-simulator.zip
