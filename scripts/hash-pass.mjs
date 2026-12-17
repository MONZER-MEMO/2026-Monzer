// اختياري: بيحوّل باسورد لبصمة scrypt عشان تحطها في OWNER_PASS_HASH بدل الباسورد نفسه.
// الباسورد بيتقرأ من الطرفية (stdin) — مش من ملف، ومش بيتطبع، ومش بيتحفظ.
// الاستخدام: node scripts/hash-pass.mjs   (وبعدها الصق الباسورد واضغط Enter)
import crypto from 'node:crypto';

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const pw = Buffer.concat(chunks).toString('utf8').trim();

if (pw.length < 16) {
  console.error('الباسورد قصير — خليه 16 حرف على الأقل.');
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.scryptSync(pw, salt, 32).toString('hex');
console.log(`${salt}:${hash}`);
