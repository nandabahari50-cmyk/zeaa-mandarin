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

Opsional, untuk sinkron lintas device:

```
KV_REST_API_URL      dari Upstash Redis (atau Vercel KV)
KV_REST_API_TOKEN
```

Kalau dua var KV kosong, `/api/kv` tetap 200 tapi `x-kv-backend: none`, dan
progres hanya tersimpan di localStorage device masing-masing. App tetap jalan.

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
