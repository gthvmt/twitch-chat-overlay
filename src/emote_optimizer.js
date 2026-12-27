const STATIC_ALREADY = '__TCO_STATIC__'
const MAX_CACHE_ENTRIES = 500
const BURST_WINDOW_MS = 2000
const BURST_THRESHOLD = 16
const BURST_COOLDOWN_MS = 2500
const MAX_ANIMATED_TOTAL = 8
const MAX_ANIMATED_PER_URL = 2
const MAX_ANIMATED_PER_MESSAGE = 2

const EMOTE_CLASS_NAMES = [
  'chat-image',
  'chat-line__message--emote',
  'seventv-chat-emote',
  'seventv-emote',
  'bttv-emote-image',
  'ffz-emote'
]

const EMOTE_URL_PATTERN = /(?:static-cdn\.jtvnw\.net\/emoticons\/|cdn\.7tv\.app\/emote\/|cdn\.betterttv\.net\/emote\/|cdn\.frankerfacez\.com\/emote\/|d3aqoihi2n8ty8\.cloudfront\.net\/actions\/)/i
const NON_EMOTE_URL_PATTERN = /(?:static-cdn\.jtvnw\.net\/badges\/|jtv_user_pictures|profile_image|channel-points)/i

const MESSAGE_SELECTOR = '.chat-line__message, .seventv-message, .vod-message'

const isEmoteElement = img => {
  if (!img || img.tagName !== 'IMG')
    return false
  const src = img.getAttribute('src') || img.currentSrc || ''
  if (NON_EMOTE_URL_PATTERN.test(src))
    return false
  if (img.classList) {
    if (img.classList.contains('chat-badge'))
      return false
    for (let i = 0; i < EMOTE_CLASS_NAMES.length; i++) {
      if (img.classList.contains(EMOTE_CLASS_NAMES[i]))
        return true
    }
  }
  return EMOTE_URL_PATTERN.test(src)
}

const normalizeEmoteUrl = url => {
  if (!url || url.indexOf('blob:') === 0 || url.indexOf('data:') === 0)
    return url

  // Twitch v2: downgrade 2.0/3.0/4.0 -> 1.0
  if (url.indexOf('static-cdn.jtvnw.net/emoticons/v2/') !== -1)
    return url.replace(/\/(?:2\.0|3\.0|4\.0)(\?|$)/, '/1.0$1')

  // 7TV: prefer 1x.webp over 2x/3x/4x and over CPU-heavy animated AVIF (dav1d)
  if (url.indexOf('cdn.7tv.app/emote/') !== -1)
    return url.replace(/\/(?:[1-4]x)(_static)?\.(?:avif|webp|gif|png)(\?|$)/i, '/1x$1.webp$2')

  // BTTV: downgrade 2x/3x -> 1x
  if (url.indexOf('cdn.betterttv.net/emote/') !== -1)
    return url.replace(/\/(?:2x|3x)(\.(?:webp|gif|png))?(\?|$)/i, '/1x$1$2')

  // FFZ: downgrade 2/4 -> 1
  if (url.indexOf('cdn.frankerfacez.com/emote/') !== -1)
    return url.replace(/(\/animated)?\/(?:2|4)(\.(?:webp|gif|png))?(\?|$)/i, '$1/1$2$3')

  // Twitch cheermotes: downgrade scale -> 1
  if (url.indexOf('d3aqoihi2n8ty8.cloudfront.net/actions/') !== -1)
    return url.replace(/\/(?:1\.5|2|3|4)(\.(?:gif|png))(\?|$)/i, '/1$1$2')

  return url
}

const isKnownStaticUrl = url => {
  if (!url)
    return true
  if (url.indexOf('static-cdn.jtvnw.net/emoticons/v1/') !== -1)
    return true
  if (url.indexOf('static-cdn.jtvnw.net/emoticons/v2/') !== -1 && url.indexOf('/static/') !== -1)
    return true
  if (url.indexOf('cdn.7tv.app/emote/') !== -1 && /_static\./i.test(url))
    return true
  if (url.indexOf('cdn.frankerfacez.com/emote/') !== -1 && url.indexOf('/animated/') === -1)
    return true
  if (url.indexOf('d3aqoihi2n8ty8.cloudfront.net/actions/') !== -1 && url.indexOf('/static/') !== -1)
    return true
  return false
}

const getDirectStaticUrl = url => {
  if (!url)
    return null

  // Twitch v2 animated/default -> static PNG
  if (url.indexOf('static-cdn.jtvnw.net/emoticons/v2/') !== -1) {
    if (url.indexOf('/default/') !== -1 || url.indexOf('/animated/') !== -1)
      return normalizeEmoteUrl(url).replace(/\/(?:default|animated)\//, '/static/')
    return null
  }

  // FFZ animated -> static PNG at /emote/<id>/1
  if (url.indexOf('cdn.frankerfacez.com/emote/') !== -1 && url.indexOf('/animated/') !== -1)
    return url.replace(/\/animated\/\d+(?:\.\w+)?(\?|$)/i, '/1$1')

  // Cheermotes animated -> static PNG
  if (url.indexOf('d3aqoihi2n8ty8.cloudfront.net/actions/') !== -1 && url.indexOf('/animated/') !== -1)
    return normalizeEmoteUrl(url).replace('/animated/', '/static/').replace(/\.gif(\?|$)/i, '.png$1')

  return null
}

const readAscii = (bytes, start, len) => {
  let out = ''
  for (let i = 0; i < len && start + i < bytes.length; i++)
    out += String.fromCharCode(bytes[start + i])
  return out
}

const isAnimatedGif = bytes => {
  if (bytes.length < 14)
    return false
  let pos = 13
  // Skip Global Color Table if present
  if ((bytes[10] & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((bytes[10] & 0x07) + 1))
    pos += gctSize
  }
  let frames = 0
  while (pos < bytes.length) {
    const blockId = bytes[pos++]
    if (blockId === 0x3b) {
      // Trailer
      break
    }
    if (blockId === 0x2c) {
      // Image Descriptor
      frames++
      if (frames > 1)
        return true
      if (pos + 9 > bytes.length)
        break
      const packed = bytes[pos + 8]
      pos += 9
      // Skip Local Color Table if present
      if ((packed & 0x80) !== 0)
        pos += 3 * (1 << ((packed & 0x07) + 1))
      // Skip LZW minimum code size byte
      pos++
      // Skip sub-blocks
      while (pos < bytes.length) {
        const subLen = bytes[pos++]
        if (subLen === 0)
          break
        pos += subLen
      }
    }
    else if (blockId === 0x21) {
      // Extension block
      if (pos >= bytes.length)
        break
      pos++ // extension label
      while (pos < bytes.length) {
        const subLen = bytes[pos++]
        if (subLen === 0)
          break
        pos += subLen
      }
    }
    else {
      break
    }
  }
  return false
}

const isAnimatedPng = bytes => {
  let pos = 8
  while (pos + 8 <= bytes.length) {
    const len = ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0
    const type = readAscii(bytes, pos + 4, 4)
    if (type === 'acTL')
      return true
    if (type === 'IDAT' || type === 'IEND')
      return false
    pos += 12 + len
  }
  return false
}

const isAnimatedImageBuffer = arrayBuffer => {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer)
  if (bytes.length < 12)
    return false

  // WebP: RIFF....WEBP
  if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
    if (bytes.length >= 21 && readAscii(bytes, 12, 4) === 'VP8X')
      return (bytes[20] & 0x02) !== 0
    return false
  }

  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46)
    return isAnimatedGif(bytes)

  // PNG / APNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return isAnimatedPng(bytes)

  // AVIF / ISOBMFF ftyp box
  if (readAscii(bytes, 4, 4) === 'ftyp') {
    const boxSize = Math.min(bytes.length, ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0)
    const major = readAscii(bytes, 8, 4)
    if (major === 'avis' || major === 'msf1')
      return true
    for (let pos = 16; pos + 4 <= boxSize; pos += 4) {
      const brand = readAscii(bytes, pos, 4)
      if (brand === 'avis' || brand === 'msf1')
        return true
    }
    return false
  }

  return false
}

const firstSrcsetUrl = srcset => (srcset || '').split(',')[0].trim().split(/\s+/)[0]

/*
  Modes:
  - full: emotes are left untouched
  - eco: 1x emotes, a limited amount of them animated, all frozen during spam bursts
  - static: 1x emotes, all frozen
  Every change is reverted when going back to full or on destroy.
*/
const createEmoteOptimizer = (rootElement, initialMode = 'full') => {
  const doc = rootElement.ownerDocument
  const win = doc.defaultView

  let mode = 'full'
  let destroyed = false
  let burstUntil = 0
  let emoteTimes = []

  const staticCache = new Map() /* url -> static url, oldest first */
  const pendingStatics = new Map()
  const animated = new Map() /* img -> url, oldest first */

  const cacheStatic = (url, staticUrl) => {
    staticCache.set(url, staticUrl)
    if (staticCache.size > MAX_CACHE_ENTRIES)
      staticCache.delete(staticCache.keys().next().value)
    return staticUrl
  }

  const extractFirstFrame = async url => {
    try {
      const response = await win.fetch(url, { cache: 'force-cache', mode: 'cors' })
      if (!response.ok)
        return STATIC_ALREADY
      const buffer = await response.arrayBuffer()
      if (!isAnimatedImageBuffer(buffer))
        return STATIC_ALREADY
      const bitmap = await win.createImageBitmap(new Blob([buffer], { type: response.headers.get('content-type') || 'image/webp' }))
      const canvas = doc.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      canvas.getContext('2d').drawImage(bitmap, 0, 0)
      bitmap.close()
      return canvas.toDataURL('image/png')
    }
    catch (_) {
      return STATIC_ALREADY
    }
  }

  const getStaticUrl = url => {
    if (staticCache.has(url))
      return staticCache.get(url)
    const direct = getDirectStaticUrl(url) || (isKnownStaticUrl(url) && STATIC_ALREADY)
    if (direct)
      return cacheStatic(url, direct)
    if (!pendingStatics.has(url))
      pendingStatics.set(url, extractFirstFrame(url).then(staticUrl => {
        pendingStatics.delete(url)
        return cacheStatic(url, staticUrl)
      }))
    return pendingStatics.get(url)
  }

  const freeze = async img => {
    animated.delete(img)
    const url = img.getAttribute('src')
    img.dataset.tcoFrozen = '1'
    let staticUrl = getStaticUrl(url)
    if (typeof staticUrl !== 'string')
      staticUrl = await staticUrl
    /* restored or reused for another emote in the meantime */
    if (img.dataset.tcoFrozen !== '1' || img.getAttribute('src') !== url || staticUrl === STATIC_ALREADY)
      return
    img.addEventListener('error', _ => img.dataset.tcoFrozen === '1' && img.setAttribute('src', url), { once: true })
    img.setAttribute('src', staticUrl)
  }

  /* sources and srcsets are parked, not removed: the nodes belong to Twitch/7TV */
  const parkSrcset = element => {
    if (!element.hasAttribute('srcset'))
      return
    element.dataset.tcoSrcset = element.getAttribute('srcset')
    element.removeAttribute('srcset')
  }

  const downscale = img => {
    const sources = img.parentElement?.tagName === 'PICTURE' ? [...img.parentElement.querySelectorAll('source')] : []
    const src = img.getAttribute('src') || firstSrcsetUrl(sources[0]?.getAttribute('srcset')) || firstSrcsetUrl(img.getAttribute('srcset'))
    if (!src)
      return
    img.dataset.tcoSrc = img.getAttribute('src') || ''
    for (const element of [...sources, img])
      parkSrcset(element)
    const url = normalizeEmoteUrl(src)
    if (url !== img.getAttribute('src'))
      img.setAttribute('src', url)
  }

  const restore = _ => {
    animated.clear()
    for (const element of rootElement.querySelectorAll('[data-tco-srcset]')) {
      element.setAttribute('srcset', element.dataset.tcoSrcset)
      delete element.dataset.tcoSrcset
    }
    for (const img of rootElement.querySelectorAll('img[data-tco-src]')) {
      if (img.dataset.tcoSrc)
        img.setAttribute('src', img.dataset.tcoSrc)
      else
        img.removeAttribute('src')
      delete img.dataset.tcoSrc
      delete img.dataset.tcoFrozen
    }
  }

  const isBursting = arrivals => {
    const now = Date.now()
    emoteTimes = [...emoteTimes.filter(t => t > now - BURST_WINDOW_MS), ...Array(arrivals).fill(now)]
    if (emoteTimes.length >= BURST_THRESHOLD)
      burstUntil = now + BURST_COOLDOWN_MS
    return now < burstUntil
  }

  const processNode = (node, isNew) => {
    if (node.nodeType !== 1 || !node.isConnected)
      return
    const imgs = (node.tagName === 'IMG' ? [node] : [...node.querySelectorAll('img')]).filter(img => img.dataset.tcoSrc === undefined && isEmoteElement(img))
    if (!imgs.length)
      return

    const bursting = mode === 'eco' && isNew && isBursting(imgs.length)
    const perMessage = new Map()
    for (const img of imgs) {
      downscale(img)
      const url = img.getAttribute('src')
      if (!url || isKnownStaticUrl(url))
        continue
      const message = img.closest(MESSAGE_SELECTOR)
      const inMessage = perMessage.get(message) || 0
      if (mode === 'static' || bursting || inMessage >= MAX_ANIMATED_PER_MESSAGE || [...animated.values()].filter(u => u === url).length >= MAX_ANIMATED_PER_URL) {
        freeze(img)
        continue
      }
      animated.set(img, url)
      perMessage.set(message, inMessage + 1)
    }

    for (const img of [...animated.keys()].filter(img => !img.isConnected))
      animated.delete(img)
    const excess = bursting ? animated.size : animated.size - MAX_ANIMATED_TOTAL
    if (excess > 0)
      [...animated.keys()].slice(0, excess).forEach(freeze)
  }

  const additions = new win.MutationObserver(mutations => {
    for (const { addedNodes } of mutations)
      for (const node of addedNodes)
        processNode(node, true)
  })

  const setMode = newMode => {
    if (destroyed || newMode === mode)
      return
    additions.disconnect()
    restore()
    mode = newMode
    burstUntil = 0
    rootElement.classList.toggle('tco-reduced-emotes', mode !== 'full')
    if (mode === 'full')
      return
    additions.observe(rootElement, { childList: true, subtree: true })
    processNode(rootElement, false)
  }

  setMode(initialMode)

  return {
    setMode,
    destroy: _ => {
      setMode('full')
      destroyed = true
    }
  }
}

module.exports = {
  createEmoteOptimizer,
  isAnimatedImageBuffer,
  isEmoteElement
}
