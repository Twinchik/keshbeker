#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p mobile/artifacts
npm run mobile:sync:android

tasks=(assembleDebug)
apk_type=debug
apk_artifact=keshbeker-preview.apk
if [[ ${KESHBEKER_ANDROID_RELEASE:-0} == 1 ]]; then
  : "${KESHBEKER_RELEASE_KEYSTORE:?Missing Android release keystore}"
  : "${ANDROID_KEYSTORE_PASSWORD:?Missing Android keystore password}"
  : "${ANDROID_KEY_ALIAS:?Missing Android key alias}"
  : "${ANDROID_KEY_PASSWORD:?Missing Android key password}"
  : "${KESHBEKER_VERSION:?Missing release version}"
  : "${KESHBEKER_BUILD_NUMBER:?Missing build number}"
  tasks=(assembleRelease bundleRelease)
  apk_type=release
  apk_artifact="Keshbecker-v$KESHBEKER_VERSION.apk"
elif [[ ${KESHBEKER_BUILD_AAB:-0} == 1 ]]; then
  tasks+=(bundleRelease)
fi
(cd mobile/android && ./gradlew --no-daemon "${tasks[@]}") 2>&1 | tee mobile/artifacts/android-build.log
apk="mobile/android/app/build/outputs/apk/$apk_type/app-$apk_type.apk"
bundle=mobile/android/app/build/outputs/bundle/release/app-release.aab
test -s "$apk"
zipinfo -1 "$apk" | awk '
  $0=="assets/public/index.html" { html=1 }
  $0=="assets/public/css/style.css" { css=1 }
  END { exit !(html && css) }
'
if [[ $apk_type == release ]]; then
  sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Missing Android SDK location}}
  tools="$sdk/build-tools/${KESHBEKER_BUILD_TOOLS_VERSION:-36.0.0}"
  "$tools/apksigner" verify "$apk"
  manifest=$("$tools/aapt" dump badging "$apk")
  expected="name='dev.keshbeker.preview' versionCode='$KESHBEKER_BUILD_NUMBER' versionName='$KESHBEKER_VERSION'"
  [[ $manifest == *"$expected"* ]]
  # jarsigner's non-strict mode accepts a locally trusted/self-signed upload key.
  LC_ALL=C jarsigner -verify "$bundle" | grep -Fxq 'jar verified.'
  cp "$bundle" "mobile/artifacts/Keshbecker-v$KESHBEKER_VERSION.aab"
elif [[ ${KESHBEKER_BUILD_AAB:-0} == 1 ]]; then
  cp "$bundle" mobile/artifacts/keshbeker-unsigned.aab
fi
cp "$apk" "mobile/artifacts/$apk_artifact"
