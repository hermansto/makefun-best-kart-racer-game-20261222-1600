# GLOWLINE GP — strategy

Entry for `best-kart-racer-game-20261222-1600` (make.fun, program/v1, Games).

## One-line pitch (judul terkunci dari plan Cika)

GLOWLINE GP — every drift burns a glowing groove the next kart can ride: the
racing line is a resource you leave behind · 24 layouts · 8 karts · 12 items ·
3-lap finishes.

## Twist (tidak dimiliki top5 edisi racing/flight)

Setiap drift menorehkan **groove pijar** di aspal. Groove itu:
- tersisa beberapa lap, warna per kart;
- memberi boost ke kart apa pun yang menumpanginya (termasuk rival);
- jadi ekonomi balapan: pilih garis yang diwariskan atau direbut.

## Target skor (dari plan)

- Ambang top5 teradjustasi: 857.787 (pembanding flight-1219/1220).
- Median field: 486.052 (FAIL mutlak di bawah ini).
- Ambang rank50: 736.696.

## Rubrik judge (urutan penting)

1. Game kart racer lengkap di screenshot: track, karts on a grid, items you
   pick up, lap counter, finish you can cross first.
2. Fun/depth: racing lines worth learning, items that create comebacks,
   shortcuts yang ditemukan dengan mencoba.
3. Feel/polish: drift dengan intent, boost yang terbaca, hit yang memutar sekali.
4. Look/originality: tepi track jelas, kart beda warna, item terbaca sebelum kena.
5. Structure: outline source terpisah per file, nama file/fungsi jelas.

## Konsekuensi desain

- 4 screenshot sinematik satu-scene: grid start, drift+groove pijar, pickup
  item, finish/lap counter. Tanpa panel/contact sheet.
- 24 layout (12 sirkuit x 2 arah), 8 karts (warna & stat beda), 12 items
  dengan counter-play, 3 lap, time-attack.
- File di `game/src/` dipisah per tanggung jawab: config, tracks, kart,
  groove, items, ai, race, render, hud, audio, input, random, main.
- Semua asset prosedural (canvas + WebAudio), tanpa network, tanpa library
  komersial.

## Gate yang sudah lolos

- plan: plans/best-kart-racer-game-20261222-1600.md (ada)
- opens_at 2026-12-22T16:00:00Z sudah lewat; acceptingSubmissions=true
- paid_gate --build exit 0 (gratis, entryFeeUsd null)
- kuota submit 0/6 UTC hari ini; kuota hanya menggate submit Sarah
