// Browser-only regression fixture. It never forwards API calls to real services.
export function installSessionHarness(role) {
  const originalFetch = window.fetch.bind(window)
  let sequence = 0
  let holdNext = false
  let expireNext = false
  let held = null
  const events = []
  const panel = document.createElement('section')
  panel.setAttribute('aria-label', 'Kontrol regresi sesi')
  panel.style.cssText = 'padding:16px;background:#eef3ff;color:#111;font:14px system-ui;border-bottom:2px solid #345'
  panel.innerHTML = '<h2>Fixture regresi sesi — API sintetis</h2><p>Aplikasi asli; tidak ada request API yang diteruskan ke backend.</p><button type="button" data-harness="hold">Tahan request berikutnya</button> <button type="button" data-harness="release" disabled>Lepas 401 lama</button> <button type="button" data-harness="expire">401 untuk request aktif berikutnya</button><pre aria-label="Log regresi sesi" aria-live="polite"></pre>'
  document.body.prepend(panel)
  const output = panel.querySelector('pre')
  const release = panel.querySelector('[data-harness="release"]')
  function record(message) {
    events.push(message)
    output.textContent = events.join('\n')
  }
  panel.querySelector('[data-harness="hold"]').addEventListener('click', () => {
    if (held || holdNext) return
    holdNext = true
    record('ARMED: request fitur berikutnya ditahan')
  })
  release.addEventListener('click', () => {
    if (!held) return
    const pending = held
    held = null
    release.disabled = true
    record(`RELEASED_401: sesi ${pending.session}; aborted=${pending.signal?.aborted ?? false}`)
    // Deliberately deliver even after abort to make the stale-response check adversarial.
    pending.resolve(Response.json({ message: 'Synthetic expired session' }, { status: 401 }))
  })
  panel.querySelector('[data-harness="expire"]').addEventListener('click', () => {
    expireNext = true
    record('ARMED: request fitur aktif berikutnya mendapat 401')
  })
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href)
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return originalFetch(input, init)
    if (url.pathname === '/api/login') {
      sequence += 1
      record(`LOGIN: sesi ${sequence}`)
      const payload = { sub: 1, portal: role === 'HR_ADMIN' ? 'hr' : 'employee', exp: Math.floor(Date.now() / 1000) + 900, fixtureSequence: sequence }
      return Response.json({ role, accessToken: `e30.${btoa(JSON.stringify(payload)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}.synthetic-signature` })
    }
    const headers = new Headers(init.headers)
    let session = 'unknown'
    try { session = JSON.parse(atob(headers.get('Authorization').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).fixtureSequence } catch { /* Invalid fixture token. */ }
    const method = init.method ?? 'GET'
    const isFeature = role === 'HR_ADMIN'
      ? url.pathname === '/api/employees' && method === 'GET'
      : url.pathname === '/api/attendances' && method === 'POST'
    if (isFeature && holdNext) {
      holdNext = false
      const promise = new Promise(resolve => { held = { resolve, signal: init.signal, session } })
      init.signal?.addEventListener('abort', () => record(`ABORTED: sesi ${session}`), { once: true })
      release.disabled = false
      record(`HELD: sesi ${session}`)
      return promise
    }
    if (isFeature && expireNext) {
      expireNext = false
      record(`CURRENT_401: sesi ${session}`)
      return Response.json({ message: 'Synthetic expired session' }, { status: 401 })
    }
    if (url.pathname === '/api/employees' && method === 'GET') return Response.json({ items: [], nextCursor: null })
    if (url.pathname === '/api/attendances' && method === 'GET') return Response.json({ items: [], nextCursor: null })
    if (url.pathname === '/api/attendances' && method === 'POST') return Response.json({ id: 9001 }, { status: 201 })
    throw new Error(`Unexpected fixture API: ${method} ${url.pathname}`)
  }
  record(`READY: ${role}`)
}
