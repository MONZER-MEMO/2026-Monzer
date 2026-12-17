// Vercel: /api/owner/notes — كل المنطق في src/handler.mjs، والملف ده مجرد مدخل للمسار.
import { handle } from '../../src/handler.mjs';
export default function (req, res) {
    return handle(req, res);
}
