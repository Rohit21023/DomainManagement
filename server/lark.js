const axios = require("axios");

const BASE_URL = process.env.LARK_BASE_URL;

let cachedToken = null;
let tokenExpiry = 0;

async function getTenantToken() {
  if (cachedToken && Date.now() < tokenExpiry) {
    return cachedToken;
  }

  const response = await axios.post(
    `${BASE_URL}/open-apis/auth/v3/tenant_access_token/internal`,
    {
      app_id: process.env.LARK_APP_ID,
      app_secret: process.env.LARK_APP_SECRET
    }
  );

  if (response.data.code !== 0) {
    throw new Error(response.data.msg || "Lark authentication failed");
  }

  cachedToken = response.data.tenant_access_token;
  tokenExpiry = Date.now() + (response.data.expire - 300) * 1000;

  return cachedToken;
}

async function getLarkDomains() {
  const token = await getTenantToken();

  const spreadsheetToken =
    process.env.LARK_SPREADSHEET_TOKEN;

  const sheetId = process.env.LARK_SHEET_ID;

  const range = `${sheetId}!A1:Z1000`;

  const response = await axios.get(
    `${BASE_URL}/open-apis/sheets/v2/spreadsheets/${spreadsheetToken}/values/${encodeURIComponent(range)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      },
      params: {
        valueRenderOption: "ToString"
      }
    }
  );

  if (response.data.code !== 0) {
    throw new Error(response.data.msg || "Unable to read Lark Sheet");
  }

  const rows = response.data.data.valueRange.values || [];

  if (!rows.length) return [];

  const headers = rows[0].map(value =>
    String(value).trim().toLowerCase()
  );

  return rows.slice(1)
    .filter(row => row.some(value => value !== "" && value != null))
    .map(row => {
      const record = {};

      headers.forEach((header, index) => {
        record[header] = row[index] ?? "";
      });

      return {
        domain: record.domain || "",
        source: record.source || record.project || "",
        provider: record.provider || record.registrar || "",
        priority: record.priority || "Normal",
        expiryDate: record["expiry date"] || record.expirydate || "",
        status: record.status || "Active",
        renewal: record.renewal || record["renewal status"] || "",
        autoRenew: record["auto-renew"] || record.autorenew || ""
      };
    });
}

module.exports = { getLarkDomains };
