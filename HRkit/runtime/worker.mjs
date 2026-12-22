import { loadPyodide } from './pyodide.mjs'

// Sama välilehti käyttää yhtä virtuaalista tiedostojärjestelmää. Sivun
// päivitys hävittää sen. Verkkopalvelimelta luetaan vain julkiset resurssit.
async function start() {
  const indexURL = new URL('./',import.meta.url).href
  const [python,archive] = await Promise.all([
    loadPyodide({indexURL,packageBaseUrl:indexURL,env:{PYTHONTZPATH:'/home/pyodide/zones'}}),
    fetch(new URL('./demo.zip',import.meta.url)).then(response=>{
      if (!response.ok) throw new Error('Demon tiedostot puuttuvat.')
      return response.arrayBuffer()
    }),
  ])
  python.unpackArchive(archive,'zip')
  return python.runPython('import bridge\nbridge.start()\nbridge.call')
}

let call
self.onmessage = async ({data:{id,request}}) => {
  try {
    if (request.kind === 'boot') {
      call = await start()
      self.postMessage({id})
      return
    }
    const response = JSON.parse(call(JSON.stringify(request)))
    self.postMessage({id,...response})
  } catch (error) {
    const boot = request.kind === 'boot'
    if (boot) console.error(error)
    self.postMessage({id,error:boot
      ? 'Demon käynnistys epäonnistui. Tarkista yhteys ja lataa sivu uudelleen.'
      : 'Toimintoa ei voitu suorittaa. Tarkista tiedot ja yritä uudelleen.'})
  }
}
