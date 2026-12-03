import { parseDuration } from './duration.mjs';

try {
  if (process.argv.length !== 3) throw new Error('Provide one duration, such as 1h30m');
  console.log(parseDuration(process.argv[2]));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
