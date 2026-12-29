#!/usr/bin/env bash
# Run in mobile-prototype after assembling the ARM64 release, with a private
# output directory. Never stage the keystore or Gradle project.
set -euo pipefail
umask 077
: "${ANDROID_HOME:?}" "${YUMMY_KEYSTORE:?}" "${YUMMY_PASSWORD_FILE:?}" "${YUMMY_KEY_ALIAS:?}"
tools="$ANDROID_HOME/build-tools/36.0.0"
out=${1:?Supply an empty directory outside this repository}
version=$(node -p "require('./app.json').expo.version")
code=$(node -p "require('./app.json').expo.android.versionCode")
base="Yummy-Rater-$version-ARM64.apk"
apk="$out/$base"
test -d "$out" && test ! -e "$apk" || exit 1
case "$(realpath "$out")/" in "$(git rev-parse --show-toplevel)"/*) exit 1;; esac
"$tools/apksigner" sign --ks "$YUMMY_KEYSTORE" --ks-key-alias "$YUMMY_KEY_ALIAS" \
  --ks-pass "file:$YUMMY_PASSWORD_FILE" --v4-signing-enabled false --out "$apk" \
  android/app/build/outputs/apk/release/app-release.apk
verified=$("$tools/apksigner" verify --verbose --print-certs "$apk")
grep -q 'v2 scheme .*: true' <<< "$verified"
grep -q 'v3 scheme .*: true' <<< "$verified"
grep -F 'certificate SHA-256 digest: 8605183325a45940933cbce4dc9ea10369fd80ddc17529fcea1dd34b74d4abe8' <<< "$verified"
"$tools/zipalign" -c -P 16 4 "$apk"
manifest=$("$tools/aapt" dump badging "$apk")
grep -F "package: name='app.yummyrater.prototype' versionCode='$code' versionName='$version'" <<< "$manifest"
grep -Fx "native-code: 'arm64-v8a'" <<< "$manifest"
if grep -E 'android.permission.(RECORD_AUDIO|WRITE_EXTERNAL_STORAGE|READ_EXTERNAL_STORAGE|SYSTEM_ALERT_WINDOW)' <<< "$manifest"; then exit 1; fi
cd "$out"
sha256sum "$base" | tee "$base.sha256"
