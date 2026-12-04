#!/usr/bin/env node
import { readFileSync } from 'fs';
import { execSync } from 'child_process';

const TIMELINE_PATH = 'video/timeline.json';
const OUTPUT_PATH = 'video/out/voice.wav';
const SAMPLE_RATE = 48000;
const GAP_BETWEEN_LINES = 0.4;
const SCENE_OFFSET = 0.3;

function ffprobe(file) {
  try {
    const result = execSync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${file}"`,
      { encoding: 'utf-8' }
    );
    return parseFloat(result.trim());
  } catch (error) {
    throw new Error(`Failed to probe ${file}: ${error.message}`);
  }
}

function main() {
  const timeline = JSON.parse(readFileSync(TIMELINE_PATH, 'utf-8'));
  
  const inputs = [];
  const filterParts = [];
  let mixIndex = 0;
  
  let totalDuration = 0;
  for (const scene of timeline) {
    if (scene.start + (scene.source ? 1 : 0) > totalDuration) {
      const nextScene = timeline[timeline.indexOf(scene) + 1];
      if (nextScene) {
        totalDuration = nextScene.start;
      } else {
        totalDuration = scene.start + 10;
      }
    }
  }
  
  for (const scene of timeline) {
    if (!scene.narration) continue;
    
    const narrationFiles = Array.isArray(scene.narration) ? scene.narration : [scene.narration];
    let cumulativeDelay = scene.start + SCENE_OFFSET;
    
    for (const file of narrationFiles) {
      if (!file) continue;
      
      try {
        const duration = ffprobe(file);
        
        for (const otherScene of timeline) {
          if (!otherScene.narration || otherScene === scene) continue;
          const otherFiles = Array.isArray(otherScene.narration) ? otherScene.narration : [otherScene.narration];
          let otherDelay = otherScene.start + SCENE_OFFSET;
          for (const otherFile of otherFiles) {
            if (!otherFile) continue;
            const otherDuration = ffprobe(otherFile);
            const overlapStart = Math.max(cumulativeDelay, otherDelay);
            const overlapEnd = Math.min(cumulativeDelay + duration, otherDelay + otherDuration);
            if (overlapStart < overlapEnd) {
              throw new Error(
                `Overlap detected: ${file} at ${cumulativeDelay.toFixed(2)}s overlaps with ${otherFile} at ${otherDelay.toFixed(2)}s`
              );
            }
            otherDelay += otherDuration + GAP_BETWEEN_LINES;
          }
        }
        
        inputs.push(`-i "${file}"`);
        filterParts.push(`[${mixIndex}]adelay=${Math.round(cumulativeDelay * 1000)}|${Math.round(cumulativeDelay * 1000)}[d${mixIndex}]`);
        mixIndex++;
        
        cumulativeDelay += duration + GAP_BETWEEN_LINES;
        
        if (cumulativeDelay > totalDuration) {
          totalDuration = cumulativeDelay;
        }
      } catch (error) {
        throw new Error(`Missing or invalid file: ${file}`);
      }
    }
  }
  
  if (inputs.length === 0) {
    throw new Error('No narration files found in timeline');
  }
  
  const mixInputs = Array.from({ length: mixIndex }, (_, i) => `[d${i}]`).join('');
  const filterComplex = filterParts.join(';') + `;${mixInputs}amix=inputs=${mixIndex}:duration=longest:normalize=0,apad=whole_dur=${totalDuration}[out]`;
  
  const command = `ffmpeg ${inputs.join(' ')} -filter_complex "${filterComplex}" -map "[out]" -ar ${SAMPLE_RATE} -ac 2 -y "${OUTPUT_PATH}"`;
  
  console.log('Building voice.wav...');
  execSync(command, { stdio: 'inherit' });
  
  const volumeResult = execSync(
    `ffmpeg -i "${OUTPUT_PATH}" -af volumedetect -f null - 2>&1 | grep max_volume`,
    { encoding: 'utf-8' }
  );
  const maxVolumeMatch = volumeResult.match(/max_volume:\s*([-\d.]+)\s*dB/);
  if (!maxVolumeMatch) {
    throw new Error('Could not determine max volume');
  }
  
  const maxVolume = parseFloat(maxVolumeMatch[1]);
  console.log(`Max volume: ${maxVolume.toFixed(2)} dB`);
  
  if (maxVolume < -20) {
    throw new Error(`Voice track is too quiet: max volume ${maxVolume.toFixed(2)} dB is below -20 dB threshold`);
  }
  
  console.log(`Voice track created: ${OUTPUT_PATH}`);
  console.log(`Total duration: ${totalDuration.toFixed(2)}s`);
}

main();
