/* The words of the Wound Vision user guide, English and Malay, page for page the same. Two things read
   this file: docs/make-user-guide.mjs, which prints it, and help.js, the help bubble, which quotes it.
   Clinical advice does not belong here unless it names its source. Words in **bold** that name a button
   are the app's own, and stay in English in the Malay text, because the app is in English.

   To approve a language after the paper is signed: put the approver, the pages ticked and the code
   printed at the foot of that PDF into APPROVED. The code is made from the words themselves, so if any
   word changes later the approval no longer counts and the bubble goes back into hiding. */
export const VERSION = '0.5'
export const APPROVED = {
  en: { by: '', pages: [], words: '' },
  ms: { by: '', pages: [], words: '' } }

const en = {
  lang: 'en-GB', name: 'Wound Vision User Guide', sub: 'For doctors and nurses. Diabetic foot wounds only.',
  draft: 'DRAFT: not approved', page: 'page', about: v => `Describes the app at ${v}`,
  shots: { cam: 'The camera screen, with a demo photo', scale: 'Tapping two points on the ruler, with a demo photo' },
  pages: [
    { title: 'What does the AI do, and what do I do?', blocks: [
      ['p', 'Wound Vision helps you look at a diabetic foot wound in the same careful way each time. It is a **prototype**. Its training and checking are not finished. It does not replace your examination.'],
      ['table', ['The app does, from the photo', 'You do, at the bedside'], [
        ['Draws a line around the wound', 'Check that the line matches the wound'],
        ['Estimates slough and dead tissue from their colour', 'Check the depth, and probe to bone'],
        ['Estimates redness around the wound, once a scale is set', 'Check for warmth, swelling and pain'],
        ['Measures the wound area on **Healing**, once a scale is set', 'Check for pus, abscess, gangrene and signs of sepsis, and check the blood supply']]],
      ['h', 'Where each result comes from'],
      ['table', ['Tab', 'Comes from'], [
        ['**Findings**', 'The photo, and the signs you mark there yourself'],
        ['**Grading**: Wagner and Texas', 'Your own answers. The AI does not fill them in'],
        ['**Antibiotic**: infection severity and antibiotic support', 'Your own answers. No result shows until they are complete, unless there are signs of sepsis'],
        ['**Referral**: the note and its urgency', 'Your answers under Grading and Antibiotic, and what you type'],
        ['**Healing**', 'Two photos of the same wound on different dates']]],
      ['h', 'When the app is unsure'],
      ['ul', ['**Not assessed** means the app could not read it. It does not mean normal.',
        'If the photo is too dark, the AI stays off. Use your own examination.',
        'The app can miss a wound, or draw the line in the wrong place.']],
      ['box', 'You decide the diagnosis, the grade and the treatment. The **Antibiotic** tab is decision support, not a prescription.']] },
    { title: 'How do I take a good wound photo?', shot: 'cam', blocks: [
      ['box', 'No name, IC number, face, wristband or bed label in the photo.'],
      ['ol', ['Open **Findings** and press **Take photo**. Allow the camera if the phone asks.',
        'Put the whole wound inside the **oval**.',
        'Put a ruler in the **box**, level with the wound. Without it, the wound cannot be measured.',
        'Hold the phone flat to the wound, and keep still.',
        'When **Light** and **Focus** say good, press the round button.',
        'Look at the photo. Press **Use this photo**, or **Take again**.']],
      ['h', 'What the signals mean'],
      ['table', ['Signal', 'If it is not good'], [
        ['**Light**', 'Turn on a light near the foot. For a shiny spot, move the light to the side'],
        ['**Focus**', 'Rest your elbows and hold still'],
        ['**Distance**', 'Fit the whole wound in the oval. This is only a guide'],
        ['**Angle**', 'The phone cannot measure this. Judge it by eye']]],
      ['h', 'If something goes wrong'],
      ['ul', ['**“No wound found”**: if you can see the wound in the oval, press the button anyway.',
        '**Dark or blurred photo**: take it again. If you cannot, press **I cannot get a better one** and choose a reason.',
        '**At the next visit**: press **Match last photo** to copy the same view. The app keeps no photos, so you may have to choose the last one from your device.',
        '**Camera will not open**: press **Use the phone’s own camera**, or choose a photo from the gallery.']]] },
    { title: 'How do I set the scale with a ruler?', shot: 'scale', blocks: [
      ['p', 'A photo does not show real size. The app needs one known length in the photo before it can give centimetres.'],
      ['h', 'On Findings'],
      ['ol', ['Choose two marks on the ruler, for example 0 and 5 cm.',
        'Type the true length between them in the **cm** box. Here, type 5.',
        'Press **Set the scale from a known length**.',
        'Tap the first mark, then the second mark.',
        'The button changes to **Reset scale**. The scale is now set.']],
      ['box', '**Check the number in the cm box before you tap.** If it says 1 and you tap 10 cm of ruler, every length will be 10 times too small.'],
      ['h', 'On Healing'],
      ['ol', ['Type the true length in the **cm** box under the photo.', 'Press **Set scale**, then tap the two ends.', 'Do the same for the second photo.']],
      ['h', 'Good to know'],
      ['ul', ['Each new photo needs its own scale.',
        'Tapped the wrong place? Press **Reset scale** and tap again.',
        'The ruler must be level with the wound. If it is nearer or further away, the size will be wrong.',
        'No ruler? Any object of known length in the photo will do. A scale cannot be added if there is nothing to measure against.',
        'If the line around the wound is wrong, press **Measure the wound myself** on Findings, or **Measure length × width** on Healing.']]] },
    { title: 'What is saved, and for how long?', blocks: [
      ['table', ['What', 'Where', 'How long'], [
        ['Wound photos', 'Not saved by the app and not sent', 'Gone when you close the page'],
        ['Your Grading answers, the foot and the site', 'On this device only', 'Until you press **Finish this case**, or 12 hours after the last change'],
        ['What you type in the referral note', 'Not saved and not sent', 'Gone when you close the page. Copy or print it first'],
        ['Healing results: sizes, tissue and dates. Not the photo or its file name', 'On this device only', 'Until you press **Clear both**'],
        ['Counts of visits and of the steps done in an assessment, type of device, language', 'Sent to the app’s counter', 'Kept as totals. Each browser gets a random number, not linked to a person. No names, photos or findings']]],
      ['h', 'What is the case code?'],
      ['p', 'A code such as **L4M6** is made at random for each case, so that two cases are not mixed up. It is not the patient’s IC number or RN.'],
      ['h', 'On a shared ward device'],
      ['ul', ['Press **Finish this case** when you are done, so the next person does not see your answers.',
        'Press **Clear both** on Healing when you no longer need the results.',
        'Never put a patient’s name or IC number in a photo’s file name.',
        'The phone’s own camera may keep a copy of a photo in the gallery. Follow your hospital’s rules for that copy.']],
      ['h', 'Without internet'],
      ['p', 'Photos are read on the device itself. The first opening needs internet, and the page must stay open.'],
      ['p', 'This page does not cover the locked **Study team** tab, which keeps grading records for research. Ask the study lead about those.']] }],
  sign: { title: 'Approval', lead: 'Please check each page. The help window will quote only the pages approved here, word for word.',
    cols: ['Page', 'Agree', 'Change needed'],
    gaps: 'Not in this guide, because it needs an approved source', gapCols: ['Question', 'Answer and source (title, year, page)'],
    gapRows: ['How far should the phone be from the wound?', 'Which ruler should be used?', 'How should the foot be positioned?', 'Should the wound be cleaned before the photo?', 'Who should staff contact for help with the app?'],
    who: ['Contents approved by', 'Data and privacy checked by'], whoCols: ['', 'Name and post', 'Signature', 'Date'],
    help: 'Help window', helpLead: 'Besides quoting pages 1 to 4, the help window says only these words.', helpRows: ['On screen at all times', 'What it can do', 'When the answer is not in the guide', 'When asked for a diagnosis, grade or medicine', 'When a name or IC number may have been typed'],
    foot: 'If any wording changes after signing, that language is switched off in the app until it is approved again.' } }

const ms = {
  lang: 'ms', name: 'Panduan Pengguna Wound Vision', sub: 'Untuk doktor dan jururawat. Luka kaki diabetes sahaja.',
  draft: 'DRAF: belum diluluskan', page: 'muka surat', about: v => `Menerangkan aplikasi versi ${v}`,
  shots: { cam: 'Skrin kamera, dengan gambar contoh', scale: 'Menyentuh dua titik pada pembaris, dengan gambar contoh' },
  pages: [
    { title: 'Apa yang AI buat, dan apa yang saya buat?', blocks: [
      ['p', 'Wound Vision membantu anda menilai luka kaki diabetes dengan cara teliti yang sama setiap kali. Ia masih **prototaip**. Latihan dan pengesahannya belum selesai. Ia tidak menggantikan pemeriksaan anda.'],
      ['table', ['Aplikasi buat, daripada gambar', 'Anda buat, di sisi katil'], [
        ['Melukis garisan di sekeliling luka', 'Semak sama ada garisan itu sepadan dengan luka'],
        ['Menganggar slough dan tisu mati berdasarkan warna', 'Periksa kedalaman, dan lakukan ujian probe-to-bone'],
        ['Menganggar kemerahan di sekeliling luka, selepas skala ditetapkan', 'Periksa kehangatan, bengkak dan sakit'],
        ['Mengukur luas luka di **Healing**, selepas skala ditetapkan', 'Periksa nanah, abses, gangren, tanda sepsis dan bekalan darah']]],
      ['h', 'Dari mana datangnya setiap keputusan'],
      ['table', ['Tab', 'Datang daripada'], [
        ['**Findings**', 'Gambar, dan tanda yang anda sendiri tandakan di situ'],
        ['**Grading**: Wagner dan Texas', 'Jawapan anda sendiri. AI tidak mengisinya'],
        ['**Antibiotic**: tahap jangkitan dan sokongan antibiotik', 'Jawapan anda sendiri. Keputusan tidak dipaparkan sehingga jawapan lengkap, kecuali ada tanda sepsis'],
        ['**Referral**: nota rujukan dan tahap segera', 'Jawapan anda di Grading dan Antibiotic, dan apa yang anda taip'],
        ['**Healing**', 'Dua gambar luka yang sama pada tarikh berbeza']]],
      ['h', 'Apabila aplikasi tidak pasti'],
      ['ul', ['**Not assessed** bermaksud aplikasi tidak dapat membacanya. Ia tidak bermaksud normal.',
        'Jika gambar terlalu gelap, AI tidak digunakan. Bergantung pada pemeriksaan anda sendiri.',
        'Aplikasi boleh terlepas luka, atau melukis garisan di tempat yang salah.']],
      ['box', 'Anda yang menentukan diagnosis, gred dan rawatan. Tab **Antibiotic** ialah sokongan keputusan, bukan preskripsi.']] },
    { title: 'Bagaimana mengambil gambar luka yang baik?', shot: 'cam', blocks: [
      ['box', 'Jangan ada nama, nombor kad pengenalan, muka, gelang tangan atau label katil dalam gambar.'],
      ['ol', ['Buka **Findings** dan tekan **Take photo**. Benarkan kamera jika telefon bertanya.',
        'Letakkan seluruh luka di dalam **bujur**.',
        'Letakkan pembaris di dalam **kotak**, sama aras dengan luka. Tanpa pembaris, luka tidak dapat diukur.',
        'Pegang telefon selari dengan permukaan luka, dan jangan bergerak.',
        'Apabila **Light** dan **Focus** menunjukkan good, tekan butang bulat.',
        'Lihat gambar itu. Tekan **Use this photo**, atau **Take again** untuk ambil semula.']],
      ['h', 'Maksud setiap isyarat'],
      ['table', ['Isyarat', 'Jika tidak baik'], [
        ['**Light** (cahaya)', 'Pasang lampu berhampiran kaki. Jika ada tompok berkilat, alihkan lampu ke tepi'],
        ['**Focus** (fokus)', 'Sokong siku anda dan jangan bergerak'],
        ['**Distance** (jarak)', 'Muatkan seluruh luka di dalam bujur. Ini hanya panduan'],
        ['**Angle** (sudut)', 'Telefon tidak dapat mengukurnya. Nilai dengan mata']]],
      ['h', 'Jika ada masalah'],
      ['ul', ['**“No wound found”** (tiada luka dikesan): jika anda nampak luka di dalam bujur, tekan sahaja butang itu.',
        '**Gambar gelap atau kabur**: ambil semula. Jika tidak boleh, tekan **I cannot get a better one** dan pilih sebab.',
        '**Pada lawatan seterusnya**: tekan **Match last photo** untuk mendapatkan pandangan yang sama. Aplikasi tidak menyimpan gambar, jadi anda mungkin perlu memilih gambar lepas daripada peranti anda.',
        '**Kamera tidak dapat dibuka**: tekan **Use the phone’s own camera**, atau pilih gambar daripada galeri.']]] },
    { title: 'Bagaimana menetapkan skala dengan pembaris?', shot: 'scale', blocks: [
      ['p', 'Gambar tidak menunjukkan saiz sebenar. Aplikasi memerlukan satu ukuran yang diketahui dalam gambar sebelum boleh memberi nilai sentimeter.'],
      ['h', 'Di Findings'],
      ['ol', ['Pilih dua tanda pada pembaris, contohnya 0 dan 5 cm.',
        'Taip jarak sebenar antara dua tanda itu dalam kotak **cm**. Untuk contoh ini, taip 5.',
        'Tekan **Set the scale from a known length**.',
        'Sentuh tanda pertama, kemudian tanda kedua.',
        'Butang itu bertukar kepada **Reset scale**. Skala telah ditetapkan.']],
      ['box', '**Semak nombor dalam kotak cm sebelum menyentuh gambar.** Jika kotak menunjukkan 1 tetapi anda menyentuh 10 cm pada pembaris, setiap ukuran panjang akan menjadi 10 kali lebih kecil daripada yang sebenar.'],
      ['h', 'Di Healing'],
      ['ol', ['Taip jarak sebenar dalam kotak **cm** di bawah gambar.', 'Tekan **Set scale**, kemudian sentuh kedua-dua hujung.', 'Buat perkara yang sama untuk gambar kedua.']],
      ['h', 'Perlu tahu'],
      ['ul', ['Setiap gambar baharu memerlukan skala sendiri.',
        'Tersalah sentuh? Tekan **Reset scale** dan sentuh semula.',
        'Pembaris mesti sama aras dengan luka. Jika lebih dekat atau lebih jauh, saiz akan salah.',
        'Tiada pembaris? Apa-apa objek yang diketahui panjangnya dalam gambar boleh digunakan. Skala tidak boleh ditambah jika tiada apa-apa untuk dijadikan ukuran.',
        'Jika garisan di sekeliling luka salah, tekan **Measure the wound myself** di Findings, atau **Measure length × width** di Healing.']]] },
    { title: 'Apa yang disimpan, dan berapa lama?', blocks: [
      ['table', ['Perkara', 'Di mana', 'Berapa lama'], [
        ['Gambar luka', 'Tidak disimpan oleh aplikasi dan tidak dihantar', 'Hilang apabila anda menutup halaman'],
        ['Jawapan Grading anda, kaki dan lokasi luka', 'Pada peranti ini sahaja', 'Sehingga anda tekan **Finish this case**, atau 12 jam selepas perubahan terakhir'],
        ['Apa yang anda taip dalam nota rujukan', 'Tidak disimpan dan tidak dihantar', 'Hilang apabila anda menutup halaman. Salin atau cetak dahulu'],
        ['Keputusan Healing: saiz, tisu dan tarikh. Bukan gambar atau nama failnya', 'Pada peranti ini sahaja', 'Sehingga anda tekan **Clear both**'],
        ['Bilangan lawatan dan langkah penilaian yang dibuat, jenis peranti, bahasa', 'Dihantar ke pengira aplikasi', 'Disimpan sebagai jumlah. Setiap pelayar mendapat nombor rawak yang tidak dikaitkan dengan sesiapa. Tiada nama, gambar atau penemuan klinikal']]],
      ['h', 'Apakah kod kes?'],
      ['p', 'Kod seperti **L4M6** dibuat secara rawak bagi setiap kes, supaya dua kes tidak bercampur. Ia bukan nombor kad pengenalan atau RN pesakit.'],
      ['h', 'Pada peranti wad yang dikongsi'],
      ['ul', ['Tekan **Finish this case** apabila selesai, supaya pengguna seterusnya tidak melihat jawapan anda.',
        'Tekan **Clear both** di Healing apabila keputusan tidak lagi diperlukan.',
        'Jangan sekali-kali letakkan nama atau nombor kad pengenalan pesakit pada nama fail gambar.',
        'Kamera telefon sendiri mungkin menyimpan salinan gambar dalam galeri. Ikut peraturan hospital anda untuk salinan itu.']],
      ['h', 'Tanpa internet'],
      ['p', 'Gambar dibaca pada peranti itu sendiri. Internet diperlukan semasa membuka aplikasi, dan halaman mesti kekal terbuka.'],
      ['p', 'Muka surat ini tidak merangkumi tab **Study team** yang berkunci, yang menyimpan rekod penggredan untuk penyelidikan. Tanya ketua kajian tentang rekod itu.']] }],
  sign: { title: 'Kelulusan', lead: 'Sila semak setiap muka surat. Tetingkap bantuan hanya akan memetik muka surat yang diluluskan di sini, perkataan demi perkataan.',
    cols: ['Muka surat', 'Setuju', 'Pindaan yang diperlukan'],
    gaps: 'Tiada dalam panduan ini, kerana memerlukan sumber yang diluluskan', gapCols: ['Soalan', 'Jawapan dan sumber (tajuk, tahun, muka surat)'],
    gapRows: ['Berapa jauh telefon daripada luka?', 'Pembaris jenis apa perlu digunakan?', 'Bagaimana kedudukan kaki?', 'Perlukah luka dibersihkan sebelum gambar diambil?', 'Siapa perlu dihubungi untuk bantuan aplikasi?'],
    who: ['Kandungan diluluskan oleh', 'Data dan privasi disemak oleh', 'Bahasa Melayu disemak oleh'], whoCols: ['', 'Nama dan jawatan', 'Tandatangan', 'Tarikh'],
    help: 'Tetingkap bantuan', helpLead: 'Selain memetik muka surat 1 hingga 4, tetingkap bantuan hanya menyebut perkataan ini.', helpRows: ['Sentiasa pada skrin', 'Apa yang boleh dilakukan', 'Apabila jawapan tiada dalam panduan', 'Apabila ditanya tentang diagnosis, gred atau ubat', 'Apabila nama atau nombor kad pengenalan mungkin ditaip'],
    foot: 'Jika ada perkataan yang berubah selepas ditandatangani, bahasa itu dimatikan dalam aplikasi sehingga diluluskan semula.' } }

/* What the help window itself says. Page 6 of the guide, approved with the rest. */
en.ui = { open: 'Help', title: 'Help with this app', close: 'Close', pick: 'Choose a question', ph: 'Type a question about the app', ask: 'Ask', back: 'All questions', source: 'Source', version: 'version', whole: 'Show the whole page', pdf: 'Open the guide',
  warn: 'Do not type patient names or IC numbers.',
  limit: 'I only quote the user guide. I cannot diagnose, grade a wound or prescribe. Your question is not saved or sent.',
  none: ['This is not in the approved guide.', 'I will not guess. Please ask the Wound Vision team, or try other words.'],
  no: ['I cannot diagnose, grade a wound or prescribe.', 'Examine the patient, answer the questions under Grading, and follow your senior or the local guideline.'],
  id: ['This may contain a patient’s name or number, so I removed it.', 'Nothing was saved or sent. Please ask again without it.'] }
ms.ui = { open: 'Bantuan', title: 'Bantuan aplikasi ini', close: 'Tutup', pick: 'Pilih soalan', ph: 'Taip soalan tentang aplikasi', ask: 'Tanya', back: 'Semua soalan', source: 'Sumber', version: 'versi', whole: 'Tunjukkan seluruh muka surat', pdf: 'Buka panduan',
  warn: 'Jangan taip nama pesakit atau nombor kad pengenalan.',
  limit: 'Saya hanya memetik panduan pengguna. Saya tidak boleh membuat diagnosis, menggred luka atau memberi preskripsi. Soalan anda tidak disimpan atau dihantar.',
  none: ['Perkara ini tiada dalam panduan yang diluluskan.', 'Saya tidak akan meneka. Sila tanya pasukan Wound Vision, atau cuba perkataan lain.'],
  no: ['Saya tidak boleh membuat diagnosis, menggred luka atau memberi preskripsi.', 'Periksa pesakit, jawab soalan di Grading, dan ikut nasihat pegawai kanan atau garis panduan tempatan.'],
  id: ['Ini mungkin mengandungi nama atau nombor pesakit, jadi saya telah memadamkannya.', 'Tiada apa-apa disimpan atau dihantar. Sila tanya semula tanpanya.'] }

export const GUIDE = { en, ms }
/* A short code for exactly these words (FNV-1a). It guards against a slip, not against an attacker. */
export const words = l => { let h = 2166136261; for (const c of JSON.stringify([GUIDE[l].name, GUIDE[l].pages, GUIDE[l].ui])) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) } return (h >>> 0).toString(16).padStart(8, '0') }
export const okPages = l => { const a = APPROVED[l]; return a.by && a.words === words(l) ? a.pages.filter(n => GUIDE[l].pages[n - 1]) : [] }
