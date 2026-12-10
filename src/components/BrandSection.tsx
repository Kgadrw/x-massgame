type Props = {
  websiteUrl: string;
  whatsappNumber: string;
  instagramUrl: string;
};

export function BrandSection({
  websiteUrl,
  whatsappNumber,
  instagramUrl,
}: Props) {
  const wa = whatsappNumber.replace(/\D/g, "");

  return (
    <section className="brand-section" id="homehelp">
      <p className="eyebrow">Beyond the game</p>
      <h2>GET TO KNOW HOMEHELP</h2>
      <p className="brand-lead">
        Looking for reliable domestic help or professional cleaning services?
        HomeHelp makes finding trusted everyday support easier.
      </p>

      <ul className="service-list">
        <li>
          <strong>Professional Cleaning Services</strong>
          <span>Homes and offices kept spotless by verified workers.</span>
        </li>
        <li>
          <strong>Trusted Domestic Help</strong>
          <span>Housekeeping, childcare, cooking, and more.</span>
        </li>
        <li>
          <strong>Hygiene Products</strong>
          <span>Support for cleaner, healthier everyday living.</span>
        </li>
      </ul>

      <div className="brand-links">
        <a href={websiteUrl} target="_blank" rel="noreferrer" className="btn-primary">
          Visit HomeHelp website
        </a>
        <a
          href={`https://wa.me/${wa}`}
          target="_blank"
          rel="noreferrer"
          className="btn-ghost"
        >
          WhatsApp HomeHelp
        </a>
        <a href={instagramUrl} target="_blank" rel="noreferrer" className="btn-ghost">
          Follow on Instagram
        </a>
      </div>
    </section>
  );
}
