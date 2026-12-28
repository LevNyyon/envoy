#!/bin/sh
# Builds phoneaudio.jar and puts it on the phone. Needs a JDK 17 (JAVA_HOME) and the Android SDK (ANDROID_HOME).
#   ./build.sh [phone serial]
set -e
cd "$(dirname "$0")"
: "${ANDROID_HOME:=$HOME/Library/Android/sdk}"
: "${JAVA_HOME:=/opt/homebrew/opt/openjdk@17}"
export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"
JAR=$(ls -d "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)
D8=$(ls -d "$ANDROID_HOME"/build-tools/*/d8 | sort -V | tail -1)
rm -rf out && mkdir out # scratch, not kept
javac -source 11 -target 11 -classpath "$JAR" -d out PhoneAudio.java
"$D8" --min-api 33 --lib "$JAR" --output out/phoneaudio.jar out/*.class
cp out/phoneaudio.jar phoneaudio.jar && rm -rf out # the copy connect.mjs ships, so others need no JDK
adb ${1:+-s "$1"} push phoneaudio.jar /data/local/tmp/phoneaudio.jar
