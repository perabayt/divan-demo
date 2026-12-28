// Geliştirme denemesi: bir rolle bütün ekranları açar, menüde olmayanların "yetkiniz yok" verdiğini,
// menüdekilerde her düğmeye basıldığında hata çıkmadığını denetler. Depoya girmez (public/demo yok sayılır).
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const ROTALAR = ['/', '/gelen', '/yazi', '/imza', '/dosyalar', '/arama', '/hazine', '/kep', '/kalite', '/vekalet', '/dogrulama', '/raporlar', '/yonetim/rehber', '/yonetim/sablonlar', '/yonetim/roller', '/yonetim/entegrasyonlar', '/yonetim/islem-kaydi', '/yonetim/kvkk', '/yonetim/guvenlik']
const ATLA = /Çıkış|Oturumu kapat|sıfırla|Yazdır|Vatandaş sayfası|Excel|PDF|Vekil olarak gir|Ana içeriğe/i

export async function tara({ dugme = true, herEkran = false } = {}) {
  const hatalar = []
  const eskiErr = console.error
  console.error = (...a) => { hatalar.push(a.map(String).join(' ').slice(0, 200)); eskiErr(...a) }
  window.onerror = (m) => hatalar.push('onerror: ' + m)
  const menu = new Set([...document.querySelectorAll('aside a[href^="#/"], nav a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))
  const sonuc = []
  for (const r of ROTALAR) {
    location.hash = r
    await bekle(1300)
    const yetkisiz = document.body.innerText.includes('Bu ekran için yetkiniz yok')
    const sorun = document.body.innerText.includes('bir sorun çıktı')
    const menude = menu.has(r)
    const satir = { r, menude, yetkisiz, sorun, basilan: 0 }
    if ((menude || herEkran) && !yetkisiz && dugme) {
      const tum = [...new Set([...document.querySelectorAll('main button')].map((b) => b.innerText.trim()).filter((t) => t && !ATLA.test(t)))]
      if (tum.length > 30) satir.sinirAsti = tum.length
      const metinler = tum.slice(0, 30)
      for (const t of metinler) {
        location.hash = r
        await bekle(350)
        const b = [...document.querySelectorAll('main button')].find((x) => x.innerText.trim() === t)
        if (!b || b.disabled) continue
        b.click()
        satir.basilan++
        await bekle(450)
        if (document.body.innerText.includes('bir sorun çıktı')) satir.sorun = 'düğme: ' + t
        if (document.querySelector('[role=dialog]')) await bekle(900) // açılış hareketi bitsin, kapanan pencere ölçülmesin
        for (const d of document.querySelectorAll('[role=dialog]')) { const o = olc(d); if (o.length) (satir.pencere ||= []).push(t + ' → ' + o.join(' | ')) }
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        await bekle(document.querySelector('[role=dialog]') ? 900 : 250)
      }
    }
    sonuc.push(satir)
  }
  console.error = eskiErr
  const uyumsuz = sonuc.filter((s) => (!herEkran && s.menude === s.yetkisiz) || s.sorun || s.pencere)
  return { menu: [...menu], uyumsuz, sinirAsan: sonuc.filter((s) => s.sinirAsti).map((s) => s.r + ':' + s.sinirAsti), hatalar: [...new Set(hatalar)].slice(0, 15), toplamBasilan: sonuc.reduce((a, s) => a + s.basilan, 0) }
}

export function baslat(o) {
  window.__tara = null
  tara(o).then((s) => { window.__tara = s })
}

export function rol(r) {
  for (const s of [localStorage, sessionStorage]) {
    const v = s.getItem('divan-oturum-v1')
    if (v) { const o = JSON.parse(v); o.rol = r; o.giris = true; o.kapali = []; delete o.kisi; s.setItem('divan-oturum-v1', JSON.stringify(o)) }
  }
  location.hash = '/'
  location.reload()
}

const ROL_AD = { ust: 'Başkan / Genel Sekreter', ozelKalem: 'Özel Kalem Müdürü', daireBaskani: 'Daire Başkanı', subeMuduru: 'Şube Müdürü', memur: 'Memur (hazırlayan)', evrak: 'Evrak kayıt birimi', arsiv: 'Arşiv sorumlusu', kalite: 'Kalite yöneticisi', denetci: 'Denetçi', sistem: 'Sistem yöneticisi' }
async function rolSec(k) {
  document.querySelector('button[aria-label="Rol değiştir"]').click()
  await bekle(500)
  const b = [...document.querySelectorAll('[data-tur="rol"] button')].find((x) => x.innerText.split('\n').map((s) => s.trim()).includes(ROL_AD[k]))
  b.click()
  await bekle(1500)
}
export function hepsi(roller) {
  window.__hepsi = null
  ;(async () => {
    const out = {}
    for (const k of roller) {
      await rolSec(k)
      out[k] = await tara()
    }
    window.__hepsi = out
  })()
}

/* ---------- Düzen ölçümü: başlık çakışması, taşan hücre, kelime ortasından bölünme ---------- */
const kelimeBolundu = (root) => {
  const l = []
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const rg = document.createRange()
  while (w.nextNode()) {
    const n = w.currentNode
    const t = n.nodeValue
    if (!t || !t.trim() || !n.parentElement || n.parentElement.closest('svg,[aria-hidden="true"],.sr-only')) continue
    const re = /\S{3,}/g
    let m
    while ((m = re.exec(t))) {
      rg.setStart(n, m.index)
      rg.setEnd(n, m.index + m[0].length)
      const rs = [...rg.getClientRects()].filter((r) => r.width > 0)
      if (rs.length > 1 && Math.abs(rs[0].top - rs[rs.length - 1].top) > 4) l.push(m[0])
    }
  }
  return l
}
export function olc(kok) {
  const r = []
  const main = kok || document.querySelector('main')
  if (!main) return ['main yok']
  const mr = main.getBoundingClientRect()
  main.querySelectorAll('[role=row]').forEach((row) => {
    const cells = [...row.querySelectorAll(':scope > [role=columnheader]')]
    if (!cells.length) return
    const rr = row.getBoundingClientRect()
    cells.forEach((c, i) => {
      const b = c.getBoundingClientRect()
      if (c.scrollWidth > c.clientWidth + 1) r.push('başlık kesik: ' + c.innerText)
      if (b.right > rr.right + 1 || b.right > mr.right + 1) r.push('başlık taşıyor: ' + c.innerText)
      const n = cells[i + 1]
      if (n && b.right > n.getBoundingClientRect().left + 1) r.push('başlık çakışıyor: ' + c.innerText + ' / ' + n.innerText)
    })
  })
  main.querySelectorAll('thead th').forEach((c) => { if (c.scrollWidth > c.clientWidth + 1) r.push('th kesik: ' + c.innerText) })
  const kaydirmali = (e) => { for (let x = e.parentElement; x && x !== main; x = x.parentElement) { const o = getComputedStyle(x).overflowX; if (o === 'auto' || o === 'scroll') return true } return false }
  main.querySelectorAll('[role=cell], td').forEach((c) => {
    if (kaydirmali(c)) return
    const b = c.getBoundingClientRect()
    if (b.right > mr.right + 1) r.push('hücre ekran dışı: ' + c.innerText.slice(0, 30))
  })
  // Kartın dışına taşan öğe (yatay kaydırma isteyen kap hariç)
  main.querySelectorAll('.card').forEach((k) => {
    const cs = getComputedStyle(k)
    if (k.scrollWidth > k.clientWidth + 2 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') r.push('kart taşıyor: ' + (k.innerText.split('\n')[0] || '').slice(0, 30))
  })
  for (const k of kelimeBolundu(main)) r.push('kelime bölündü: ' + k)
  // Kısa etiket üç noktayla kesilmiş (uzun serbest metin değil): sığmalı ya da alt satıra geçmeli
  main.querySelectorAll('*').forEach((e) => {
    if (e.children.length > 2) return
    const cs = getComputedStyle(e)
    const kesik = (cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) || (cs.webkitLineClamp !== 'none' && cs.webkitLineClamp && e.scrollHeight > e.clientHeight + 1)
    if (!kesik) return
    const t = e.innerText.trim()
    if (t && t.length <= 45 && !e.closest('[data-yan-panel]')) r.push('kısa etiket kesik: ' + t)
  })
  if (kok) { const b = kok.getBoundingClientRect(); if (b.left < -1 || b.right > innerWidth + 1) r.push('pencere ekrandan taşıyor'); if (kok.scrollWidth > kok.clientWidth + 2 && !['auto', 'scroll'].includes(getComputedStyle(kok).overflowX)) r.push('pencere yatay taşıyor') }
  if (document.documentElement.scrollWidth > innerWidth + 1) r.push('sayfa yatay taşıyor')
  return [...new Set(r)]
}
/** Bütün ekranları dolaşıp ölçer; menü açık ve kapalı */
export async function duzen(roller) {
  window.__duzen = null
  const out = {}
  for (const k of roller) {
    await rolSec(k)
    await bekle(800)
    const menu = [...new Set([...document.querySelectorAll('aside a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))]
    for (const dar of [false, true]) {
      const d = JSON.parse(localStorage.getItem('divan-oturum-v1') || '{}')
      if (!!d.dar !== dar) { document.querySelector('header button[aria-label*="enü"]')?.click(); await bekle(500) }
      for (const r of menu) {
        location.hash = r
        await bekle(1700)
        const s = olc()
        if (s.length) out[`${k} ${dar ? 'dar' : 'açık'} ${r}`] = s
      }
    }
  }
  window.__duzen = { genislik: innerWidth, out }
}
export function duzenBaslat(roller) { duzen(roller) }

/** Telefon: mevcut rolle bütün ekranları dolaşır, yetkili olanları ölçer (rol(r) ile rol seçip yeniden çağır) */
export function telefon() {
  window.__telefon = null
  ;(async () => {
    const out = {}
    for (const r of ROTALAR) {
      location.hash = r
      await bekle(1700)
      if (document.body.innerText.includes('Bu ekran için yetkiniz yok')) continue
      const s = olc()
      if (s.length) out[r] = s
    }
    const d = await tara({ herEkran: true })
    window.__telefon = { genislik: innerWidth, olcum: out, dugme: { uyumsuz: d.uyumsuz, hatalar: d.hatalar, basilan: d.toplamBasilan } }
  })()
}
