import { createHash, createHmac, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { timestamp, transaction } from './db.js';
import { clientAddress, HttpError, rateLimiter, text } from './http.js';

const derivePassword = promisify(scrypt);
const otpLifetime = 5 * 60_000;
const otpCooldown = 60_000;
const sha = value => createHash('sha256').update(value).digest('hex');
const same = (first, second) => timingSafeEqual(Buffer.from(sha(first), 'hex'), Buffer.from(sha(second), 'hex'));

export const maskedPhone = phone => phone ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : '';

function phoneNumber(value) {
  const number = text(value, '手机号', 11);
  if (!/^1\d{10}$/.test(number)) throw new HttpError(422, '请输入 11 位手机号。');
  return number;
}

function setCookie(response, value) {
  const current = response.getHeader('Set-Cookie');
  response.setHeader('Set-Cookie', current ? [...[].concat(current), value] : value);
}

export function createAuth(db, settings, authLimit = rateLimiter()) {
  const otpKey = settings.otpSecret || randomBytes(32);
  const proof = (phone, code) => createHmac('sha256', otpKey).update(`${phone}:${code}`).digest('hex');
  const cookieName = role => `${settings.secure ? '__Host-' : ''}club_${role}`;
  const address = request => clientAddress(request, settings.clientIpHeader);
  const cookie = (role, token, maxAge) => `${cookieName(role)}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=${role === 'admin' ? 'Strict' : 'Lax'}${settings.secure ? '; Secure' : ''}`;

  function sessionHash(request, role) {
    const value = request.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${cookieName(role)}=([a-f0-9]{64})(?:;|$)`))?.[1];
    return value ? sha(value) : '';
  }

  function actor(request, role) {
    const hash = sessionHash(request, role);
    if (!hash) return null;
    const session = db.prepare('SELECT subject FROM sessions WHERE token_hash = ? AND role = ? AND expires_at > ?').get(hash, role, Date.now());
    if (!session) return null;
    if (role === 'admin') return db.prepare('SELECT username FROM admin WHERE id = 1').get() ?? null;
    return db.prepare('SELECT id, phone FROM customers WHERE id = ?').get(session.subject) ?? null;
  }

  function issue(request, response, role, subject) {
    const seconds = role === 'admin' ? 12 * 3600 : 30 * 86400;
    const token = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE token_hash = ? OR expires_at <= ?').run(sessionHash(request, role), Date.now());
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(sha(token), role, subject, Date.now() + seconds * 1000);
    setCookie(response, cookie(role, token, seconds));
  }

  function logout(request, response, role) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ? AND role = ?').run(sessionHash(request, role), role);
    setCookie(response, cookie(role, '', 0));
  }

  function customer(request, response, create = false) {
    const existing = actor(request, 'customer');
    if (existing || !create) return existing;
    const id = randomUUID();
    db.prepare('INSERT INTO customers VALUES (?, NULL, ?)').run(id, timestamp());
    issue(request, response, 'customer', id);
    return { id, phone: null };
  }

  function adminStatus(request) {
    return {
      admin: actor(request, 'admin'),
      needsSetup: !db.prepare('SELECT 1 FROM admin').get(),
      setupNeedsToken: Boolean(settings.setupToken) || !settings.localSetup,
    };
  }

  async function setup(request, response, input) {
    authLimit(`admin:setup:${address(request)}`, 6, 15 * 60_000);
    if (db.prepare('SELECT 1 FROM admin').get()) throw new HttpError(409, '管理员已经初始化。');
    if (settings.setupToken || !settings.localSetup) {
      const minimum = settings.localSetup ? 1 : 24;
      if ((settings.setupToken?.length ?? 0) < minimum || typeof input.setupToken !== 'string' || input.setupToken.length > 256 || !same(settings.setupToken, input.setupToken)) {
        throw new HttpError(403, '管理员初始化令牌无效。');
      }
    }
    const username = text(input.username, '管理员用户名', 40);
    if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username)) throw new HttpError(422, '用户名使用 3 到 40 位英文字母、数字或 . _ -。');
    const password = validatePassword(input.password);
    const salt = randomBytes(16).toString('hex');
    const digest = (await derivePassword(password, salt, 64)).toString('hex');
    const created = db.prepare('INSERT OR IGNORE INTO admin VALUES (1, ?, ?, ?)').run(username, salt, digest);
    if (!created.changes) throw new HttpError(409, '管理员已经初始化。');
    issue(request, response, 'admin', '1');
    return { admin: { username } };
  }

  async function adminLogin(request, response, input) {
    authLimit(`admin:login:${address(request)}`, 8, 10 * 60_000);
    const username = text(input.username, '管理员用户名', 40);
    const password = typeof input.password === 'string' && input.password.length <= 128 ? input.password : '';
    const admin = db.prepare('SELECT * FROM admin WHERE id = 1').get();
    const digest = (await derivePassword(password, admin?.salt ?? 'unconfigured-account', 64)).toString('hex');
    if (!admin || !same(admin.username, username) || !same(admin.password_hash, digest)) throw new HttpError(401, '用户名或密码不正确。');
    issue(request, response, 'admin', '1');
    return { admin: { username: admin.username } };
  }

  async function changePassword(request, response, input) {
    authLimit(`admin:password:${address(request)}`, 6, 15 * 60_000);
    const admin = db.prepare('SELECT * FROM admin WHERE id = 1').get();
    const current = typeof input.currentPassword === 'string' && input.currentPassword.length <= 128 ? input.currentPassword : '';
    const digest = (await derivePassword(current, admin.salt, 64)).toString('hex');
    if (!same(admin.password_hash, digest)) throw new HttpError(401, '原密码不正确。');
    const salt = randomBytes(16).toString('hex');
    const next = (await derivePassword(validatePassword(input.password), salt, 64)).toString('hex');
    transaction(db, () => {
      const changed = db.prepare('UPDATE admin SET salt = ?, password_hash = ? WHERE id = 1 AND password_hash = ?').run(salt, next, admin.password_hash);
      if (!changed.changes) throw new HttpError(409, '管理员密码已在其他会话修改。');
      db.prepare("DELETE FROM sessions WHERE role = 'admin'").run();
      issue(request, response, 'admin', '1');
    });
    return { ok: true };
  }

  function status(request) {
    const person = customer(request);
    return {
      account: person?.phone ? { id: person.id, phone: maskedPhone(person.phone) } : null,
      smsMode: settings.devSms ? 'local-test' : settings.smsUrl ? 'configured' : 'unconfigured',
    };
  }

  async function sendOtp(request, input) {
    if (!settings.devSms && !settings.smsUrl) throw new HttpError(503, '短信服务尚未配置。', 'sms_unconfigured');
    authLimit(`sms:send:${address(request)}`, 10, 60 * 60_000);
    const phone = phoneNumber(input.phone);
    const now = Date.now();
    const code = String(randomInt(100000, 1000000));
    const digest = proof(phone, code);
    transaction(db, () => {
      const last = db.prepare('SELECT issued_at FROM otp WHERE phone = ?').get(phone);
      if (last && now - last.issued_at < otpCooldown) throw new HttpError(429, '请等待 60 秒后再获取验证码。');
      db.prepare('INSERT OR REPLACE INTO otp VALUES (?, ?, ?, ?, 0)').run(phone, digest, now, now + otpLifetime);
    });
    if (settings.devSms) return { cooldown: 60, developmentCode: code };
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (settings.smsToken) headers.Authorization = `Bearer ${settings.smsToken}`;
      const result = await fetch(settings.smsUrl, {
        method: 'POST', headers, body: JSON.stringify({ phone, code, expiresInSeconds: otpLifetime / 1000 }),
        redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      if (!result.ok) throw new Error();
    } catch {
      db.prepare('DELETE FROM otp WHERE phone = ? AND digest = ?').run(phone, digest);
      throw new HttpError(502, '验证码发送失败，请稍后重试。');
    }
    return { cooldown: 60 };
  }

  function loginCustomer(request, response, input) {
    authLimit(`sms:verify:${address(request)}`, 20, 10 * 60_000);
    const phone = phoneNumber(input.phone);
    if (input.agreed !== true) throw new HttpError(422, '请先阅读并同意协议。');
    const code = text(input.code, '验证码', 6);
    if (!/^\d{6}$/.test(code)) throw new HttpError(422, '请输入六位验证码。');
    const result = transaction(db, () => {
      const otp = db.prepare('SELECT * FROM otp WHERE phone = ?').get(phone);
      if (!otp || otp.expires_at <= Date.now() || otp.attempts >= 5) return null;
      if (!same(otp.digest, proof(phone, code))) {
        db.prepare('UPDATE otp SET attempts = attempts + 1 WHERE phone = ?').run(phone);
        return null;
      }
      // Keep the successful request in the cooldown window while invalidating the one-time code.
      db.prepare('UPDATE otp SET attempts = 5 WHERE phone = ?').run(phone);
      const previous = customer(request);
      let next = db.prepare('SELECT id, phone FROM customers WHERE phone = ?').get(phone);
      if (!next) {
        const id = previous && !previous.phone ? previous.id : randomUUID();
        if (id === previous?.id) db.prepare('UPDATE customers SET phone = ? WHERE id = ?').run(phone, id);
        else db.prepare('INSERT INTO customers VALUES (?, ?, ?)').run(id, phone, timestamp());
        next = { id, phone };
      } else if (previous && !previous.phone && previous.id !== next.id) {
        db.prepare('UPDATE orders SET buyer_id = ? WHERE buyer_id = ?').run(next.id, previous.id);
        db.prepare('UPDATE feedback SET buyer_id = ? WHERE buyer_id = ?').run(next.id, previous.id);
        db.prepare("DELETE FROM sessions WHERE role = 'customer' AND subject = ?").run(previous.id);
      }
      issue(request, response, 'customer', next.id);
      return { account: { id: next.id, phone: maskedPhone(next.phone) } };
    });
    if (!result) throw new HttpError(401, '验证码无效、已使用或已过期。');
    return result;
  }

  return { actor, adminStatus, setup, adminLogin, changePassword, customer, status, sendOtp, loginCustomer, logout };
}

function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128 || !value.trim()) {
    throw new HttpError(422, '管理员密码请使用 12 到 128 个字符。');
  }
  return value;
}
