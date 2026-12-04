#!/bin/zsh
ffmpeg -i raw/test1.mp4 -i raw/test2.mp4 -i out/voice.wav \
  -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.4:offset=4.6[xf];[xf]subtitles=captions.srt[v]" \
  -map "[v]" -map 2:a \
  -c:v libx264 -preset medium -crf 23 -c:a aac -b:a 192k -r 30 \
  -y out/draft.mp4
