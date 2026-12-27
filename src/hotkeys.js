const { hasClass } = require('./class_utils')
const { setSettings } = require('./settings')
const { isRightColumnClosed } = require('./current_page')

const HOTKEY_LABEL = 'Alt+C'

const TOGGLE_ID = 'anu-chat-overlay-toggle'

const isOverlayActive = _ => hasClass(document.body, 'anu-chat-overlay-active')

/* true while the overlay is being toggled from code, to tell those clicks apart from the user's */
let programmaticClick = false

const clickToggle = _ => {
  const toggle = document.getElementById(TOGGLE_ID)
  if (toggle) {
    programmaticClick = true
    try {
      toggle.click()
    } finally {
      programmaticClick = false
    }
  }
  return !!toggle
}

const setOverlay = active => {
  if (isOverlayActive() !== active)
    clickToggle()
}

const isAutoToggleEnabled = _ => (window._TCO.currentSettings || {}).autoHiddenChat === 'true'

const isChatHidden = _ => !!document.fullscreenElement || isRightColumnClosed()

const rememberOverlay = _ => {
  if (isChatHidden() && isAutoToggleEnabled())
    setSettings('hiddenChatOverlay', String(isOverlayActive()))
}

const isEditable = element => element && (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName))

const setupHotkey = _ => {
  /* index.js and vod.js share the page, install the listeners only once */
  if (window._TCO.hotkeysInstalled)
    return
  window._TCO.hotkeysInstalled = true

  document.addEventListener('keydown', e => {
    if (e.code !== 'KeyC' || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || isEditable(e.target))
      return
    if (clickToggle()) {
      e.preventDefault()
      e.stopPropagation()
      rememberOverlay()
    }
  }, true)

  document.addEventListener('click', e => {
    if (!programmaticClick && e.target.closest && e.target.closest(`#${ TOGGLE_ID }`))
      rememberOverlay()
  })

  let lastState = '',
      previousOverlay = null

  const onChatVisibilityChange = _ => {
    if (!document.getElementById(TOGGLE_ID))
      return
    const hidden = isChatHidden(),
          state = `${ hidden }:${ window._TCO.currentStream }`
    if (state === lastState)
      return
    lastState = state

    if (hidden) {
      if (!isAutoToggleEnabled())
        return
      if (previousOverlay === null)
        previousOverlay = isOverlayActive()
      setOverlay(window._TCO.currentSettings.hiddenChatOverlay === 'true')
    } else if (previousOverlay !== null) {
      setOverlay(previousOverlay)
      previousOverlay = null
    }
  }

  document.addEventListener('fullscreenchange', onChatVisibilityChange)
  new MutationObserver(onChatVisibilityChange).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
}

module.exports = {
  setupHotkey,
  HOTKEY_LABEL
}
