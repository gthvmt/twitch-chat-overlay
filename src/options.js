require('./tco')
const { getGlobalSettings, setGlobalSettings } = require('./settings')

const init = async _ => {
  await getGlobalSettings()
  const debugEl = document.querySelector('#DEBUG')
  const force_vod_checkbox = document.querySelector('#force_vod')
  const syncDebug = () => {
    if (debugEl)
      debugEl.textContent = JSON.stringify(window._TCO.currentGlobalSettings)
  }
  force_vod_checkbox.addEventListener('change', e => {
    setGlobalSettings('forceVod', e.target.checked ? 'true' : 'false')
    syncDebug()
  })

  force_vod_checkbox.checked = window._TCO.currentGlobalSettings.forceVod === 'true'
  syncDebug()
}

document.addEventListener('DOMContentLoaded', init)