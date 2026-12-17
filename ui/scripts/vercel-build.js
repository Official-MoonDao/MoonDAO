/**
 * Production build for the 8 GB Vercel builder.
 *
 * The parent is started with NODE_OPTIONS=--max-old-space-size=5120 (see the
 * `build` script). Next's static-page worker is a forked child that copies
 * process.execArgv and the current environment. NODE_OPTIONS is not part of
 * execArgv, so lowering it here applies only to those children. A shared
 * 5120 MB cap on both processes is what got the builder killed.
 *
 * Parent 5120 MB + one worker 2048 MB stays under 8 GB, with room for the OS.
 */
process.env.NODE_OPTIONS = '--max-old-space-size=2048'

process.argv = [
  process.argv[0],
  require.resolve('next/dist/bin/next'),
  'build',
]

require('next/dist/bin/next')
