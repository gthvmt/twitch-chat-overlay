const cullOffscreenMessages = require('./offscreen_culler')
const { createEmoteOptimizer } = require('./emote_optimizer')

module.exports = chatElement => {
  const stopCulling = cullOffscreenMessages(chatElement),
        emoteOptimizer = createEmoteOptimizer(chatElement, window._TCO.currentSettings.animatedEmotes)
  window._TCO.emoteOptimizer = emoteOptimizer

  return _ => {
    stopCulling()
    emoteOptimizer.destroy()
    if (window._TCO.emoteOptimizer === emoteOptimizer)
      window._TCO.emoteOptimizer = null
  }
}
