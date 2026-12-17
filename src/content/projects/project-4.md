---
title: "NodeWave Project Management System"
description: "Aplikasi manajemen proyek dengan kontrol akses berlapis (RBAC & ABAC), papan tugas berbasis dependensi, dan ringkasan standup harian otomatis."
problem: "Tim membutuhkan satu platform untuk mengatur dependensi tugas, mencegah konflik suntingan bersamaan lewat Optimistic Locking, dan membatasi data internal agar tidak bocor ke pihak klien."
tech: ["Next.js 16", "TypeScript", "Tailwind CSS", "Bun", "Hono", "Prisma", "PostgreSQL", "Zustand"]
role: "Developer — Arsitektur backend & frontend, sistem otorisasi berlapis, dan pemodelan basis data."
impact: "Kolaborasi tim berjalan dengan audit trail immutable, konflik data (race condition) tercegah di level transaksi, dan rekap harian terbentuk otomatis lewat Daily Standup Auto-Summary. [TBD: metrik adopsi tim / penghematan waktu]"
githubUrl: "https://github.com/FairuzAldaPerkasa/nodewave-frontend"
demoUrl: "https://nodewave-frontend-xi.vercel.app"
date: 2026-07-23
image: "../../assets/Project/NodeWave.png"
---
