(function () {
  "use strict";
  const config = window.BennieGrowthCore;
  if (!config || !config.restUrl) return;
  const endpoint = config.restUrl.replace(/\/?$/, "/");
  const nonceHeaders = config.loggedIn && config.restNonce ? { "X-WP-Nonce": config.restNonce } : {};
  const headers = Object.assign({ "Content-Type": "application/json" }, nonceHeaders);

  function showStatus(form, message, kind) {
    const node = form.querySelector("[data-bgc-status]");
    if (!node) return;
    node.textContent = message;
    node.dataset.state = kind || "";
  }

  async function issueToken(form) {
    const formId = form.dataset.formId || "contact";
    const response = await fetch(endpoint + "form-token?form_id=" + encodeURIComponent(formId), {
      method: "GET",
      headers: nonceHeaders,
      credentials: "same-origin",
      cache: "no-store"
    });
    if (!response.ok) throw new Error("token");
    const body = await response.json();
    const input = form.querySelector('[name="bgc_token"]');
    if (!body.token || !input) throw new Error("token");
    input.value = body.token;
  }

  document.querySelectorAll("form[data-bgc-form]").forEach(function (form) {
    issueToken(form).catch(function () { showStatus(form, config.messages.error, "error"); });
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const button = form.querySelector('button[type="submit"]');
      const originalText = button ? button.textContent : "";
      const tokenInput = form.querySelector('[name="bgc_token"]');
      const token = tokenInput ? tokenInput.value : "";
      if (!token) { showStatus(form, config.messages.error, "error"); return; }
      const data = new FormData(form);
      const payload = {
        token: token,
        form_id: form.dataset.formId || "contact",
        name: String(data.get("name") || ""),
        email: String(data.get("email") || ""),
        phone: String(data.get("phone") || ""),
        message: String(data.get("message") || ""),
        consent: data.get("consent") === "1",
        consent_text: String(data.get("consent_text") || ""),
        website: String(data.get("website") || ""),
        source_url: window.location.href
      };
      if (button) { button.disabled = true; button.textContent = config.messages.loading; }
      showStatus(form, config.messages.loading, "pending");
      try {
        const response = await fetch(endpoint + "forms", {
          method: "POST", headers: headers, credentials: "same-origin", cache: "no-store",
          body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error("submit");
        const result = await response.json();
        if (!result.success) throw new Error("submit");
        form.reset();
        showStatus(form, config.messages.success, "success");
      } catch (_error) {
        showStatus(form, config.messages.error, "error");
      } finally {
        if (button) { button.disabled = false; button.textContent = originalText; }
        if (tokenInput) tokenInput.value = "";
        issueToken(form).catch(function () {});
      }
    });
  });
})();