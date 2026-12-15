<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f2ec" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#141311" media="(prefers-color-scheme: dark)">
  <title>{{BRAND}} — Sign iOS apps with your own certificate</title>
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/icon-180.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <a class="skip-link" href="#main" data-i18n="skipLink">Skip to the signing form</a>

  <header class="topbar">
    <a class="brand" href="/">
      <span class="brand-mark" aria-hidden="true"></span>
      <span class="brand-name">{{BRAND}}</span>
    </a>
    <div class="topbar-actions">
      <label class="lang-picker">
        <span class="sr-only">Language</span>
        <select id="lang-select" aria-label="Language">
          <option value="en">EN</option>
          <option value="ar">العربية</option>
          <option value="fr">FR</option>
          <option value="es">ES</option>
        </select>
      </label>
      <a class="cert-link" id="cert-link" href="#" hidden target="_blank" rel="noopener noreferrer"><span data-i18n="getCert">Get a certificate</span> <span aria-hidden="true">&#8599;</span></a>
    </div>
  </header>

  <main id="main" class="page">
    <section class="hero">
      <h1 class="display" data-i18n="pageTitle">Sign your app with your own certificate</h1>
      <p class="lead" data-i18n="lead">Upload an IPA, your P12 certificate and its provisioning profile. You get a signed app to install on your iPhone or iPad.</p>
    </section>

    <div class="workspace">
      <form class="slip" id="sign-form" novalidate>
        <div class="slip-head">
          <h2 class="slip-title" data-i18n="slipTitle">Your files</h2>
          <button class="reset-link" type="button" id="reset-btn" hidden>Start over</button>
        </div>

        <div class="slots">
          <div class="slot" data-kind="ipa">
            <input type="file" id="file-ipa" accept=".ipa,application/octet-stream">
            <div class="slot-row">
              <span class="slot-mark" aria-hidden="true">IPA</span>
              <div class="slot-text">
                <div class="slot-title" data-i18n="titleIpa">App</div>
                <div class="slot-hint" data-i18n="hintIpa">An .ipa file, up to {{MAX_IPA}} MB</div>
              </div>
              <button class="slot-btn" type="button" data-i18n="pickIpa">Choose or drop an IPA</button>
            </div>
            <div class="slot-status" hidden></div>
          </div>

          <div class="slot" data-kind="p12">
            <input type="file" id="file-p12" accept=".p12,.pfx,application/x-pkcs12">
            <div class="slot-row">
              <span class="slot-mark" aria-hidden="true">P12</span>
              <div class="slot-text">
                <div class="slot-title" data-i18n="titleP12">Certificate</div>
                <div class="slot-hint" data-i18n="hintP12">Your .p12 file</div>
              </div>
              <button class="slot-btn" type="button" data-i18n="pickP12">Choose certificate</button>
            </div>
            <div class="slot-status" hidden></div>
          </div>

          <div class="slot" data-kind="profile">
            <input type="file" id="file-profile" accept=".mobileprovision,application/octet-stream">
            <div class="slot-row">
              <span class="slot-mark" aria-hidden="true">MP</span>
              <div class="slot-text">
                <div class="slot-title" data-i18n="titleProfile">Provisioning profile</div>
                <div class="slot-hint" data-i18n="hintProfile">Your .mobileprovision file</div>
              </div>
              <button class="slot-btn" type="button" data-i18n="pickProfile">Choose profile</button>
            </div>
            <div class="slot-status" hidden></div>
          </div>

          <div class="slot slot-optional" data-kind="dylib">
            <input type="file" id="file-dylib" accept=".dylib,application/octet-stream">
            <div class="slot-row">
              <span class="slot-mark" aria-hidden="true">DY</span>
              <div class="slot-text">
                <div class="slot-title" data-i18n="titleDylib">Tweak / Dylib (optional)</div>
                <div class="slot-hint" data-i18n="hintDylib">Optional .dylib file to inject into the app, up to {{MAX_DYLIB}} MB</div>
              </div>
              <button class="slot-btn" type="button" data-i18n="pickDylib">Choose .dylib (optional)</button>
            </div>
            <div class="slot-status" hidden></div>
          </div>
        </div>

        <dl class="facts" id="ipa-facts" hidden>
          <div><dt data-i18n="factName">Name</dt><dd id="fact-name"></dd></div>
          <div><dt data-i18n="factVersion">Version</dt><dd id="fact-version"></dd></div>
          <div><dt data-i18n="factBundle">Bundle ID</dt><dd id="fact-bundle"></dd></div>
          <div><dt data-i18n="factSize">Size</dt><dd id="fact-size"></dd></div>
        </dl>

        <div class="fields">
          <div class="field">
            <label for="p12-password" data-i18n="passwordLabel">Certificate password</label>
            <div class="password-wrap">
              <input type="password" id="p12-password" autocomplete="off" spellcheck="false" placeholder="Optional">
              <button class="peek-btn" type="button" id="toggle-pw" aria-pressed="false" data-i18n="show">Show</button>
            </div>
            <p class="hint" data-i18n="passwordHint">Leave it empty if your certificate has no password. It is only used to unlock the certificate while signing.</p>
          </div>

          <fieldset class="field">
            <legend data-i18n="bundleLegend">Bundle ID</legend>
            <div class="choice-list">
              <label class="choice">
                <input type="radio" name="bundleMode" value="keep" checked>
                <span>
                  <strong data-i18n="bundleKeepTitle">Keep the original</strong>
                  <small data-i18n="bundleKeepDesc">Best when your profile already matches the app.</small>
                </span>
              </label>
              <label class="choice">
                <input type="radio" name="bundleMode" value="custom">
                <span>
                  <strong data-i18n="bundleCustomTitle">Use a different one</strong>
                  <small data-i18n="bundleCustomDesc">It must be covered by your provisioning profile.</small>
                </span>
              </label>
            </div>
            <div class="custom-bundle" id="custom-bundle-wrap" hidden>
              <input type="text" id="custom-bundle" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="com.example.app">
              <p class="field-error" id="bundle-error" role="alert" hidden data-i18n="bundleError">Use letters, numbers, dots and hyphens, like com.example.app.</p>
            </div>
          </fieldset>

          <div class="field" id="license-field" hidden>
            <label for="license-key" data-i18n="licenseLabel">License key</label>
            <input type="text" id="license-key" autocomplete="off" spellcheck="false" placeholder="Paste your license key">
            <p class="hint" id="license-hint" data-i18n="licenseHint">You received this when you purchased access.</p>
          </div>

          <div class="captcha-wrap" id="captcha-wrap" hidden>
            <div id="turnstile-box"></div>
          </div>
        </div>

        <div class="submit-area">
          <button class="submit-btn" type="submit" id="sign-btn" disabled data-i18n="signBtn">Sign app</button>
          <p class="readiness" id="readiness" role="status" aria-live="polite" data-i18n="addFilesPrompt">Add your app, certificate and profile to continue.</p>
        </div>

        <div class="progress-area" id="progress-area" hidden role="status" aria-live="polite">
          <div class="progress-bar"><div class="progress-fill" id="progress-fill"></div></div>
          <p class="progress-label" id="progress-label"></p>
        </div>

        <div class="error-box" id="error-box" role="alert" hidden></div>

        <section class="result" id="result-box" hidden aria-live="polite">
          <div class="result-top">
            <h3 class="result-title" data-i18n="resultTitle">Your app is signed</h3>
            <span class="result-meta" id="result-meta"></span>
          </div>
          <div class="result-actions">
            <a class="install-btn" id="install-link" href="#" rel="noopener" data-i18n="installApp">Install app</a>
            <a class="secondary-btn" id="download-link" href="#" download data-i18n="downloadIpa">Download IPA</a>
            <button class="secondary-btn" type="button" id="copy-link" data-i18n="copyInstall">Copy install link</button>
          </div>
          <div class="qr-box" id="qr-box" hidden>
            <div class="qr-canvas" id="qr-code" role="img" aria-label="QR code for app installation" data-i18n-aria="qrLabel"></div>
            <p class="qr-hint" data-i18n="qrHint">Scan with your iPhone or iPad camera to install directly.</p>
          </div>
          <p class="install-note" id="install-note" data-i18n="installNoteDesktop">To install, open this page on your iPhone or iPad, scan the QR code, or copy the install link.</p>
          <p class="expiry" id="result-expiry"></p>
          <button class="again-btn" type="button" id="sign-another" data-i18n="signAnother">Sign another app</button>
        </section>
      </form>

      <aside class="side">
        <div class="promises">
          <div class="promise">
            <h2 data-i18n="promise1Title">Signed as you.</h2>
            <p data-i18n="promise1Desc">The app installs on the devices your provisioning profile lists.</p>
          </div>
          <div class="promise">
            <h2 data-i18n="promise2Title">Nothing is kept.</h2>
            <p data-i18n="promise2Desc">Your files are deleted as soon as signing ends. The signed app disappears after {{SIGNED_TTL}} minutes.</p>
          </div>
          <div class="promise">
            <h2 data-i18n="promise3Title">Install from this page.</h2>
            <p data-i18n="promise3Desc">Open it on your iPhone and tap Install when the app is ready.</p>
          </div>
        </div>

        <p class="counter" id="counter" hidden><strong id="counter-num"></strong><span data-i18n="appsSignedCount"> apps signed so far</span></p>
      </aside>
    </div>

    <section class="faq">
      <h2 class="faq-heading" data-i18n="faqTitle">Before you sign</h2>
      <dl class="faq-list">
        <div class="faq-item">
          <dt><button type="button" aria-expanded="false"><span data-i18n="faq1Q">What do I need?</span><span class="faq-plus" aria-hidden="true">+</span></button></dt>
          <dd hidden><p data-i18n="faq1A">An IPA file, a signing certificate exported as a .p12 file with its password, and a provisioning profile (.mobileprovision) that was created for that certificate. You can also attach an optional .dylib tweak.</p></dd>
        </div>
        <div class="faq-item">
          <dt><button type="button" aria-expanded="false"><span data-i18n="faq2Q">Are my files private?</span><span class="faq-plus" aria-hidden="true">+</span></button></dt>
          <dd hidden><p data-i18n="faq2A">Your IPA, certificate, profile and optional dylib are sent over HTTPS to private storage, used only for your signing request, and deleted when signing ends. If a signing attempt fails, they are kept for up to 10 minutes so you can fix a typo without uploading again. The signed app is available through a private link for {{SIGNED_TTL}} minutes.</p></dd>
        </div>
        <div class="faq-item">
          <dt><button type="button" aria-expanded="false"><span data-i18n="faq3Q">Is my certificate password stored?</span><span class="faq-plus" aria-hidden="true">+</span></button></dt>
          <dd hidden><p data-i18n="faq3A">No. It is held in memory while the app is being signed and is never written to disk or to logs.</p></dd>
        </div>
        <div class="faq-item">
          <dt><button type="button" aria-expanded="false"><span data-i18n="faq4Q">How big can the IPA be?</span><span class="faq-plus" aria-hidden="true">+</span></button></dt>
          <dd hidden><p data-i18n="faq4A">Up to {{MAX_IPA}} MB.</p></dd>
        </div>
        <div class="faq-item">
          <dt><button type="button" aria-expanded="false"><span data-i18n="faq5Q">Can I change the bundle ID?</span><span class="faq-plus" aria-hidden="true">+</span></button></dt>
          <dd hidden><p data-i18n="faq5A">Yes. Choose “Use a different one” and enter an ID your provisioning profile covers. If the ID isn’t covered, iOS will refuse to install the app.</p></dd>
        </div>
        <div class="faq-item">
          <dt><button type="button" aria-expanded="false"><span data-i18n="faq6Q">Why won’t my signed app install?</span><span class="faq-plus" aria-hidden="true">+</span></button></dt>
          <dd hidden><p data-i18n="faq6A">The usual causes are a device that isn’t listed in the provisioning profile, a certificate that has expired or been revoked, a bundle ID the profile doesn’t cover, or a developer certificate that isn’t trusted yet. If it is a newly installed developer app, open Settings, then General, then VPN &amp; Device Management, and trust the certificate.</p></dd>
        </div>
      </dl>
    </section>
  </main>

  <footer class="foot">
    <div><span data-i18n="somethingWrong">Something went wrong?</span> <button class="link-btn" type="button" id="open-report" data-i18n="reportOpen">Report a problem</button></div>
    <nav class="foot-links" aria-label="Footer">
      <a href="/terms" data-i18n="terms">Terms</a>
      <a href="/privacy" data-i18n="privacy">Privacy</a>
      <span>&copy; {{YEAR}} {{BRAND}}</span>
    </nav>
  </footer>

  <dialog class="report-dialog" id="report-dialog" aria-labelledby="report-title">
    <form method="dialog" id="report-form">
      <h2 id="report-title" data-i18n="reportTitle">Report a problem</h2>
      <p class="report-intro" data-i18n="reportIntro">Describe what happened. Please don’t include your password or certificate files.</p>
      <div class="honeypot" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1"></label></div>
      <div class="field">
        <label for="report-msg" data-i18n="reportWhat">What happened?</label>
        <textarea id="report-msg" rows="4" required maxlength="3000"></textarea>
      </div>
      <div class="field">
        <label for="report-email" data-i18n="reportEmail">Your email (optional, so we can reply)</label>
        <input type="email" id="report-email" maxlength="200">
      </div>
      <p class="report-note" data-i18n="reportAttachNote">We attach your browser and the time of the problem. Files and passwords are never included.</p>
      <div class="report-error" id="report-error" role="alert" hidden></div>
      <div class="report-actions">
        <button class="secondary-btn" type="button" id="cancel-report" data-i18n="cancel">Cancel</button>
        <button class="submit-btn" type="submit" id="send-report" data-i18n="sendReport">Send report</button>
      </div>
    </form>
  </dialog>

  <script type="module" src="/app.js"></script>
</body>
</html>
