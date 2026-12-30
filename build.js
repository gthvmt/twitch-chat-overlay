import { cp, rm } from 'node:fs/promises'
import { $ } from 'bun'

/* entrypoints must be ES modules: bun wraps CommonJS ones but never runs them in iife output */
const { outputs } = await Bun.build({
  entrypoints: ['src/index.js', 'src/vod.js', 'src/options.js'],
  target: 'browser',
  format: 'iife', /* content scripts can't be ES modules */
  minify: true
})

await rm('dist', { recursive: true, force: true })

await Promise.all(['chrome', 'firefox'].map(async browser => {
  const dir = `dist/${ browser }`
  await cp(`src/${ browser }`, dir, { recursive: true })
  await Promise.all([
    cp('src/assets', `${ dir }/assets`, { recursive: true }),
    cp('src/options.html', `${ dir }/options.html`),
    ...outputs.map(output => Bun.write(`${ dir }/${ output.path }`, output))
  ])
  await $`7z a -r twitch_chat_overlay.zip`.cwd(dir).quiet()
}))
