require('./tco')
const { addClass, removeClass, hasClass } = require('./class_utils')
const createChatContainer = require('./chat_container')
const createIframe = require('./iframe')
const createToggle = require('./toggle')
const { attachBaseStyle, styleToSettings, STYLE_ATTRS } = require('./frame_style')
const { whenElementLoaded, whenClassToggled, whenUrlChanged } = require('./observer')
const { getSettings, setSettings, getGlobalSettings } = require('./settings')
const makeDraggable = require('./draggable')
const makeResizable = require('./resizable')
const { inVOD, getCurrentStream } = require('./current_page')
const setupAutoClaimManager = require('./claim_points')
const optimize = require('./optimize')

const enable = _ => addClass(document.body, 'anu-chat-overlay-active')

const disable = _ => removeClass(document.body, 'anu-chat-overlay-active')

let enabled,
    appendTo,
    chatContainer,
    iframe,
    themeObserver,
    cleanupDrag,
    cleanupResize,
    stopOptimizations

const init = async currentStream => {
  if (inVOD())
    return
  window._TCO.currentStream = currentStream
  if (!currentStream || window._TCO.initializing)
    return
  window._TCO.initializing = true

  await getSettings()
  setupAutoClaimManager()
  
  const initialSetup = _ => {
    const appendToParent = document.querySelector('.video-player__overlay')
    chatContainer = createChatContainer()
    appendTo = document.createElement('div')
    iframe = createIframe(_ => {
      const mouseEventsContainer = document.querySelector('.video-player__overlay')
      cleanupResize = makeResizable(chatContainer, mouseEventsContainer, iframe)
      cleanupDrag = makeDraggable(chatContainer, mouseEventsContainer, chatContainer.querySelector('.header'), {
        onDragEnd: _ => setSettings('position', styleToSettings(chatContainer.style, STYLE_ATTRS.POSITION)),
        excludedElements: chatContainer.querySelectorAll('.settings, .settings *')
      })

      const iframeBody = iframe.contentDocument.body
      attachBaseStyle(iframeBody)
      iframe.style = ''
      removeClass(chatContainer, 'loading')
      const html = document.querySelector('html'),
            iframeHtml = iframe.contentDocument.querySelector('html'),
            darkThemeClass = 'tw-root--theme-dark'
      themeObserver = whenClassToggled(html, darkThemeClass, _ => {
        if (hasClass(html, darkThemeClass))
          addClass(iframeHtml, darkThemeClass)
        else
          removeClass(iframeHtml, darkThemeClass)
      })

      stopOptimizations?.()
      stopOptimizations = optimize(iframeBody)
    })
    
    chatContainer.addEventListener('mouseenter', _ => {
      if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        addClass(iframe.contentDocument.body, 'hovered')
        const chatList = iframe.contentDocument.body.querySelector('.chat-list--default')
        if (chatList)
          chatList.scrollTop = chatList.scrollHeight
      }
    })
    chatContainer.addEventListener('mouseleave', _ => {
      if (iframe && iframe.contentDocument && iframe.contentDocument.body)
        removeClass(iframe.contentDocument.body, 'hovered')
    })
    chatContainer.append(iframe)
    appendToParent.append(appendTo)
    appendTo.append(chatContainer)
  }

  const toggle = createToggle()
  toggle.onclick = _ => {
    if (!chatContainer)
      initialSetup()
    enabled = !enabled
    if (enabled)
      enable()
    else
      disable()
  }
  const controls = document.querySelector('.video-player__overlay .player-controls__right-control-group')
  if (controls)
    controls.prepend(toggle)

  console.log(`Anu Twitch Chat Overlay initialized for ${ currentStream }`)
  window._TCO.initializing = false

  if (enabled) /* was enabled before the raid/scroll down */
    initialSetup()
}

const cleanUp = _ => {
  stopOptimizations?.()
  stopOptimizations = null
  if (themeObserver) {
    themeObserver.disconnect()
    themeObserver = null
  }
  if (cleanupDrag) {
    cleanupDrag()
    cleanupDrag = null
  }
  if (cleanupResize) {
    cleanupResize()
    cleanupResize = null
  }
  for (const p of document.querySelectorAll('.video-player__overlay .tco-modal'))
    p.remove()
  for (const p of document.querySelectorAll('#anu-chat-overlay-toggle'))
    p.remove()
  if (appendTo) {
    appendTo.remove()
    appendTo = null
    chatContainer = null
    iframe = null
    console.log('Anu Twitch Chat Overlay cleaned up')
  }
}

whenElementLoaded(document.body, 'player-controls__right-control-group', async _ => {
  await getGlobalSettings()
  cleanUp()
  await init(getCurrentStream())
})

/* in fullscreen the player covers the page's own chat, which is a second instance with the same emotes */
document.addEventListener('fullscreenchange', _ => {
  const { fullscreenElement } = document
  document.body.classList.toggle('anu-chat-overlay-fullscreen', Boolean(fullscreenElement && !fullscreenElement.querySelector('.right-column')))
})

whenUrlChanged(async _ => {
  await getGlobalSettings()
  const oldStream = window._TCO.currentStream,
        newStream = getCurrentStream()
  if (newStream === oldStream)
    return
  cleanUp()
  await init(newStream)
}, false)