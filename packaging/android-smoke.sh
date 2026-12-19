#!/bin/bash
set -eu
adb install -r LinguaMate-android-debug.apk
adb shell am start -W -n app.linguamate.mobile/.MainActivity
if ! timeout 180 node packaging/smoke.cjs --android; then
    adb logcat -d -s AndroidRuntime:E python.stderr:E LinguaMate:E chromium:E
    exit 1
fi
