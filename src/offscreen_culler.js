const MESSAGE_SELECTOR = '.chat-line__message, .seventv-message, .vod-message'
const OFFSCREEN_ATTR = 'data-tco-offscreen'

/* far enough for tall or overflowing emotes of a culled message to never reach the viewport */
const ROOT_MARGIN = '200px 0px'

const outermostMessages = node => {
  if (node.nodeType !== 1 || node.parentElement?.closest(MESSAGE_SELECTOR))
    return []
  return node.matches(MESSAGE_SELECTOR) ? [node] : [...node.querySelectorAll(MESSAGE_SELECTOR)].filter(m => !m.parentElement.closest(MESSAGE_SELECTOR))
}

const findScroller = message => {
  const { defaultView } = message.ownerDocument
  let element = message.parentElement
  while (element && !/auto|scroll/.test(defaultView.getComputedStyle(element).overflowY))
    element = element.parentElement
  return element
}

/*
  Browsers keep ticking and invalidating animated images inside the scrollback, even though only the last few messages are visible.
  Flags messages outside the viewport so frame_style can skip rendering them. No visible pixel is affected.
*/
module.exports = root => {
  const { IntersectionObserver, MutationObserver } = root.ownerDocument.defaultView
  let scroller, visibility

  const onVisibilityChange = entries => {
    for (const { target, isIntersecting } of entries)
      if (target.isConnected)
        target.toggleAttribute(OFFSCREEN_ATTR, !isIntersecting)
  }

  const observe = message => {
    if (!scroller?.contains(message)) {
      scroller = findScroller(message)
      visibility?.disconnect()
      visibility = scroller && new IntersectionObserver(onVisibilityChange, { root: scroller, rootMargin: ROOT_MARGIN })
    }
    visibility?.observe(message)
  }

  const additions = new MutationObserver(mutations => {
    for (const { addedNodes } of mutations)
      for (const node of addedNodes)
        if (node.isConnected)
          outermostMessages(node).forEach(observe)
  })
  additions.observe(root, { childList: true, subtree: true })
  outermostMessages(root).forEach(observe)

  return _ => {
    additions.disconnect()
    visibility?.disconnect()
    for (const message of root.querySelectorAll(`[${ OFFSCREEN_ATTR }]`))
      message.removeAttribute(OFFSCREEN_ATTR)
  }
}
