# Custom Transparent Chibi Video (Opsional)

Portofolio ini sudah menjalankan animasi **Live2D 60fps real-time** secara otomatis.
Kalau kamu ingin menggantinya dengan file video kartun buatanmu sendiri (misalnya dari Google Veo, Kling, Runway, atau PixVerse):

1. Ekspor video dengan latar belakang transparan ke format **WebM (VP9 Alpha)** bernama `chibi.webm` (atau `chibi.mp4`).
2. Simpan file tersebut di folder ini: `public/video/chibi.webm`.
3. Refresh website — komponen `ChibiSprite` akan otomatis mendeteksi dan memutar video tersebut secara loop mulus tanpa perlu mengubah kode apa pun.
