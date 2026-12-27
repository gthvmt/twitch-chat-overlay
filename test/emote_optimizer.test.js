const test = require('node:test')
const assert = require('node:assert/strict')

const { createEmoteOptimizer, isAnimatedImageBuffer } = require('../src/emote_optimizer')
const { DEFAULT_SETTINGS } = require('../src/settings')

const asciiBytes = str => Array.from(str, ch => ch.charCodeAt(0))

test('isAnimatedImageBuffer detects animated vs static WebP, GIF, PNG/APNG, and AVIF', () => {
  // Animated WebP: RIFF....WEBP VP8X with animation flag (0x02) at byte 20
  const animWebp = new Uint8Array([
    ...asciiBytes('RIFF'), 0x20, 0, 0, 0,
    ...asciiBytes('WEBP'),
    ...asciiBytes('VP8X'), 0x0a, 0, 0, 0,
    0x12, 0, 0, 0, 0, 0, 0, 0, 0, 0
  ])
  assert.equal(isAnimatedImageBuffer(animWebp), true)

  // Static WebP (VP8X without bit 0x02)
  const staticWebpX = new Uint8Array(animWebp)
  staticWebpX[20] = 0x10
  assert.equal(isAnimatedImageBuffer(staticWebpX), false)

  // Static WebP (VP8L)
  const staticWebpL = new Uint8Array([
    ...asciiBytes('RIFF'), 0x14, 0, 0, 0,
    ...asciiBytes('WEBP'),
    ...asciiBytes('VP8L'), 0x04, 0, 0, 0, 0, 0, 0, 0
  ])
  assert.equal(isAnimatedImageBuffer(staticWebpL), false)

  // Static 1-frame GIF89a (no GCT)
  const staticGif = new Uint8Array([
    ...asciiBytes('GIF89a'),
    1, 0, 1, 0, 0x00, 0, 0,
    0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x00, 0x02, 0x00,
    0x3b
  ])
  assert.equal(isAnimatedImageBuffer(staticGif), false)

  // Animated 2-frame GIF89a
  const animGif = new Uint8Array([
    ...asciiBytes('GIF89a'),
    1, 0, 1, 0, 0x00, 0, 0,
    0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x00, 0x02, 0x00,
    0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x00, 0x02, 0x00,
    0x3b
  ])
  assert.equal(isAnimatedImageBuffer(animGif), true)

  // Static PNG (IHDR then IDAT)
  const staticPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0, 0, 0, 0, ...asciiBytes('IHDR'), 0, 0, 0, 0,
    0, 0, 0, 0, ...asciiBytes('IDAT'), 0, 0, 0, 0
  ])
  assert.equal(isAnimatedImageBuffer(staticPng), false)

  // Animated APNG (acTL before IDAT)
  const animPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0, 0, 0, 0, ...asciiBytes('IHDR'), 0, 0, 0, 0,
    0, 0, 0, 0, ...asciiBytes('acTL'), 0, 0, 0, 0,
    0, 0, 0, 0, ...asciiBytes('IDAT'), 0, 0, 0, 0
  ])
  assert.equal(isAnimatedImageBuffer(animPng), true)

  // Animated AVIF (ftyp with avis compatible brand)
  const animAvif = new Uint8Array([
    0, 0, 0, 24, ...asciiBytes('ftyp'),
    ...asciiBytes('avif'), 0, 0, 0, 0,
    ...asciiBytes('avis'), ...asciiBytes('mif1')
  ])
  assert.equal(isAnimatedImageBuffer(animAvif), true)

  // Static AVIF (ftyp without avis/msf1)
  const staticAvif = new Uint8Array([
    0, 0, 0, 24, ...asciiBytes('ftyp'),
    ...asciiBytes('avif'), 0, 0, 0, 0,
    ...asciiBytes('mif1'), ...asciiBytes('miaf')
  ])
  assert.equal(isAnimatedImageBuffer(staticAvif), false)
})

/* just enough DOM for the optimizer */
const createElement = (tag, className = '', attributes = {}) => {
  const matches = (element, selector) => selector.split(', ').some(s => {
    const [, tagName, klass, data] = s.match(/^(\w*)(?:\.([\w-]+))?(?:\[data-([\w-]+)\])?$/)
    return (!tagName || element.tagName === tagName.toUpperCase())
      && (!klass || element.classList.contains(klass))
      && (!data || data.replace(/-(\w)/g, (_, c) => c.toUpperCase()) in element.dataset)
  })
  const classes = new Set(className.split(' '))
  return {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    isConnected: true,
    classList: {
      contains: c => classes.has(c),
      toggle: (c, on) => classes[on ? 'add' : 'delete'](c)
    },
    dataset: {},
    attributes,
    children: [],
    parentElement: null,
    getAttribute: k => attributes[k] ?? null,
    hasAttribute: k => k in attributes,
    setAttribute: (k, v) => attributes[k] = v,
    removeAttribute: k => delete attributes[k],
    addEventListener() {},
    append(child) {
      child.parentElement = this
      this.children.push(child)
    },
    closest(selector) { return matches(this, selector) ? this : this.parentElement?.closest(selector) ?? null },
    querySelectorAll(selector) {
      return this.children.flatMap(c => [...matches(c, selector) ? [c] : [], ...c.querySelectorAll(selector)])
    }
  }
}

const TWITCH_EMOTE = 'https://static-cdn.jtvnw.net/emoticons/v2/emotesv2_a/default/dark/2.0'
const SEVENTV_EMOTE = 'https://cdn.7tv.app/emote/abc/2x.webp'

const originalEmotes = () => [
  { src: TWITCH_EMOTE, srcset: `${ TWITCH_EMOTE } 2x` },
  { srcset: 'https://cdn.7tv.app/emote/abc/2x.avif 2x' },
  { src: SEVENTV_EMOTE }
]

const setup = mode => {
  let notify, observing = false
  const root = createElement('div')
  root.ownerDocument = {
    defaultView: {
      fetch: async () => ({ ok: false }),
      MutationObserver: class {
        constructor(callback) { notify = callback }
        observe() { observing = true }
        disconnect() { observing = false }
      }
    }
  }
  return {
    optimizer: createEmoteOptimizer(root, mode),
    spam: count => {
      for (let i = 0; i < count; i++) {
        const [twitch, source, sevenTv] = originalEmotes(),
              message = createElement('div', 'chat-line__message'),
              picture = createElement('picture')
        picture.append(createElement('source', '', source))
        picture.append(createElement('img', 'seventv-chat-emote', sevenTv))
        message.append(createElement('img', 'chat-image', twitch))
        message.append(picture)
        root.append(message)
        if (observing)
          notify([{ addedNodes: [message] }])
      }
    },
    emotes: () => root.querySelectorAll('img, source').map(({ attributes }) => attributes)
  }
}

const untouched = count => Array.from({ length: count }, originalEmotes).flat()

test('default settings never alter emotes, even during spam', () => {
  const { spam, emotes } = setup(DEFAULT_SETTINGS.animatedEmotes)
  spam(50)
  assert.deepEqual(emotes(), untouched(50))
})

test('static mode shows still emotes', () => {
  const { spam, emotes } = setup('static')
  spam(1)
  assert.equal(emotes()[0].src, 'https://static-cdn.jtvnw.net/emoticons/v2/emotesv2_a/static/dark/1.0')
})

for (const mode of ['eco', 'static'])
  for (const [action, revert] of [['switching to full', o => o.setMode('full')], ['destroying', o => o.destroy()]])
    test(`${ action } restores every emote altered by ${ mode } mode`, () => {
      const { optimizer, spam, emotes } = setup(mode)
      spam(20)
      revert(optimizer)
      assert.deepEqual(emotes(), untouched(20))
    })
