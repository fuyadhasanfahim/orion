export interface ExportBranding {
  companyName: string;
  website: string | null;
}

export function getExportBranding(): ExportBranding {
  const companyName = process.env.ORION_COMPANY_NAME?.trim() || "Orion";
  const website = URL.parse(process.env.ORION_COMPANY_WEBSITE?.trim() || "");
  return {
    companyName,
    website: website && ["http:", "https:"].includes(website.protocol) && !website.username && !website.password
      ? website.href
      : null,
  };
}
