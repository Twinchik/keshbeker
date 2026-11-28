#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p mobile/artifacts
npm run mobile:sync:android

tasks=(assembleDebug)
if [[ ${KESHBEKER_BUILD_AAB:-0} == 1 ]]; then tasks+=(bundleRelease); fi
(cd mobile/android && ./gradlew --no-daemon "${tasks[@]}") 2>&1 | tee mobile/artifacts/android-build.log
apk=mobile/android/app/build/outputs/apk/debug/app-debug.apk
test -s "$apk"
zipinfo -1 "$apk" | awk '
  $0=="assets/public/index.html" { html=1 }
  $0=="assets/public/css/style.css" { css=1 }
  END { exit !(html && css) }
'
cp "$apk" mobile/artifacts/keshbeker-preview.apk
if [[ ${KESHBEKER_BUILD_AAB:-0} == 1 ]]; then
  cp mobile/android/app/build/outputs/bundle/release/app-release.aab mobile/artifacts/keshbeker-unsigned.aab
fi
