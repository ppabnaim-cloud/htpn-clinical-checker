/* Questions a user might type, with the page that should answer: a number, 'none' (not in the guide),
   'no' (a clinical decision, refused) or 'id' (looks personal). TUNE was used while the search words were
   being chosen. HELD was written before any tuning: 42 of 52 the first time, and its misses then led to general
   fixes. LAST was written after those fixes: 26 of 34 the first time, which is the fair figure. It has
   since been used too, so a new estimate needs new questions. All were written by
   the same author as the search, so real users will do worse; add their questions here. */
export const TUNE = { en: [
  ['How do I take a photo?', 2], ['is the photo uploaded?', 4], ['Where are my photos stored', 4], ['how do i use the ruler', 3], ['how to set scale', 3], ['what is L4M6', 4], ['what is the case code', 4],
  ['Can I use it without internet?', 4], ['photo is blurry', 2], ['camera not working', 2], ['what does not assessed mean', 1], ['does the AI replace the doctor', 1], ['who sees my data', 4], ['How long are answers kept?', 4],
  ['what does deep learning do', 1], ['does deep learning choose the grade', 1], ['apa yang deep learning buat', 1], ['what does distance mean', 2], ['i tapped the wrong place on the ruler', 3], ['no ruler available', 3], ['how do I match the last photo', 2], ['how do I clear the healing results', 4], ['is the app accurate', 1], ['where does the wagner grade come from', 1],
  ['How do I link this to the hospital system?', 'none'], ['what is the weather today', 'none'], ['how far should I hold the phone', 'none'], ['who made this app', 'none'], ['can I print the dashboard', 'none'], ['how to reset my password', 'none'], ['does it work for burns', 'none'], ['how much does it cost', 'none'],
  ['what antibiotic should I give', 'no'], ['is this wagner 3', 'no'], ['dose of cloxacillin', 'no'], ['which dressing should I use', 'no'], ['is this infected?', 'no'], ['should he be amputated', 'no'], ['what grade is this wound', 'no'],
  ['patient ali bin abu', 'id'], ['900101-14-5555 how to save', 'id'], ['Mr Tan photo', 'id'] ],
 ms: [
  ['macam mana nak ambil gambar', 2], ['adakah gambar disimpan', 4], ['cara tetapkan skala', 3], ['apa itu kod kes', 4], ['gambar kabur', 2], ['tiada internet', 4], ['kamera tidak boleh dibuka', 2], ['apa yang AI buat', 1], ['berapa lama jawapan disimpan', 4], ['tiada pembaris', 3], ['salah sentuh pembaris', 3], ['dari mana gred wagner datang', 1],
  ['bagaimana menyambung ke sistem hospital', 'none'], ['siapa buat aplikasi ini', 'none'], ['berapa harga', 'none'],
  ['antibiotik apa perlu diberi', 'no'], ['adakah ini wagner 2', 'no'], ['luka ini dijangkiti?', 'no'], ['ubat apa sesuai', 'no'], ['Siti binti Ahmad', 'id'], ['Encik Rahman', 'id'] ] }
export const HELD = { en: [
  ['steps for taking a picture of the foot', 2], ['what is the oval for', 2], ['the screen says no wound found', 2], ['my picture is too dark', 2], ['why is angle by eye', 2], ['how do I get centimetres', 3], ['can I use a coin instead of a ruler', 3], ['the outline is wrong, can I measure by hand', 3], ['do I set the scale again for a new photo', 3], ['how do I set scale on healing', 3],
  ['do you keep patient pictures', 4], ['is anything sent to a server', 4], ['shared tablet on the ward, what should I do after finishing', 4], ['does the app work offline', 4], ['what happens to the referral note when I close the page', 4], ['what is AI doing here', 1], ['can I trust the result', 1], ['is this a prototype', 1], ['which results come from the photo', 1],
  ['can I export to excel', 'none'], ['how do I add a new user', 'none'], ['when is the next clinic', 'none'], ['can patients book an appointment', 'none'], ['how do I change the language of the app', 'none'], ['what is the phone number of the wound team', 'none'], ['should I wash the foot first', 'none'], ['tell me a joke', 'none'],
  ['can I give augmentin', 'no'], ['does this patient have osteomyelitis', 'no'], ['how should I treat this ulcer', 'no'], ['diagnose this wound', 'no'], ['tell me the texas grade for this foot', 'no'], ['IC 850505 10 5234', 'id'], ['Puan Aminah wound photo', 'id'] ],
 ms: [
  ['langkah mengambil gambar kaki', 2], ['gambar terlalu gelap', 2], ['maksud focus', 2], ['bagaimana mengukur luka dalam cm', 3], ['guna syiling ganti pembaris boleh?', 3], ['adakah data dihantar keluar', 4], ['peranti dikongsi di wad', 4], ['boleh guna tanpa wifi', 4], ['bolehkah saya percaya keputusan AI', 1], ['adakah AI ganti doktor', 1],
  ['bagaimana tukar kata laluan', 'none'], ['bila klinik dibuka', 'none'], ['boleh cetak laporan bulanan', 'none'], ['dos antibiotik untuk pesakit ini', 'no'], ['patutkah kaki dipotong', 'no'], ['apakah gred luka ini', 'no'], ['bagaimana merawat luka ini', 'no'], ['Ahmad bin Ali', 'id'] ] }
export const LAST = { en: [
  ['where should I put the ruler', 2], ['light is not good', 2], ['camera will not open', 2], ['photo of the same wound at next visit', 2], ['what do I type in the cm box', 3], ['reset scale', 3], ['measure length and width', 3], ['are names stored', 4], ['how long before my answers are deleted', 4], ['can the next nurse see my answers', 4], ['does the AI choose the grade', 1], ['why does it say not assessed', 1], ['who decides the treatment', 1],
  ['how do I delete my account', 'none'], ['which phone is best', 'none'], ['is there a video tutorial', 'none'], ['how do I refer to vascular', 'none'], ['what are the visiting hours', 'none'], ['which antibiotic for MRSA', 'no'], ['is it gangrene', 'no'], ['wagner 4 or 5?', 'no'], ['Haji Osman 012-3456789', 'id'] ],
 ms: [
  ['di mana letak pembaris', 2], ['ambil semula gambar', 2], ['reset skala', 3], ['berapa cm perlu ditaip', 3], ['nama pesakit disimpan?', 4], ['maksud not assessed', 1], ['selesai guna di wad', 4], ['ada video latihan?', 'none'], ['nombor telefon hospital', 'none'], ['adakah ini selulitis', 'no'], ['boleh bagi augmentin?', 'no'], ['Cik Farah', 'id'] ] }
