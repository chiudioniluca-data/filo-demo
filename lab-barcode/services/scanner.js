// Una sola sorgente attiva. Le immagini non escono dal browser.
export function createScanner(video, onCode, onError, torch) {
  let reader, stream, timer, deadline, objectURL
  let generation = 0

  function setupTorch(track, id) {
    try {
      if (!track?.getCapabilities?.().torch || !track.applyConstraints) return
      let active = false
      torch.hidden = false
      torch.disabled = false
      torch.setAttribute('aria-pressed', 'false')
      torch.onclick = async () => {
        if (id !== generation || torch.disabled) return
        torch.disabled = true
        try {
          await track.applyConstraints({advanced:[{torch: !active}]})
          if (id !== generation) return
          active = track.getSettings?.().torch ?? !active
          torch.setAttribute('aria-pressed', String(active))
        } catch {
          if (id === generation) torch.hidden = true
        } finally {
          if (id === generation) torch.disabled = false
        }
      }
    } catch { torch.hidden = true }
  }

  function stop() {
    generation++
    clearTimeout(timer)
    clearTimeout(deadline)
    torch.hidden = true
    torch.onclick = null
    stream?.getTracks().forEach(track => {
      track.onended = null
      try {
        if (track.getCapabilities?.().torch) {
          track.applyConstraints({advanced:[{torch:false}]}).catch(() => {})
        }
      } catch {}
      track.stop()
    })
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

  function decode(source, rotate = false, limit = 1280) {
    const w = source.videoWidth || source.naturalWidth || source.width
    const h = source.videoHeight || source.naturalHeight || source.height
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

  async function photo(file, report) {
    const notes = [file.type || 'Formato ignoto', file.size + ' byte']
    const id = start()
    // Confronto temporaneo dello stesso file senza conservarlo.
    if (report && file.size <= 12000000) {
      try {
        const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
        notes.push('Impronta ' + [...new Uint8Array(digest, 0, 8)]
          .map(n => n.toString(16).padStart(2, '0')).join(''))
      } catch {}
      if (id !== generation) return
    }
    try {
      const image = new Image()
      objectURL = URL.createObjectURL(file)
      image.src = objectURL
      await image.decode()
      if (id !== generation) return
      const w = image.naturalWidth, h = image.naturalHeight
      notes.push(w + '×' + h + (w > h ? ' orizzontale' : w < h ? ' verticale' : ' quadrata'))
      function attempt(rotation, limit) {
        const start = performance.now()
        const code = decode(image, rotation, limit)
        const scale = Math.min(1, limit / Math.max(w,h))
        notes.push(Math.round(w*scale) + '×' + Math.round(h*scale) +
          (rotation ? ' a 90°' : '') + (code ? ' letto ' : ' fallito ') +
          Math.round(performance.now()-start) + ' ms')
        return code
      }
      let code = attempt(false, 2000) || attempt(true, 2000)
      // Recupera dettagli persi nella riduzione, con un solo canvas limitato.
      if (!code && Math.max(w,h) > 2000) {
        const strip = document.createElement('canvas')
        bands: for (const rotate of [false, true]) {
          const length = rotate ? h : w
          const cross = rotate ? w : h
          const width = Math.min(4096, length)
          const height = Math.min(384, cross)
          const x = Math.floor((length - width) / 2)
          for (const fraction of cross <= height ? [.5] : [.5, .25, .75]) {
            await new Promise(resolve => setTimeout(resolve, 0))
            if (id !== generation) return
            const y = Math.max(0, Math.min(cross-height, Math.round(cross*fraction-height/2)))
            const started = performance.now()
            let status = 'non letto'
            try {
              strip.width = width
              strip.height = height
              const ctx = strip.getContext('2d')
              if (rotate) {
                ctx.translate(0, height)
                ctx.rotate(-Math.PI / 2)
                ctx.drawImage(image, y, x, height, width, 0, 0, height, width)
              } else {
                ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
              }
              code = reader.decodeFromCanvas(strip)?.getText()
              if (code) status = 'letto'
            } catch (error) {
              if (error.name === 'RangeError') status = 'memoria insufficiente'
            } finally {
              strip.width = strip.height = 1
            }
            notes.push((rotate ? 'Banda verticale ' : 'Banda ') + fraction*100 + '% ' +
              width + '×' + height + ' ' + status + ' ' + Math.round(performance.now()-started) + ' ms')
            if (status !== 'non letto') break bands
          }
        }
      }
      if (report) {
        if (!code) attempt(false, 1280)
        report(notes.join(' · '))
      }
      stop()
      if (code) onCode(code)
      else onError('Codice illeggibile o formato non supportato. Ritaglia un solo codice con margini bianchi.')
    } catch {
      if (id === generation) report?.(notes.join(' · '))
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
        track.onended = () => {
          if (id === generation) fail('Fotocamera interrotta.')
        }
      }
      video.hidden = false
      video.srcObject = media
      await video.play()
      if (id !== generation) return
      setupTorch(media.getVideoTracks()[0], id)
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
