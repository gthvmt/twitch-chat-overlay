const whenElementLoaded = (container, klass, whenFound) => {
  const containsKlass = node => {
    if (!node || node.nodeType !== 1)
      return false
    if (node.classList && node.classList.contains(klass))
      return true
    return node.getElementsByClassName && node.getElementsByClassName(klass).length > 0
  }

  const checkMutations = mutations => {
    for (let i = 0; i < mutations.length; i++) {
      const added = mutations[i].addedNodes
      for (let j = 0; j < added.length; j++) {
        if (containsKlass(added[j])) {
          whenFound()
          return
        }
      }
    }
  }

  const observer = new MutationObserver(checkMutations)
  observer.observe(container, {
    childList: true,
    subtree: true
  })

  if (containsKlass(container))
    whenFound()

  return observer
}

const whenClassToggled = (element, klass, whenFound) => {
  const checkMutations = mutations => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i]
      const wasInOld = ` ${ m.oldValue || '' } `.includes(` ${ klass } `),
            isInNew = m.target.classList ? m.target.classList.contains(klass) : ` ${ m.target.className } `.includes(` ${ klass } `)
      if (wasInOld !== isInNew) {
        whenFound()
        break
      }
    }
  }

  const observer = new MutationObserver(checkMutations)
  observer.observe(element, {
    attributes: true,
    attributeOldValue: true,
    attributeFilter: ['class']
  })
  whenFound()
  return observer
}

const whenSizeChanged = (element, whenFound) => {
  const checkMutations = mutations => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i]
      const oldSize = {
              w: ((m.oldValue || "").match(/(^|(; ))width: ([^;]+);/) || [, , , ""])[3],
              h: ((m.oldValue || "").match(/(^|(; ))height: ([^;]+);/) || [, , , ""])[3]
            },
            newSize = {
              w: m.target.style.width,
              h: m.target.style.height
            }
      if (oldSize.w !== newSize.w || oldSize.h !== newSize.h) {
        whenFound()
        break
      }
    }
  }

  const observer = new MutationObserver(checkMutations)
  observer.observe(element, {
    attributes: true,
    attributeOldValue: true,
    attributeFilter: ['style']
  })
  checkMutations([{ oldValue: "", target: element }])
  return observer
}

const whenUrlChanged = (onChange, triggerOnSetup = false) => {
  /* TODO: use listener instead of timeout */
  let oldUrl = window.location.href
  setInterval(_ => {
    const newUrl = window.location.href
    if (newUrl !== oldUrl) {
      oldUrl = newUrl
      onChange(newUrl)
    }
  }, 1000)
  if (triggerOnSetup)
    onChange(oldUrl)
}

module.exports = {
  whenElementLoaded,
  whenClassToggled,
  whenSizeChanged,
  whenUrlChanged
}