#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p mobile/artifacts
npm run mobile:sync:ios

version_settings=()
if [[ -n ${KESHBEKER_VERSION:-} ]]; then
  : "${KESHBEKER_BUILD_NUMBER:?Missing iOS build number}"
  version_settings=("MARKETING_VERSION=$KESHBEKER_VERSION" "CURRENT_PROJECT_VERSION=$KESHBEKER_BUILD_NUMBER")
fi

xcodebuild -project mobile/ios/App/App.xcodeproj -scheme App -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$PWD/mobile/artifacts/ios-build" \
  CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=- ${version_settings[@]+"${version_settings[@]}"} build \
  2>&1 | tee mobile/artifacts/ios-build.log

app=mobile/artifacts/ios-build/Build/Products/Release-iphonesimulator/App.app
test -s "$app/public/index.html"
test -s "$app/public/css/style.css"
codesign --verify "$app"
if [[ -n ${KESHBEKER_VERSION:-} ]]; then
  test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Info.plist")" = "$KESHBEKER_VERSION"
  test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleVersion' "$app/Info.plist")" = "$KESHBEKER_BUILD_NUMBER"
fi
ditto -c -k --sequesterRsrc --keepParent "$app" mobile/artifacts/keshbeker-simulator.zip
