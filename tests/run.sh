#!/bin/sh
# Testy silnika Diamencików w JavaScriptCore (silnik JS Safari).
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
exec "$JSC" js/engine.js tests/engine.js
