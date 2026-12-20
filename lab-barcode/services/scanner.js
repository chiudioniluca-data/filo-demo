// Una sola sorgente attiva. Le immagini non escono dal browser.
export function createScanner(video, onCode, onError) {
  let reader, stream, timer, deadline, objectURL
  let generation = 0

  function stop() {
    generation++
    clearTimeout(timer)
    clearTimeout(deadline)
    stream?.getTracks().forEach(track => track.stop())
    stream = null
    video.srcObject = null
    video.hidden = true
    if (objectURL) URL.revokeObjectURL(objectURL)
    objectURL = null
  }

  function start() {
    stop()
    const { BrowserMultiFormatReader, BarcodeFormat } = globalThis.ZXingBrowser
    reader ??= new BrowserMultiFormatReader()
    reader.possibleFormats = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]
    deadline = setTimeout(() => fail('Tempo scaduto. Riprova o inserisci le cifre.'), 30000)
    return generation
  }

  function fail(message) {
    stop()
    onError(message)
  }

  function decode(source, rotate = false) {
    const w = source.videoWidth || source.naturalWidth
    const h = source.videoHeight || source.naturalHeight
    const limit = source === video ? 1280 : 2000
    const scale = Math.min(1, limit / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round((rotate ? h : w) * scale)
    canvas.height = Math.round((rotate ? w : h) * scale)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (rotate) {
      ctx.translate(canvas.width, 0)
      ctx.rotate(Math.PI / 2)
    }
    ctx.drawImage(source, 0, 0, w * scale, h * scale)
    try {
      return reader.decodeFromCanvas(canvas).getText()
    } catch {
      return null
    } finally {
      canvas.width = canvas.height = 1
    }
  }

  async function photo(file) {
    const id = start()
    try {
      const image = new Image()
      objectURL = URL.createObjectURL(file)
      image.src = objectURL
      await image.decode()
      if (id !== generation) return
      const code = decode(image) || decode(image, true)
      stop()
      if (code) onCode(code)
      else onError('Codice illeggibile o formato non supportato. Ritaglia un solo codice con margini bianchi.')
    } catch {
      if (id === generation) fail('Foto non leggibile. Prova con un JPEG o PNG.')
    }
  }

  async function live() {
    const id = start()
    if (!navigator.mediaDevices?.getUserMedia) return fail('Fotocamera non disponibile. Usa una foto o le cifre.')
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: {ideal:'environment'}, width:{ideal:1280} }
      })
      if (id !== generation) {
        media.getTracks().forEach(track => track.stop())
        return
      }
      stream = media
      for (const track of media.getVideoTracks()) {
        track.onended = () => { if (id === generation) fail('Fotocamera interrotta.') }
      }
      video.hidden = false
      video.srcObject = media
      await video.play()
      let last = null
      function scan() {
        if (id !== generation) return
        try {
          const code = video.readyState >= 2 ? decode(video) : null
          // Due fotogrammi concordi, poi chiusura prima della ricerca.
          if (code && code === last) {
            stop()
            onCode(code)
            return
          }
          last = code
          timer = setTimeout(scan, 180)
        } catch {
          fail('Errore di lettura. Usa una foto o le cifre.')
        }
      }
      scan()
    } catch (error) {
      if (id === generation) fail(error.name === 'NotAllowedError'
        ? 'Accesso alla fotocamera negato. Usa una foto o le cifre.'
        : 'Fotocamera non disponibile. Usa una foto o le cifre.')
    }
  }
  return { photo, live, stop }
}
