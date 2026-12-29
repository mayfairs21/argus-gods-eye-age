// Reassemble byte blocks before decoding UTF-8, including characters split across parts.
;(() => {
  const rawFetch = window.fetch.bind(window)
  window.ageRawFetch = rawFetch
  window.fetch = async (input, options) => {
    const r = await rawFetch(input, options)
    if (typeof input !== 'string' || !/^\.?\/?data\/[^/?]+\.json(?:\?|$)/.test(input) || !r.ok) return r
    const bytes = new Uint8Array(await r.arrayBuffer())
    const response = b => new Response(b, {headers:{'Content-Type':'application/json'}})
    const decoder = new TextDecoder('utf-8',{fatal:true})
    if (!String.fromCharCode(...bytes.subarray(0,12)).startsWith('{"age_parts"')) return response(bytes)
    const index = JSON.parse(decoder.decode(bytes))
    const all = new Uint8Array(index.bytes)
    let offset = 0
    for (const [name,size] of index.age_parts) {
      if (!/^block-[a-f0-9]{64}\.bin$/.test(name)) throw Error('Invalid part name')
      const part = await rawFetch('data/'+name,options)
      if (!part.ok) throw Error('Missing snapshot part')
      const chunk = new Uint8Array(await part.arrayBuffer())
      if (chunk.length !== size) throw Error('Incomplete snapshot part')
      if (crypto.subtle) {
        const sum = new Uint8Array(await crypto.subtle.digest('SHA-256',chunk))
        const hex = Array.from(sum,x=>x.toString(16).padStart(2,'0')).join('')
        if ('block-'+hex+'.bin' !== name) throw Error('Snapshot checksum mismatch')
      }
      all.set(chunk,offset)
      offset += size
    }
    if (offset !== all.length) throw Error('Incomplete snapshot')
    return response(all)
  }
})()
