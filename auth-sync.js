/* J1 面试模拟：Supabase 邮箱 OTP 登录 + 云端进度同步
   - 未配置 config.js / CDN 加载失败 / 未登录：纯本地模式，原功能不受影响。
   - 登录后：拉云端与本地合并（done 取并集，scores 取最高分/最多次数），再推回云端；
     之后本地每次保存（j1:progress 事件）防抖 800ms 推云端。冲突以合并结果为准，不丢进度。 */
(function () {
  "use strict";
  var cfg = window.J1_SUPABASE_CONFIG || {};
  var configured = cfg.url && cfg.anonKey &&
    cfg.url.indexOf("YOUR-") === -1 && cfg.anonKey.indexOf("YOUR-") === -1;
  var els = {};
  ["authStatus","authEmail","authCode","btnSendCode","btnVerify","btnSignOut","authMsg","authBarMsg","authForm","authCodeRow","btnOpenAuth","authModal","btnCloseAuth"]
    .forEach(function (id) { els[id] = document.getElementById(id); });
  if (!els.authStatus) return;

  function msg(t, isErr) {
    [els.authMsg, els.authBarMsg].forEach(function (el) {
      if (!el) return;
      el.textContent = t || "";
      el.style.color = isErr ? "var(--danger)" : "var(--muted)";
    });
  }
  /* 登录弹窗开关 */
  function openAuth() {
    if (!els.authModal) return;
    els.authModal.hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(function () { if (els.authEmail) els.authEmail.focus(); }, 30);
  }
  function closeAuth() {
    if (!els.authModal) return;
    els.authModal.hidden = true;
    document.body.style.overflow = "";
    if (els.btnOpenAuth && els.btnOpenAuth.style.display !== "none") els.btnOpenAuth.focus();
  }
  if (els.btnOpenAuth) els.btnOpenAuth.addEventListener("click", openAuth);
  if (els.btnCloseAuth) els.btnCloseAuth.addEventListener("click", closeAuth);
  if (els.authModal) els.authModal.addEventListener("click", function (e) {
    if (e.target === els.authModal) closeAuth();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && els.authModal && !els.authModal.hidden) closeAuth();
  });
  function setBusy(b) {
    [els.btnSendCode, els.btnVerify, els.btnSignOut].forEach(function (x) { if (x) x.disabled = !!b; });
  }
  function maskEmail(e) {
    if (!e) return "";
    var s = String(e), at = s.indexOf("@");
    if (at < 1) return s;
    var name = s.slice(0, at);
    return (name.length > 2 ? name.slice(0, 2) + "***" : name + "***") + s.slice(at);
  }
  function normalizeEmail(raw) {
    var s = String(raw || "").trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
  }

  if (!configured || !window.supabase || !window.supabase.createClient) {
    els.authStatus.textContent = "☁️ 云端同步未配置，当前进度只存这台设备（见 README-配置说明.md）";
    if (els.authForm) els.authForm.style.display = "none";
    if (els.btnOpenAuth) els.btnOpenAuth.style.display = "none";
    return;
  }

  var sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  var user = null, pushTimer = null, pulling = false;

  function localSnapshot() {
    return (window.J1Progress && window.J1Progress.get) ? window.J1Progress.get()
      : { done: {}, scores: {}, voiceMode: null };
  }
  function merge(a, b) {
    var done = {}, scores = {}, k;
    [a, b].forEach(function (src) {
      if (!src) return;
      Object.keys(src.done || {}).forEach(function (id) { if (src.done[id]) done[id] = true; });
      Object.keys(src.scores || {}).forEach(function (id) {
        var s = src.scores[id] || {}, cur = scores[id] || { best: 0, tries: 0 };
        scores[id] = { best: Math.max(cur.best || 0, s.best || 0),
                       tries: Math.max(cur.tries || 0, s.tries || 0) };
      });
    });
    return { done: done, scores: scores,
             voiceMode: (b && b.voiceMode) || (a && a.voiceMode) || null };
  }

  function push(override) {
    if (!user) return Promise.resolve();
    var snap = override || localSnapshot();
    return sb.from("progress").upsert({
      user_id: user.id, done: snap.done, scores: snap.scores,
      voice_mode: snap.voiceMode || null
    }, { onConflict: "user_id" }).then(function (r) {
      if (r.error) { msg("云端同步失败，进度已存本机：" + r.error.message, true); }
      else msg("☁️ 已同步到云端 " + new Date().toLocaleTimeString());
    }).catch(function (e) { msg("云端同步失败，进度已存本机。", true); });
  }
  function schedulePush() {
    if (!user || pulling) return;
    clearTimeout(pushTimer); pushTimer = setTimeout(push, 800);
  }
  document.addEventListener("j1:progress", schedulePush);

  function pullAndMerge() {
    if (!user) return;
    pulling = true;
    sb.from("progress").select("done,scores,voice_mode").eq("user_id", user.id).maybeSingle()
      .then(function (r) {
        if (r.error) throw r.error;
        var cloud = r.data ? { done: r.data.done || {}, scores: r.data.scores || {},
                               voiceMode: r.data.voice_mode } : { done: {}, scores: {} };
        var merged = merge(localSnapshot(), cloud);
        if (window.J1Progress && window.J1Progress.apply) window.J1Progress.apply(merged);
        pulling = false;
        return push(merged);
      })
      .catch(function (e) {
        pulling = false;
        var hint = /permission denied/i.test(e.message || "")
          ? "（数据库表未授权，需在 Supabase 后台运行 grants-fix.sql）" : "";
        msg("拉取云端进度失败，先用本机进度：" + (e.message || e) + hint, true);
      });
  }

  function renderAuth() {
    if (user) {
      els.authStatus.textContent = "✅ 已登录 " + maskEmail(user.email) + "，进度自动存云端，换手机不丢";
      if (els.btnOpenAuth) els.btnOpenAuth.style.display = "none";
      if (els.btnSignOut) els.btnSignOut.style.display = "";
      if (els.authModal && !els.authModal.hidden) {
        msg("✅ 登录成功，正在合并云端与本机进度…");
        setTimeout(closeAuth, 900);
      }
    } else {
      els.authStatus.textContent = "📧 邮箱登录后，进度存云端，换手机不丢（不登录也能练，进度存本机）";
      if (els.btnOpenAuth) els.btnOpenAuth.style.display = "";
      if (els.btnSignOut) els.btnSignOut.style.display = "none";
    }
  }

  var pendingEmail = null, cooldown = 0, cooldownTimer = null;
  function startCooldown(sec) {
    cooldown = sec;
    clearInterval(cooldownTimer);
    cooldownTimer = setInterval(function () {
      cooldown--;
      if (els.btnSendCode) {
        els.btnSendCode.disabled = cooldown > 0;
        els.btnSendCode.textContent = cooldown > 0 ? ("重新发送(" + cooldown + "s)") : "发送登录链接";
      }
      if (cooldown <= 0) clearInterval(cooldownTimer);
    }, 1000);
  }

  if (els.btnSendCode) els.btnSendCode.addEventListener("click", function () {
    var email = normalizeEmail(els.authEmail && els.authEmail.value);
    if (!email) { msg("邮箱格式不对：填完整邮箱，如 you@example.com", true); return; }
    setBusy(true); msg("登录链接发送中…");
    sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true,
      emailRedirectTo: window.location.origin + window.location.pathname } }).then(function (r) {
      setBusy(false);
      if (r.error) { msg("发送失败：" + r.error.message, true); return; }
      pendingEmail = email;
      if (els.authCodeRow) els.authCodeRow.style.display = "";
      msg("✅ 登录链接已发到 " + maskEmail(email) + "，去邮箱点开链接就登录。邮件里若有 6 位验证码，也可填下面登录。没收到看垃圾箱。");
      startCooldown(60);
      if (els.authCode) els.authCode.focus();
    }).catch(function () { setBusy(false); msg("发送失败，检查网络再试。", true); });
  });

  if (els.btnVerify) els.btnVerify.addEventListener("click", function () {
    var code = String((els.authCode && els.authCode.value) || "").trim();
    if (!pendingEmail) { msg("先填邮箱点发送登录链接。", true); return; }
    if (!/^\d{4,8}$/.test(code)) { msg("验证码是邮件里的 6 位数字，检查一下。", true); return; }
    setBusy(true); msg("登录中…");
    sb.auth.verifyOtp({ email: pendingEmail, token: code, type: "email" }).then(function (r) {
      setBusy(false);
      if (r.error) { msg("登录失败：" + r.error.message, true); return; }
      msg("登录成功，正在合并云端与本机进度…");
      /* onAuthStateChange 会接管 renderAuth + pullAndMerge */
    }).catch(function () { setBusy(false); msg("登录失败，检查网络再试。", true); });
  });

  if (els.authEmail) els.authEmail.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && els.btnSendCode) els.btnSendCode.click();
  });
  if (els.authCode) els.authCode.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && els.btnVerify) els.btnVerify.click();
  });

  if (els.btnSignOut) els.btnSignOut.addEventListener("click", function () {
    sb.auth.signOut().then(function () { msg("已退出登录，本机进度保留。"); });
  });

  sb.auth.onAuthStateChange(function (_event, session) {
    var was = user && user.id;
    user = session && session.user ? session.user : null;
    renderAuth();
    if (user && user.id !== was) pullAndMerge();
  });
  sb.auth.getSession().then(function (r) {
    user = r.data && r.data.session ? r.data.session.user : null;
    renderAuth();
    if (user) pullAndMerge();
  });
  renderAuth();
})();
