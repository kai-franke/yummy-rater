#!/usr/bin/env bash
# Run in mobile-prototype after assembling the ARM64 release, with a private
# output directory. Never stage the keystore or Gradle project.
set -euo pipefail
umask 077
: "${ANDROID_HOME:?}" "${YUMMY_KEYSTORE:?}" "${YUMMY_PASSWORD_FILE:?}" "${YUMMY_KEY_ALIAS:?}"
tools="$ANDROID_HOME/build-tools/36.0.0"
out=${1:?Supply an empty directory outside this repository}
# Require a positive choice; a staged configured build must never silently sign as demo.
expected=${2:?Specify demo, configured or configured-stable}
[[ $# -eq 2 ]] || exit 1
unsigned=android/app/build/outputs/apk/release/app-release.apk
unzip -p "$unsigned" assets/index.android.bundle |
  node --env-file-if-exists=.env.local scripts/verify-build.mjs "$expected" --android-stdin
version=$(node -p "require('./app.json').expo.version")
code=$(node -p "require('./app.json').expo.android.versionCode")
base="Yummy-Rater-$version-ARM64.apk"
apk="$out/$base"
test -d "$out" && test ! -e "$apk" || exit 1
case "$(realpath "$out")/" in "$(git rev-parse --show-toplevel)"/*) exit 1;; esac
"$tools/apksigner" sign --ks "$YUMMY_KEYSTORE" --ks-key-alias "$YUMMY_KEY_ALIAS" \
  --ks-pass "file:$YUMMY_PASSWORD_FILE" --v4-signing-enabled false --out "$apk" \
  "$unsigned"
verified=$("$tools/apksigner" verify --verbose --print-certs "$apk")
grep -q 'v2 scheme .*: true' <<< "$verified"
grep -q 'v3 scheme .*: true' <<< "$verified"
grep -F 'certificate SHA-256 digest: 8605183325a45940933cbce4dc9ea10369fd80ddc17529fcea1dd34b74d4abe8' <<< "$verified"
"$tools/zipalign" -c -P 16 4 "$apk"
manifest=$("$tools/aapt" dump badging "$apk")
grep -F "package: name='app.yummyrater.prototype' versionCode='$code' versionName='$version'" <<< "$manifest"
grep -Fx "native-code: 'arm64-v8a'" <<< "$manifest"
node "$(dirname "$0")/media-permissions.mjs" <<< "$manifest"
cd "$out"
sha256sum "$base" | tee "$base.sha256"
