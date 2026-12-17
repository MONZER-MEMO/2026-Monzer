// Vercel: كل مسارات /api/* بتيجي هنا. نفس منطق src/handler.mjs.
import { handle } from '../src/handler.mjs';

export default function (req, res) {
  return handle(req, res);
}
