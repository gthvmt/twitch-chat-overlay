const addClass = (element, klass) => {
  if (!element)
    return
  if (element.classList) {
    element.classList.add(klass)
    return
  }
  if (!hasClass(element, klass))
    element.className = `${ element.className } ${ klass }`.trim()
}

const removeClass = (element, klass) => {
  if (!element)
    return
  if (element.classList) {
    element.classList.remove(klass)
    return
  }
  element.className = element.className.replace(klass, '').replace(/\s+/g, ' ').trim()
}

const hasClass = (element, klass) => {
  if (!element)
    return false
  if (element.classList)
    return element.classList.contains(klass)
  return ` ${ element.className } `.includes(` ${ klass } `)
}

module.exports = {
  addClass,
  removeClass,
  hasClass
}