#!/bin/bash
set -eu
adb install -r LinguaMate-android-debug.apk
adb shell am start -W -n app.linguamate.mobile/.MainActivity
for i in {1..45}; do
    adb shell uiautomator dump /sdcard/mate.xml >/dev/null 2>&1 || continue
    if adb exec-out cat /sdcard/mate.xml | grep -q 'My native language'; then
        echo "Local Python service and first-run screen ready"
        exit 0
    fi
    sleep 2
done
adb logcat -d -s AndroidRuntime:E python.stderr:E
exit 1
