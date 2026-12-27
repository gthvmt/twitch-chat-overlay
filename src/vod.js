import './tco'
import { addClass, removeClass } from './class_utils'
import { isInChatRoom, joinChatRoom } from './chat_room'
import createChatContainer from './chat_container'
import createToggle from './toggle'
import { attachBaseStyle, STYLE_ATTRS, applyBackground, applyFont, applyToggles, settingsToStyle, styleToSettings } from './frame_style'
import { whenElementLoaded, whenUrlChanged } from './observer'
import { getSettings, setSettings, getGlobalSettings } from './settings'
import makeDraggable from './draggable'
import makeResizable from './resizable'
import { getStreamFromVOD, getCurrentVOD, isRealVOD } from './current_page'
import setupAutoClaimManager from './claim_points'
import optimize from './optimize'

const enable = _ => addClass(document.body, 'anu-chat-overlay-active')

const disable = _ => removeClass(document.body, 'anu-chat-overlay-active')

const attachTo = (element, newParent) => {
  if (!element || !newParent)
    return
  if (element.parentNode)
    element.parentNode.removeChild(element)
  newParent.append(element)
}

let enabled,
    appendTo,
    chatContainer,
    chatElement,
    initialParent,
    cleanupDrag,
    cleanupResize,
    stopOptimizations

const init = async currentVOD => {
  window._TCO.currentVOD = currentVOD
  if (!currentVOD || window._TCO.initializing)
    return
  window._TCO.initializing = true

  window._TCO.currentStream = await getStreamFromVOD()

  await getSettings()
  setupAutoClaimManager()
  
  const initialSetup = _ => {
    const appendToParent = document.querySelector('.video-player__overlay')
    let chatContent = document.querySelector('.chat-room__content, .video-chat__message-list-wrapper')
    if (!chatContent && !isRealVOD() && !isInChatRoom()) {
      joinChatRoom()
      chatContent = document.querySelector('.chat-room__content, .video-chat__message-list-wrapper')
    }
    if (!chatContent)
      return false
    chatElement = chatContent.parentNode
    initialParent = chatElement.parentNode
    addClass(chatElement, 'atco-dettached')
    addClass(chatElement, 'chat-room')
    chatElement.addEventListener('mouseenter', _ => {
      addClass(chatElement, 'hovered')
      const chatList = chatElement.querySelector('.chat-list--default')
      if (chatList)
        chatList.scrollTop = chatList.scrollHeight
    })
    chatElement.addEventListener('mouseleave', _ => removeClass(chatElement, 'hovered'))

    attachBaseStyle(chatElement)
    appendTo = document.createElement('div')

    chatContainer = createChatContainer()

    if (!isRealVOD() && !isInChatRoom())
      joinChatRoom()
    
    removeClass(chatContainer, 'loading')

    attachTo(chatElement, chatContainer)
    appendToParent.append(appendTo)
    appendTo.append(chatContainer)

    applyBackground(settingsToStyle(window._TCO.currentSettings.background, STYLE_ATTRS.BACKGROUND))
    applyFont(settingsToStyle(window._TCO.currentSettings.font, STYLE_ATTRS.FONT))
    applyToggles(settingsToStyle(window._TCO.currentSettings.toggles, STYLE_ATTRS.TOGGLES))

    stopOptimizations = optimize(chatElement)

    const mouseEventsContainer = document.querySelector('.video-player__overlay')
    cleanupResize = makeResizable(chatContainer, mouseEventsContainer)
    cleanupDrag = makeDraggable(chatContainer, mouseEventsContainer, chatContainer.querySelector('.header'), {
      onDragEnd: _ => setSettings('position', styleToSettings(chatContainer.style, STYLE_ATTRS.POSITION)),
      excludedElements: chatContainer.querySelectorAll('.settings, .settings *')
    })
    return true
  }

  const toggle = createToggle()
  toggle.onclick = _ => {
    if (!chatContainer && !initialSetup())
      return
    enabled = !enabled
    if (enabled)
      enable()
    else
      disable()
    attachTo(chatElement, enabled ? chatContainer : initialParent)
  }
  const controls = document.querySelector('.video-player__overlay .player-controls__right-control-group')
  if (controls)
    controls.prepend(toggle)

  console.log(`Anu Twitch Chat Overlay initialized for VOD ${ currentVOD }`)
  window._TCO.initializing = false

  if (enabled) /* was enabled before the video switch */
    initialSetup()
}

const cleanUp = _ => {
  stopOptimizations?.()
  stopOptimizations = null
  if (cleanupDrag) {
    cleanupDrag()
    cleanupDrag = null
  }
  if (cleanupResize) {
    cleanupResize()
    cleanupResize = null
  }
  if (chatContainer && chatElement && initialParent)
    attachTo(chatElement, initialParent)
  for (const p of document.querySelectorAll('.video-player__overlay .tco-modal, .atco-injected-style'))
    p.remove()
  for (const p of document.querySelectorAll('#anu-chat-overlay-toggle'))
    p.remove()
  if (appendTo) {
    appendTo.remove()
    appendTo = null
    chatContainer = null
    chatElement = null
    initialParent = null
    console.log('Anu Twitch Chat Overlay cleaned up')
  }
}

whenElementLoaded(document.body, 'player-controls__right-control-group', async _ => {
  await getGlobalSettings()
  cleanUp()
  await init(getCurrentVOD())
})

whenUrlChanged(async _ => {
  await getGlobalSettings()
  const oldVideo = window._TCO.currentVOD,
        newVideo = getCurrentVOD()
  if (newVideo === oldVideo)
    return
  cleanUp()
  await init(newVideo)
}, false)