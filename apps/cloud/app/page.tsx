import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ship-check Cloud | Software assurance and dependency monitoring",
  description: "Track software assurance history, AI model changes and CMS component advisories. Start with a free Ship-check scan and optionally monitor projects over time.",
  alternates: { canonical: "https://cloud-check.good-ship.co.uk/" },
  openGraph: { type: "website", url: "https://cloud-check.good-ship.co.uk/", siteName: "Ship-check Cloud", locale: "en_GB", title: "Ship-check Cloud | Software assurance and dependency monitoring", description: "Track software assurance history, AI model changes and CMS component advisories. Start with a free Ship-check scan and optionally monitor projects over time." },
  twitter: { card: "summary", title: "Ship-check Cloud | Software assurance and dependency monitoring", description: "Track software assurance history, AI model changes and CMS component advisories. Start with a free Ship-check scan and optionally monitor projects over time." }
};

export default function Home() {
  return (
    <main className="cloud-shell">
      <header className="masthead">
        <a className="wordmark" href="/" aria-label="Ship Check Cloud home">
          <span className="wordmark-mark" aria-hidden="true">✳</span>
          <span>ship<span className="wordmark-slash">/</span>check</span>
        </a>
        <nav aria-label="Other Ship Check surfaces">
          <a href="/dashboard">My projects →</a>
          <a href="https://check.good-ship.co.uk/">Public playground ↗</a>
          <a href="https://github.com/tomcwxyz/Ship-check">Source code ↗</a>
        </nav>
      </header>
      <section className="cloud-hero" aria-labelledby="cloud-title">
        <div>
          <p className="eyebrow"><span className="live-dot" aria-hidden="true" />CLOUD MONITORING · OPTIONAL SERVICE</p>
          <h1 id="cloud-title">Check for free. <em>Monitor over time.</em></h1>
          <p className="cloud-lede">
            Ship Check Cloud follows recognised technologies and project history over time, without collecting your source code. Scan for free in the Playground, Desktop or CLI, then connect your project if you choose.
          </p>
          <a className="cloud-cta" href="/dashboard">Open my projects →</a><p><a href="https://check.good-ship.co.uk/">Run a free scan first →</a></p>
        </div>
        <div className="hero-instrument" aria-hidden="true">
          <span className="hero-symbol">✓</span>
          <span className="hero-note">Understand · Improve</span>
        </div>
      </section>
      <section className="cloud-boundary" aria-labelledby="boundary-heading">
        <p className="section-index">01 / WHAT IT KEEPS</p>
        <h2 id="boundary-heading">Useful history. Your source stays with you.</h2>
        <p>
          The Cloud boundary accepts only deliberately synced assurance metadata.
          It does not store application source, full findings, credentials or evidence excerpts.
        </p>
        <div className="boundary-grid">
          <div className="boundary-card">
            <span className="caption">01 · Execution</span>
            <h3>Checks stay in your environment</h3>
            <p>Run Ship Check locally or in your own CI runner. The public playground remains a separate, temporary scan service.</p>
          </div>
          <div className="boundary-card">
            <span className="caption">02 · Evidence</span>
            <h3>Only summary metadata is synced</h3>
            <p>Coverage, counts, ruleset provenance and changes. No raw source or full scan reports.</p>
          </div>
          <div className="boundary-card">
            <span className="caption">03 · Control</span>
            <h3>Opt in, with a retention choice</h3>
            <p>Connected projects specify their retention period; scoped API tokens can be expired or revoked.</p>
          </div>
          <div className="boundary-card">
            <span className="caption">04 · Next steps</span>
            <h3>A timeline rather than a safety score</h3>
            <p>Project history shows scan coverage and changes — it never pretends the whole app is safe.</p>
          </div>
        </div>
      </section>
      <section className="cloud-next" aria-labelledby="next-heading">
        <p className="section-index">02 / CLOUD MONITORING</p>
        <h2 id="next-heading">Built for ongoing understanding.</h2>
        <p>
          Connect a scan to follow known AI models, WordPress and Drupal component advisories and changes in scan coverage. Re-scan when your source changes; Cloud does not continually pull your code.
        </p>
        <p className="cloud-note">
          Subscription: £5 per account per month for up to 20 monitored projects. Start with a seven-day free trial, then £5/month unless cancelled. Monitoring remains in pilot; CMS connector and notification delivery are being validated.
        </p>
      </section>
      <footer className="cloud-footer">
        <span>Ship Check · Evidence-led, local-first assurance · </span>
        <a href="https://github.com/tomcwxyz/Ship-check/blob/main/docs/CLOUD_MONITORING.md">
          Cloud monitoring roadmap ↗
        </a>
      </footer>
    </main>
  );
}
