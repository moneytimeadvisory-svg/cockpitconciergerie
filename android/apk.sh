#!/bin/bash
# Fabrique l'APK signé de la Conciergerie. Outils Android partagés avec Cockpit, en lecture seule ; caches dans android/outils.
set -euo pipefail
cd "$(dirname "$0")"
A="${OUTILS_ANDROID:-$PWD/../../cockpit-saas/outils/android}"
export JAVA_HOME="$A/jdk/Contents/Home" ANDROID_HOME="$PWD/outils/sdk" GRADLE_USER_HOME="$PWD/outils/gradle"
export CONCIERGERIE_SIGNATURE="${CONCIERGERIE_SIGNATURE:-$PWD/../../cle-signature-conciergerie/signature.properties}"
[ -f "$CONCIERGERIE_SIGNATURE" ] || { echo "Clé de signature introuvable"; exit 1; }
./gradlew assembleRelease bundleRelease --console=plain -q
"$ANDROID_HOME"/build-tools/37.0.0/apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk | grep -E "DN|SHA-256"
ls -lh app/build/outputs/apk/release/app-release.apk app/build/outputs/bundle/release/app-release.aab
