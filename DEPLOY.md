# Deploy

Frontend Vite + React. Backend: 5 serverless function di `api/`, semua dijaga header `x-app-key`.

## Endpoint

```
POST /api/chat    { messages:[{role,content}] } -> { reply }
POST /api/tts     { text }                      -> audio/mpeg
POST /api/vision  { image }                     -> { reply }   image = base64 JPEG
POST /api/stt     { audio, mime }               -> { text }    audio = base64 rekaman VN
GET  /api/kv                                    -> { chats, srs, custom, streak }
PUT  /api/kv/:key { v }                          -> { ok, stored }
```

Kalau `x-app-key` tidak cocok, semua endpoint balas `401 {"error":"kode salah"}`.

## Environment variable di Vercel

Wajib:

```
APP_KEY           kode akses yang diketik Zeaa di layar gerbang
CHAT_API_KEY      key provider OpenAI-compatible
CHAT_BASE_URL     default https://api.logits.com/v1
CHAT_MODEL        default deepseek/deepseek-v4.1-flash
```

Untuk suara dan transkrip:

```
ELEVENLABS_API_KEY   wajib untuk stt. untuk tts, kalau kosong atau gagal, otomatis ke Google TTS
ELEVENLABS_VOICE_ID  default Xb7hH8MSUJpSbSDYk0k2 (Alice, premade)
STT_MODEL            default scribe_v1
VISION_MODEL         default ikut CHAT_MODEL (model logits menerima input gambar)
CHAT_MAX_TOKENS      default 900
```

Sinkron lintas device, pilih salah satu:

```
# cara gratis, tanpa layanan baru: gist privat
GH_TOKEN       token GitHub dengan scope gist
GH_GIST_ID     id gist privat tempat menyimpan zeaa.json

# alternatif kalau nanti mau Upstash / Vercel KV
KV_REST_API_URL
KV_REST_API_TOKEN
```

Urutan prioritas: Upstash dulu, lalu gist, lalu tidak ada. Kalau semuanya kosong,
`/api/kv` tetap 200 dengan `x-kv-backend: none`, dan progres hanya tersimpan di
localStorage device masing-masing. App tetap jalan.

## Yang dikerjakan di sisi app

```
src/api.js    cache audio TTS di IndexedDB. kalimat yang sudah pernah dibacakan
              tidak memotong kuota lagi. diukur: 2 klik putar = 1 request.
src/tone.js   skor nada dari kontur pitch rekaman (autokorelasi 8 kHz),
              bukan dari teks STT. STT menormalkan nada, jadi 妈 dan 骂 bisa
              sama-sama terbaca "ma" dan skor teks jadi menipu.
```

`src/tone.js` punya harness sendiri: `node test_tone.mjs` dari folder induk.
Isinya 11 cek: parsing pinyin, klasifikasi empat nada dari gelombang sintetis,
satu rekaman berisi empat nada berurutan, dan perhitungan skor.

Batasan yang jujur: penilai nada ini menangkap arah nada (datar, naik, turun,
turun lalu naik), bukan menilai kualitas suara atau kefasihan. Pada rekaman
sintetis yang nadanya sesuai target hasilnya 4 dari 4; pada suara manusia asli
angka itu akan lebih rendah, dan itu wajar.

## Jebakan yang sudah ketemu dan sudah ditangani

```
1. ElevenLabs plan free MENOLAK library voice dengan 402
   "Free users cannot use library voices via the API".
   itu bukan butuh upgrade. ganti voice id ke premade, selesai.
   premade yang sudah dites jalan di akun free: Alice Xb7hH8MSUJpSbSDYk0k2,
   Sarah EXAVITQu4vr4xnSDxMaL, Laura FGY2WhTYpPnrIDTdsKH5.

2. Body function Vercel dibatasi 4.5 MB. base64 itu 4/3 ukuran asli,
   jadi api/stt.js dan api/vision.js membatasi input 2.800.000 karakter
   (~2.1 MB file). kalau dilewatkan, muncul 413 sebelum kode jalan.

3. Model reasoning (deepseek-v4.1-flash) menulis `reasoning` dulu.
   kalau max_tokens kecil, `content` kosong walau HTTP 200. default 900 aman.

4. useEffect yang mengembalikan nilai (tanpa kurung kurawal) bikin React 18
   memanggil nilai itu sebagai cleanup -> "destroy is not a function" ->
   seluruh halaman jadi blank. selalu tulis useEffect(() => { ... }).
```

## Deploy dari nol

```
npm install
vercel link
printf '%s' "<kode>" | vercel env add APP_KEY production --force --sensitive
vercel --prod
```

`env add` ke nama yang sudah ada butuh `--force`, dan env baru hanya terpakai
setelah deploy ulang.
