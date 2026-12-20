#!/usr/bin/env bash
# Yachaq — toolchain doctor.
#
# Verifies that this machine can build the Yachaq app for Android and iOS.
# Every version here is the one actually required by the stack (Expo SDK 58 /
# React Native 0.88.2), discovered from the RN template rather than guessed.
#
# Usage:
#   scripts/doctor.sh            # report
#   scripts/doctor.sh --strict   # exit non-zero on any FAIL
#
set -uo pipefail

STRICT=0
[ "${1:-}" = "--strict" ] && STRICT=1

# ---- required versions (source of truth: RN 0.88.2 template) -----------------
REQ_JAVA_MAJOR=17                     # Gradle 9.x needs >= 17
REQ_PLATFORM="android-37.0"          # compileSdkVersion 37 -> platforms;android-37.0
REQ_BUILD_TOOLS="37.0.0"             # buildToolsVersion
REQ_NDK="27.1.12297006"              # ndkVersion
REQ_TARGET_SDK="android-36"          # targetSdkVersion
REQ_NODE="22.13.0"                   # expo 58 engines: ^22.13.0 || ^24.3.0 || ^26+
REQ_XCODE=26                         # major line
REQ_COCOAPODS="1.17"

export JAVA_HOME="${JAVA_HOME:-$HOME/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export ANDROID_SDK_ROOT="${ANDROID_HOME}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
# Pick the HIGHEST-numbered cmdline-tools. Prepending in glob order would let
# `latest` (which may be old) win, so compare versions explicitly.
_A0_CDT_BIN=""; _A0_BEST=-1
for _d in "$ANDROID_HOME/cmdline-tools"/*/bin; do
  [ -x "$_d/sdkmanager" ] || continue
  _v=$(basename "$(dirname "$_d")")
  case "$_v" in
    latest) _n=0 ;;
    *) _n=$(printf '%s' "$_v" | tr -cd '0-9'); _n=${_n:-0} ;;
  esac
  if [ "$_n" -gt "$_A0_BEST" ]; then _A0_BEST=$_n; _A0_CDT_BIN=$_d; fi
done
[ -n "$_A0_CDT_BIN" ] && export PATH="$_A0_CDT_BIN:$PATH"

PASS=0; FAIL=0; WARN=0
ok()   { printf '  \033[32mPASS\033[0m  %s\n' "$1"; PASS=$((PASS+1)); }
bad()  { printf '  \033[31mFAIL\033[0m  %s\n' "$1"; FAIL=$((FAIL+1)); }
warn() { printf '  \033[33mWARN\033[0m  %s\n' "$1"; WARN=$((WARN+1)); }
have() { command -v "$1" >/dev/null 2>&1; }

ver_ge() {  # ver_ge A B  -> true if A >= B
  [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -1)" = "$2" ]
}

echo
echo "Yachaq — toolchain doctor"
echo "  platform: $(uname -sm)"
echo

echo "JavaScript / Expo"
if have node; then
  NODE_V=$(node -v | sed 's/^v//')
  if ver_ge "$NODE_V" "$REQ_NODE"; then ok "node $NODE_V (>= $REQ_NODE)"; else bad "node $NODE_V is older than $REQ_NODE"; fi
else bad "node not found"; fi
have npm && ok "npm $(npm -v)" || bad "npm not found"
have npx && ok "npx present" || bad "npx not found"
if have watchman; then ok "watchman $(watchman -v 2>/dev/null)"; else
  warn "watchman not installed (optional: Metro works without it, slower file watching)"
fi
if have eas; then ok "eas-cli $(eas --version 2>/dev/null | tail -1)"; else
  warn "eas-cli not installed (needed only for cloud builds)"
fi

echo
echo "Java"
if have java; then
  JAVA_V=$(java -version 2>&1 | head -1 | sed -E 's/.*version "([0-9]+).*/\1/')
  if [ "$JAVA_V" -ge "$REQ_JAVA_MAJOR" ] 2>/dev/null; then ok "JDK $JAVA_V (>= $REQ_JAVA_MAJOR)"
  else bad "JDK $JAVA_V is older than $REQ_JAVA_MAJOR"; fi
  ok "JAVA_HOME=$JAVA_HOME"
else bad "java not found — install a JDK ($REQ_JAVA_MAJOR+)"; fi

echo
echo "Android SDK"
if [ -d "$ANDROID_HOME" ]; then ok "ANDROID_HOME=$ANDROID_HOME"; else bad "ANDROID_HOME missing: $ANDROID_HOME"; fi

if have sdkmanager; then
  CDT_V=$(sdkmanager --version 2>/dev/null | tail -1)
  ok "sdkmanager ${CDT_V:-'(version not reported)'}  [$(command -v sdkmanager)]"
  if sdkmanager --list 2>&1 | grep -q 'SDK XML versions up to 3'; then
    warn "cmdline-tools is too old (SDK XML v4 warnings) — install cmdline-tools;24.0 or newer"
  else
    ok "cmdline-tools reads current SDK metadata (no XML warnings)"
  fi
else bad "sdkmanager not found"; fi

if [ -d "$ANDROID_HOME/platforms/$REQ_PLATFORM" ]; then
  ok "platform $REQ_PLATFORM (compileSdk 37)"
else bad "platform $REQ_PLATFORM missing — sdkmanager --install 'platforms;$REQ_PLATFORM'"; fi

if [ -d "$ANDROID_HOME/platforms/$REQ_TARGET_SDK" ]; then
  ok "platform $REQ_TARGET_SDK (targetSdk)"
else warn "platform $REQ_TARGET_SDK missing"; fi

if [ -d "$ANDROID_HOME/build-tools/$REQ_BUILD_TOOLS" ]; then
  ok "build-tools $REQ_BUILD_TOOLS"
else bad "build-tools $REQ_BUILD_TOOLS missing — sdkmanager --install 'build-tools;$REQ_BUILD_TOOLS'"; fi

if [ -d "$ANDROID_HOME/ndk/$REQ_NDK" ]; then
  ok "ndk $REQ_NDK"
else bad "ndk $REQ_NDK missing — sdkmanager --install 'ndk;$REQ_NDK'"; fi

if [ -d "$ANDROID_HOME/platform-tools" ]; then
  ok "adb $(adb version 2>/dev/null | head -1 | sed 's/Android Debug Bridge //')"
else bad "platform-tools missing"; fi

if [ -x "$ANDROID_HOME/emulator/emulator" ]; then
  AVDS=$(emulator -list-avds 2>/dev/null)
  if [ -n "$AVDS" ]; then ok "emulator, AVDs: $(echo "$AVDS" | tr '\n' ' ')"
  else warn "emulator present but no AVDs configured"; fi
else warn "emulator not installed"; fi

echo
echo "iOS / macOS"
if have xcodebuild; then
  XCODE_V=$(xcodebuild -version 2>/dev/null | head -1 | sed 's/Xcode //')
  ok "Xcode $XCODE_V"
  if have xcrun; then
    RT=$(xcrun simctl list runtimes 2>/dev/null | grep -c '^iOS')
    [ "$RT" -gt 0 ] && ok "$RT iOS simulator runtime(s)" || warn "no iOS simulator runtimes"
  fi
else bad "xcodebuild not found — install Xcode"; fi
if have pod; then ok "CocoaPods $(pod --version)"; else bad "CocoaPods not found — gem install cocoapods"; fi

echo
echo "Signing"
if have security; then
  IDS=$(security find-identity -v -p codesigning 2>/dev/null | grep -c 'CSSMERR\|valid identities')
  FOUND=$(security find-identity -v -p codesigning 2>/dev/null | grep -c '"')
  if [ "$FOUND" -gt 0 ]; then ok "$FOUND code-signing identit(ies) available"
  else warn "no code-signing identities (debug builds fine; release/Ad-Hoc needs one)"; fi
fi
if [ -n "${ANDROID_KEYSTORE:-}" ]; then
  [ -f "$ANDROID_KEYSTORE" ] && ok "Android keystore: $ANDROID_KEYSTORE" || bad "ANDROID_KEYSTORE set but file missing"
else warn "ANDROID_KEYSTORE not set (needed only for release APK signing)"; fi

echo
echo "Project"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/app/package.json" ]; then
  ok "app/package.json present"
  EXPO_V=$(sed -n 's/.*"expo": *"\([^"]*\)".*/\1/p' "$ROOT/app/package.json" | head -1)
  RN_V=$(sed -n 's/.*"react-native": *"\([^"]*\)".*/\1/p' "$ROOT/app/package.json" | head -1)
  ok "expo $EXPO_V · react-native $RN_V"
else warn "app/package.json not found yet"; fi

echo
echo "Summary: $PASS passed, $WARN warnings, $FAIL failed"
if [ "$FAIL" -gt 0 ] && [ "$STRICT" -eq 1 ]; then exit 1; fi
exit 0
