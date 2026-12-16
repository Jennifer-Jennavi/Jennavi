/* jv-lead-js-v1: copies every website form submission to the Jennavi lead system.
   The existing Formspree and Apps Script sends are left exactly as they are. */
(function () {
  if (window.__jvLead) return;
  window.__jvLead = true;
  var API = 'https://app.jennavi.co/api/public/lead';
  var WATCH = /script\.google\.com\/macros|formspree\.io|formsubmit\.co/i;
  var KNOWN = /^(email|_replyto|name|full_name|whatsapp|phone|whatsapp_phone|phone_whatsapp|linkedin|linkedin_url|country|business_name_industry|company|message|source|form_source|_gotcha)$/;
  var send0 = window.fetch;
  var waiting = {};

  function parse(body) {
    var out = {};
    if (!body) return null;
    if (typeof body === 'string') {
      try { return JSON.parse(body); } catch (e) { body = new URLSearchParams(body); }
    }
    if (typeof body.forEach !== 'function') return null;
    body.forEach(function (v, k) { if (typeof v === 'string') out[k] = v; });
    return out;
  }

  function flush(email) {
    var lead = waiting[email];
    if (!lead) return;
    delete waiting[email];
    send0.call(window, API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(lead), keepalive: true }).catch(function () {});
  }

  function take(d) {
    if (!d || d.html) return; /* outgoing email requests are not leads */
    if (/^payment/i.test(String(d.source || ''))) return; /* payments are reported by the verified payment webhook */
    var email = String(d.email || d._replyto || '').trim().toLowerCase();
    if (email.indexOf('@') < 1) return;
    var lead = waiting[email];
    if (!lead) {
      lead = waiting[email] = { email: email, details: {}, submission_id: Date.now().toString(36) + Math.random().toString(36).slice(2, 10) };
      setTimeout(function () { flush(email); }, 1500);
    }
    function set(key, value) { if (value && !lead[key]) lead[key] = String(value); }
    set('name', d.name || d.full_name);
    set('whatsapp', d.whatsapp || d.phone || d.whatsapp_phone || d.phone_whatsapp);
    set('linkedin_url', d.linkedin_url || d.linkedin);
    set('country', d.country);
    set('company', d.business_name_industry || d.company);
    set('message', d.message);
    set('source', d.source || d.form_source);
    set('hp_field', d._gotcha);
    Object.keys(d).forEach(function (k) {
      if (!KNOWN.test(k) && typeof d[k] !== 'object' && d[k] !== '') lead.details[k] = String(d[k]);
      if (/score/i.test(k)) lead.type = 'tool_result';
    });
    set('landing_page', location.pathname);
    set('referrer', document.referrer);
    var q = new URLSearchParams(location.search);
    ['source', 'medium', 'campaign', 'term', 'content'].forEach(function (u) { set('utm_' + u, q.get('utm_' + u)); });
  }

  /* A form with no source of its own is named after its page. */
  function named(d) {
    if (d && !d.source && !d.form_source) d.source = (location.pathname.replace(/^\/|\.html$/g, '') || 'homepage').slice(0, 80);
    return d;
  }

  if (send0) {
    window.fetch = function (url, opts) {
      try {
        if (opts && String(opts.method).toUpperCase() === 'POST' && WATCH.test(String(url))) take(named(parse(opts.body)));
      } catch (e) {}
      return send0.apply(this, arguments);
    };
  }

  /* Forms that post without any script of their own. */
  window.addEventListener('submit', function (e) {
    try {
      if (!e.defaultPrevented && WATCH.test(e.target.action || '')) take(named(parse(new FormData(e.target))));
    } catch (err) {}
  });

  window.addEventListener('pagehide', function () { Object.keys(waiting).forEach(flush); });
})();
