#!/bin/zsh
# Remove temporary test files after proving the pipeline

rm -f raw/test1.mp4
rm -f raw/test2.mp4
rm -f out/xfade.mp4
rm -f out/temp-audio.wav

echo "Test files cleaned up"
