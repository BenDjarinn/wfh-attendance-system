import deskIllustration from '../assets/wfh-desk.svg'

export default function PhotoGuide() {
  return <aside className="photo-guide" aria-labelledby="photo-guide-title">
    <h2 id="photo-guide-title">Panduan foto WFH</h2>
    <figure><img src={deskIllustration} width="800" height="500" alt="Ilustrasi meja kerja terang dengan laptop terbuka menampilkan dokumen pekerjaan, buku catatan, dan lampu meja." />
      <figcaption>Contoh ilustrasi: meja kerja terlihat jelas dan pekerjaan terbuka di laptop.</figcaption></figure>
    <ul className="photo-checklist">
      <li>Foto setup kerja kamu hari ini, termasuk meja dan laptop atau monitor.</li>
      <li>Tampilkan pekerjaan yang sedang dibuka; hindari data pribadi atau rahasia di layar.</li>
      <li>Pastikan pencahayaan cukup, fokus tajam, dan foto tidak buram atau gelap.</li>
      <li>Unggah foto sendiri, bukan gambar contoh di halaman ini.</li>
    </ul>
  </aside>
}
