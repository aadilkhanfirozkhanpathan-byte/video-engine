import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const propsFile = args[0] ?? 'data/sample-short.json';
const outputFile = args[1] ?? 'out/short.mp4';
const extraArgs = args.slice(2);

const resolvedProps = path.resolve(propsFile);
const resolvedOut = path.resolve(outputFile);

if (!fs.existsSync(resolvedProps)) {
  console.error(`Input props file not found: ${resolvedProps}`);
  process.exit(1);
}

const parsedProps = JSON.parse(fs.readFileSync(resolvedProps, 'utf8'));
const compositionId =
  parsedProps.videoFile || parsedProps.driveUrl || parsedProps.driveFileId
    ? 'CaptionedVideo'
    : 'ShortVideo';

fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

console.log(`Rendering ${compositionId}`);
console.log(`  Props : ${resolvedProps}`);
console.log(`  Output: ${resolvedOut}`);

const remotionBin = path.resolve('node_modules/.bin/remotion');
const result = spawnSync(
  remotionBin,
  [
    'render',
    'src/index.ts',
    compositionId,
    resolvedOut,
    `--props=${resolvedProps}`,
    ...extraArgs,
  ],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
