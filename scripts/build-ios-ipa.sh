#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

: "${KESHBEKER_VERSION:?Set the approved X.Y.Z version}"
: "${KESHBEKER_BUILD_NUMBER:?Set the matching build number}"
: "${KESHBEKER_IOS_TEAM:?Set the approved Apple Developer team identifier}"
: "${KESHBEKER_IOS_BUNDLE_ID:?Set the approved bundle identifier}"
: "${KESHBEKER_IOS_EXPORT_OPTIONS:?Set an absolute path to the private ExportOptions.plist}"
[[ $KESHBEKER_IOS_EXPORT_OPTIONS == /* && -r $KESHBEKER_IOS_EXPORT_OPTIONS ]]

npm run mobile:sync:ios
output="$PWD/mobile/artifacts/ios-device"
mkdir -p "$output"
xcodebuild -project mobile/ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$output/Keshbecker.xcarchive" \
  "DEVELOPMENT_TEAM=$KESHBEKER_IOS_TEAM" "PRODUCT_BUNDLE_IDENTIFIER=$KESHBEKER_IOS_BUNDLE_ID" \
  "MARKETING_VERSION=$KESHBEKER_VERSION" "CURRENT_PROJECT_VERSION=$KESHBEKER_BUILD_NUMBER" archive
xcodebuild -exportArchive -archivePath "$output/Keshbecker.xcarchive" \
  -exportOptionsPlist "$KESHBEKER_IOS_EXPORT_OPTIONS" -exportPath "$output"
