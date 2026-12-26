# Spesifikasi Keamanan Firestore — Buku Kas Usaha & Keluarga

## 1. Data Invariants
1. Seluruh dokumen berada di bawah `/users/{userId}` dan hanya dapat dibaca, dibuat, diubah, atau dihapus oleh pemilik terverifikasi (`request.auth.uid == userId` dan `request.auth.token.email_verified == true`).
2. Tidak ada dokumen PII seperti email atau nomor telepon yang disimpan di `/users/{userId}`.
3. `ownerId` / `uid` dan `createdAt` bersifat immutable setelah dokumen dibuat.
4. `createdAt` dan `updatedAt` harus selalu sama dengan `request.time`.
5. `AllocationSettings` hanya mengizinkan `settingId == 'allocation'`, seluruh nilai persentase berupa integer `0..100`, dan jumlah keempatnya tepat `100`.
6. `Transaction` wajib memiliki `sheet` dalam `['kasKeluarga', 'kasUsaha']`, `tanggal` berformat `YYYY-MM-DD`, `keterangan` `1..240` karakter, `masuk >= 0`, `keluar >= 0`, minimal satu dari `masuk`/`keluar > 0`.
7. Jika `sheet == 'kasKeluarga'` dan `keluar > 0`, maka `category` wajib salah satu dari `['donates', 'invests', 'wants', 'needs']`. Jika `sheet == 'kasUsaha'`, maka `category` wajib `null`.
8. Tidak ada blanket read maupun `list` tanpa verifikasi `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read/write**: `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-tenant get/list**: User A membaca `/users/{userB}/transactions` -> `PERMISSION_DENIED`.
4. **Identity spoofing on create**: `ownerId: "userB"` pada path `/users/{userA}/transactions/tx1` -> `PERMISSION_DENIED`.
5. **Shadow/Ghost field on create**: Menyisipkan `isAdmin: true` pada `Transaction` atau `UserProfile` -> `PERMISSION_DENIED`.
6. **Shadow update**: Mengubah `createdAt` atau menyisipkan field tak dikenal saat `update` -> `PERMISSION_DENIED`.
7. **ID poisoning**: Document ID sepanjang 200 karakter atau mengandung spasi/`$` -> `PERMISSION_DENIED`.
8. **Missing category on Kas Keluarga outflow**: `{ sheet: "kasKeluarga", keluar: 50000, category: null }` -> `PERMISSION_DENIED`.
9. **Non-null category on Kas Usaha**: `{ sheet: "kasUsaha", keluar: 50000, category: "needs" }` -> `PERMISSION_DENIED`.
10. **Invalid allocation sum**: `{ donatesPct: 50, investsPct: 50, wantsPct: 50, needsPct: 0 }` (total 150) -> `PERMISSION_DENIED`.
11. **Zero-amount transaction**: `{ masuk: 0, keluar: 0 }` -> `PERMISSION_DENIED`.
12. **Client-forged timestamp**: `createdAt: Timestamp(2020-01-01)` != `request.time` -> `PERMISSION_DENIED`.
13. **Asset invariants**: `Asset` wajib memiliki `jenisAset` `1..80` karakter, `lokasiProduk` `1..160` karakter, `nilaiPokok >= 0`, `tanggalBeli` berformat `YYYY-MM-DD`, dan `tanggalJatuhTempo` berupa `null` atau `YYYY-MM-DD`.
14. **Cross-tenant/shadow write on Asset**: Mengubah `ownerId`/`createdAt`, menyisipkan field liar, atau mengirim nilai negatif/tanggal salah pada `/users/{userId}/assets/{assetId}` -> `PERMISSION_DENIED`.
15. **Target invariants**: `Target` wajib memiliki `namaTarget` `1..120` karakter, `kebutuhanDana >= 0`, `pencapaianSaatIni >= 0`, dan `targetWaktu` berupa `null` atau `YYYY-MM-DD`.
16. **Cross-tenant/shadow write on Target**: Mengubah `ownerId`/`createdAt`, menyisipkan field liar, atau mengirim nilai negatif/tanggal salah pada `/users/{userId}/targets/{targetId}` -> `PERMISSION_DENIED`.
17. **Debt invariants**: `Debt` wajib memiliki `namaUtang` `1..120` karakter, `angsuranPerBulan >= 0`, `tanggalJatuhTempo` berformat `YYYY-MM-DD`, dan `status` dalam `['belum_lunas', 'lunas']`.
18. **Cross-tenant/shadow write on Debt**: Mengubah `ownerId`/`createdAt`, menyisipkan field liar, mengirim `status` tidak dikenal, atau mengirim nominal negatif/tanggal salah pada `/users/{userId}/debts/{debtId}` -> `PERMISSION_DENIED`.
19. **Receivable invariants**: `Receivable` wajib memiliki `tanggalPinjam` berformat `YYYY-MM-DD`, `namaPeminjam` `1..120` karakter, `keperluan` `1..200` karakter, `jumlah >= 0`, `rencanaBayar` `0..120` karakter, dan `status` dalam `['belum_lunas', 'lunas']`.
20. **Cross-tenant/shadow write on Receivable**: Mengubah `ownerId`/`createdAt`, menyisipkan field liar, mengirim `status` tidak dikenal, atau mengirim nominal negatif/tanggal salah pada `/users/{userId}/receivables/{receivableId}` -> `PERMISSION_DENIED`.


